import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { OperationsService, OpsDay, OpsRunItem, OpsTask } from 'src/app/shared/services/operations.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';
import { Latest } from 'src/app/shared/utils/latest';
import { apiErrorText } from 'src/app/shared/utils/api-error';
import { shortDay } from 'src/app/shared/utils/short-day';
import { keepQuiet, pageError } from 'src/app/shared/utils/page-error';

function pad(n: number): string { return String(n).padStart(2, '0'); }
function iso(d: Date): string { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function hm(d: Date): string { return `${pad(d.getHours())}:${pad(d.getMinutes())}`; }

/** The floor team's page for one day, built for a phone: what is on, the run of show, the roster, and the tasks to tick. */
@Component({
  selector: 'app-operations-day',
  templateUrl: './operations-day.component.html',
  styleUrls: ['./operations-day.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class OperationsDayComponent implements OnInit, OnDestroy {
  private api = inject(OperationsService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);
  perm = inject(PermissionService);

  date = iso(new Date());
  mine = false;
  data: OpsDay | null = null;
  loading = true;
  failed = '';
  busy = new Set<number>();
  /** The clock, for the Now / Next marks on today's run of show. The API keeps no progress for a line. */
  nowHm = hm(new Date());
  private clock: ReturnType<typeof setInterval> | null = null;

  /** When the cards on screen were last read from the server (shown as "Updated 14:05"). */
  updatedAt: Date | null = null;
  private lastRefresh = Date.now();
  static readonly RefreshMs = 60_000;

  ngOnInit(): void {
    this.load();
    this.clock = setInterval(() => {
      const now = hm(new Date());
      if (now !== this.nowHm) { this.nowHm = now; this.cdr.markForCheck(); }
      this.refreshIfDue();
    }, 30_000);
  }

  /**
   * Once a minute, while the page is in view and nobody is mid-tick here, the day is read again, so ticks by colleagues on other
   * phones appear; they showed only after a manual reload (review, UI improvement 10). A failed refresh keeps the cards and says nothing.
   */
  refreshIfDue(nowMs = Date.now()): void {
    if (nowMs - this.lastRefresh < OperationsDayComponent.RefreshMs) { return; }
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') { return; }
    if (!this.data || this.loading || this.busy.size || this.runBusy.size) { return; }
    this.lastRefresh = nowMs;
    this.day.run(this.api.day(this.date, this.mine), {
      next: d => { this.data = d; this.updatedAt = new Date(); this.cdr.markForCheck(); },
      error: e => keepQuiet(e),
    });
  }

  ngOnDestroy(): void { if (this.clock) { clearInterval(this.clock); } this.day.stop(); }

  /** One day's answer at a time (review UI-8). */
  private readonly day = new Latest();

  load(): void {
    // The cards on screen belong to the day they were loaded for: on another day they go,
    // rather than stand under the new date until it answers (review UI-8). A refresh of the same day keeps them.
    if (this.data && this.data.date.slice(0, 10) !== this.date) { this.data = null; }
    this.loading = !this.data;
    this.failed = '';
    this.day.run(this.api.day(this.date, this.mine), {
      next: d => { this.data = d; this.loading = false; this.updatedAt = new Date(); this.cdr.markForCheck(); },
      error: e => { this.loading = false; this.failed = pageError(e); this.cdr.markForCheck(); },
    });
    this.lastRefresh = Date.now();
  }

  // ---- the day ------------------------------------------------------------------------------------

  /**
   * The day box: a cleared box, or one whose year is still being typed, is no day, and the day on screen stays; leaving the box
   * brings it back. It was kept as the day: "Invalid Date", and the arrows asked for NaN-NaN-NaN (OPS-07, 1 Jan 2027).
   */
  pick(value: string): void {
    if (!/^[2-9]\d{3}-\d\d-\d\d$/.test(value ?? '') || value === this.date) { return; }
    this.date = value;
    this.load();
  }

  move(days: number): void {
    const d = new Date(this.date + 'T00:00:00');
    d.setDate(d.getDate() + days);
    this.date = iso(d);
    this.load();
  }

  today(): void { this.date = iso(new Date()); this.load(); }

  get isToday(): boolean { return this.date === iso(new Date()); }

  get title(): string {
    return new Date(this.date + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }

  toggleMine(): void { this.mine = !this.mine; this.load(); }

  // ---- tasks ----------------------------------------------------------------------------------------

  get openTasks(): OpsTask[] { return (this.data?.tasks ?? []).filter(t => !t.done); }
  get doneTasks(): OpsTask[] { return (this.data?.tasks ?? []).filter(t => t.done); }
  get lateCount(): number { return (this.data?.tasks ?? []).filter(t => !t.done && t.overdue).length; }
  /** The sum of the guest counts the bookings carry; a booking without one adds nothing. */
  get guests(): number { return (this.data?.events ?? []).reduce((n, e) => n + (e.event.guestCount || 0), 0); }

  // ---- run of show ----------------------------------------------------------------------------------

  /**
   * Where a line stands against the clock, today only: 'past', 'now' (started, and not yet at its end or at the next line's
   * start) or 'next' (the first line still to start). Lines are in time order as the API returns them.
   */
  phase(list: OpsRunItem[], i: number): 'past' | 'now' | 'next' | 'plan' {
    if (!this.isToday) { return 'plan'; }
    const now = this.nowHm;
    const r = list[i];
    if (!r.startTime || r.startTime > now) {
      const firstAhead = list.findIndex(x => !!x.startTime && x.startTime > now);
      return firstAhead === i ? 'next' : 'plan';
    }
    if (r.endTime && r.endTime < r.startTime) { return 'now'; }   // it ends after midnight (OPS-02)
    const end = r.endTime || list[i + 1]?.startTime || null;
    return end && end <= now ? 'past' : 'now';
  }

  /** G-20: run-of-show lines being ticked (no double clicks). */
  runBusy = new Set<number>();

  doneCount(list: OpsRunItem[]): number { return list.filter(r => r.done).length; }

  tickRun(r: OpsRunItem): void {
    const id = r.runOfShowItemId;
    if (!id || !this.perm.has('operations.tasks') || this.runBusy.has(id)) { return; }
    this.runBusy.add(id);
    this.api.runDone(id, !r.done).subscribe({
      next: u => { this.runBusy.delete(id); Object.assign(r, { done: u.done, doneAt: u.doneAt, doneByName: u.doneByName }); this.cdr.markForCheck(); },
      error: e => { this.runBusy.delete(id); Swal.fire({ icon: 'error', title: 'Could not update', text: apiErrorText(e, 'Please try again.') }); this.cdr.markForCheck(); },
    });
  }

  tick(task: OpsTask): void {
    if (!this.perm.has('operations.tasks') || this.busy.has(task.eventTaskId)) { return; }
    this.busy.add(task.eventTaskId);
    this.api.setDone(task.eventTaskId, !task.done).subscribe({
      next: updated => {
        this.busy.delete(task.eventTaskId);
        Object.assign(task, { done: updated.done, doneAt: updated.doneAt, doneByName: updated.doneByName, overdue: updated.overdue });
        this.cdr.markForCheck();
      },
      error: e => { this.busy.delete(task.eventTaskId); Swal.fire({ icon: 'error', title: 'Could not update', text: apiErrorText(e, 'Please try again.') }); this.cdr.markForCheck(); },
    });
  }

  dueText(task: OpsTask): string {
    const due = task.dueDate.slice(0, 10);
    const label = due === this.date ? 'today' : shortDay(due);
    return task.dueTime ? `${label}, ${task.dueTime}` : label;
  }

  who(staff: { name: string | null; roleLabel: string; shiftStart: string | null; shiftEnd: string | null }): string {
    const shift = staff.shiftStart ? ` ${staff.shiftStart}${staff.shiftEnd ? ' to ' + staff.shiftEnd : ''}` : '';
    return `${staff.name || 'Unnamed'} · ${staff.roleLabel}${shift}`;
  }

  /** "15 tables of 10" or the style on its own. */
  layoutText(l: { style: string; tables: number; seatsPerTable: number; buffetStations: number }): string {
    const parts = [l.style];
    if (l.tables > 0) { parts.push(`${l.tables} table${l.tables === 1 ? '' : 's'}${l.seatsPerTable ? ' of ' + l.seatsPerTable : ''}`); }
    if (l.buffetStations > 0) { parts.push(`${l.buffetStations} buffet`); }
    return parts.join(' · ');
  }
}
