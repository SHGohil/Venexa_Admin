import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, HostListener, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { LAYOUT_STYLES, OperationsService, OpsLayout, OpsPack, OpsPerson, OpsTask, OpsStaffClash, TaskPriority } from 'src/app/shared/services/operations.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';
import { apiErrorText } from 'src/app/shared/utils/api-error';

function pad(n: number): string { return String(n).padStart(2, '0'); }
function iso(d: Date): string { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
/** The checks here can name several things at once, so a longer message is allowed. */
const errorText = (e: unknown, fallback: string): string => apiErrorText(e, fallback, 1000);

interface RunRow { day: string; startTime: string; endTime: string; title: string; notes: string; ownerUserId: number | null; }
interface StaffRow { userId: number | null; name: string; roleLabel: string; shiftStart: string; shiftEnd: string; notes: string; }
interface Shape { kind: 'circle' | 'rect' | 'dot'; x: number; y: number; w: number; h: number; }

/** Everything the floor team needs for one booking: run of show, tasks, roster and layout. */
import { HasUnsavedChanges, warnOnUnload } from 'src/app/shared/guard/unsaved-changes.guard';
import { pageError } from 'src/app/shared/utils/page-error';
@Component({
  selector: 'app-operations-event',
  templateUrl: './operations-event.component.html',
  styleUrls: ['./operations-event.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class OperationsEventComponent implements OnInit, HasUnsavedChanges {
  private route = inject(ActivatedRoute);
  private api = inject(OperationsService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);
  perm = inject(PermissionService);

  /** R-40 / G-24: asked by the route guard and on closing or reloading the tab. */
  hasUnsavedChanges(): boolean { return this.canManage && (this.runDirty || this.staffDirty || this.layoutDirty); }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void { warnOnUnload(event, this.hasUnsavedChanges()); }

  readonly styles = LAYOUT_STYLES;

  eventId = 0;
  pack: OpsPack | null = null;
  /** People who can be given work here: switched on, and able to open Day Operations (GAP-08). */
  people: OpsPerson[] = [];
  loading = true;
  failed = '';
  tab: 'run' | 'tasks' | 'staff' | 'layout' = 'run';
  saving = false;

  run: RunRow[] = [];
  staff: StaffRow[] = [];
  layout: OpsLayout = { style: 'Banquet rounds', tables: 0, seatsPerTable: 0, buffetStations: 0, hasStage: false, hasDanceFloor: false, notes: null };

  // the task being added or edited
  editing: OpsTask | null = null;
  taskForm = { title: '', dueDate: '', dueTime: '', assigneeUserId: null as number | null, notes: '', priority: 'Normal' as TaskPriority };
  showTaskForm = false;

  // What was last loaded, so the page can say when a list has changes that are not saved yet.
  private runSnap = '';
  private staffSnap = '';
  private layoutSnap = '';

  private destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    this.loadPeople();
    // The roster clash warning links to the other booking on this same page: the router keeps the component, so the page must
    // follow the address, or it kept showing (and saving to) the first booking.
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const id = Number(params.get('id'));
      if (id === this.eventId) { return; }
      this.eventId = id;
      this.pack = null;
      this.loading = true;
      this.failed = '';
      this.cdr.markForCheck();
      this.load();
    });
  }

  private loadPeople(): void {
    this.api.people().subscribe({ next: p => { this.people = p; this.cdr.markForCheck(); } });
  }

  /** Try again when the event could not be opened: the people to give work to as well, if they did not arrive either. */
  retry(): void {
    this.loading = true;
    this.failed = '';
    if (!this.people.length) { this.loadPeople(); }
    this.load(this.savedBefore);
  }

  /** The list whose save went through just before the page could not be read again: Try again takes that list from the server. */
  private savedBefore?: 'run' | 'staff' | 'layout';

  get canManage(): boolean { return this.perm.has('operations.manage'); }
  get canTick(): boolean { return this.perm.has('operations.tasks'); }

  /**
   * The name to show for someone this page's work already belongs to but who can no longer be given any (switched off, or without the
   * Operations screens); null for everyone else. Without it their line showed an empty choice, as if it were nobody's (GAP-08).
   */
  notOffered(userId: number | null): string | null {
    if (userId === null || this.people.some(p => p.userId === userId)) { return null; }
    const pack = this.pack;
    const name = pack?.runOfShow.find(r => r.ownerUserId === userId)?.ownerName
      ?? pack?.staff.find(s => s.userId === userId)?.name
      ?? pack?.tasks.find(t => t.assigneeUserId === userId)?.assigneeName;
    // Until the list of people arrives nobody is "not offered": just the name.
    return !this.people.length ? (name ?? null) : `${name ?? 'Someone removed'} (no longer available)`;
  }

  /** G-20: roster people also on another booking at the same time (warned about, never refused). */
  clashes: OpsStaffClash[] = [];

  private loadClashes(): void {
    this.api.staffClashes(this.eventId).subscribe({
      next: c => { this.clashes = c; this.cdr.markForCheck(); },
      error: () => { this.clashes = []; },   // only a warning: a failure must not get in the way of the page
    });
  }

  /** Reloads the page. `saved` is the list just saved: its copy is replaced; any other list with changes not saved yet keeps them. */
  private load(saved?: 'run' | 'staff' | 'layout'): void {
    this.loadClashes();
    const id = this.eventId;
    this.api.pack(id).subscribe({
      next: p => { if (id !== this.eventId) { return; } this.apply(p, saved); this.loading = false; this.cdr.markForCheck(); },
      error: e => {
        if (id !== this.eventId) { return; }
        this.savedBefore = saved;
        this.failed = pageError(e, 'It may have been deleted, or you may not be allowed to see it.'); this.loading = false; this.cdr.markForCheck();
      },
    });
  }

  private apply(p: OpsPack, saved?: 'run' | 'staff' | 'layout'): void {
    // A task saved, ticked or deleted reloads the page: a run of show, roster or layout being edited must not be thrown away by it.
    const keepRun = this.runDirty && saved !== 'run';
    const keepStaff = this.staffDirty && saved !== 'staff';
    const keepLayout = this.layoutDirty && saved !== 'layout';
    this.pack = p;
    const run = p.runOfShow.map(r => ({ day: r.day.slice(0, 10), startTime: r.startTime, endTime: r.endTime ?? '', title: r.title, notes: r.notes ?? '', ownerUserId: r.ownerUserId }));
    const staff = p.staff.map(s => ({ userId: s.userId, name: s.userId ? '' : (s.name ?? ''), roleLabel: s.roleLabel, shiftStart: s.shiftStart ?? '', shiftEnd: s.shiftEnd ?? '', notes: s.notes ?? '' }));
    this.runSnap = JSON.stringify(run);
    this.staffSnap = JSON.stringify(staff);
    if (!keepRun) { this.run = run; }
    if (!keepStaff) { this.staff = staff; }
    if (!keepLayout) {
      if (p.layout) { this.layout = { ...p.layout }; }
      this.layoutSnap = this.layoutKey();
    } else {
      const local = this.layout;
      if (p.layout) { this.layout = { ...p.layout }; }
      this.layoutSnap = this.layoutKey();
      this.layout = local;
    }
  }

  get runDirty(): boolean { return !!this.pack && JSON.stringify(this.run) !== this.runSnap; }
  get staffDirty(): boolean { return !!this.pack && JSON.stringify(this.staff) !== this.staffSnap; }
  get layoutDirty(): boolean { return !!this.pack && this.layoutKey() !== this.layoutSnap; }

  private layoutKey(): string {
    const l = this.layout;
    return JSON.stringify([l.style, Number(l.tables) || 0, Number(l.seatsPerTable) || 0, Number(l.buffetStations) || 0, !!l.hasStage, !!l.hasDanceFloor, l.notes || '']);
  }

  /** The calendar days the event runs, for choosing which day a line belongs to. */
  get days(): { value: string; label: string }[] {
    const e = this.pack?.event;
    if (!e?.eventDate) { return []; }
    const first = new Date(e.eventDate.slice(0, 10) + 'T00:00:00');
    const last = new Date((e.eventEndDate ?? e.eventDate).slice(0, 10) + 'T00:00:00');
    const out: { value: string; label: string }[] = [];
    for (let d = new Date(first); d <= last && out.length < 31; d.setDate(d.getDate() + 1)) {
      out.push({ value: iso(d), label: d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }) });
    }
    return out;
  }

  get dateText(): string {
    const e = this.pack?.event;
    if (!e?.eventDate) { return 'No date yet'; }
    const fmt = (d: string) => new Date(d.slice(0, 10) + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    return e.eventEndDate && e.eventEndDate.slice(0, 10) !== e.eventDate.slice(0, 10) ? `${fmt(e.eventDate)} to ${fmt(e.eventEndDate)}` : fmt(e.eventDate);
  }

  private fail(e: any, fallback: string): void {
    this.saving = false;
    Swal.fire({ icon: 'error', title: 'Could not save', text: errorText(e, fallback) });
    this.cdr.markForCheck();
  }

  // ---- run of show ----------------------------------------------------------------------------------

  addRun(): void {
    const last = this.run[this.run.length - 1];
    this.run.push({ day: last?.day ?? this.days[0]?.value ?? '', startTime: '', endTime: '', title: '', notes: '', ownerUserId: null });
  }

  removeRun(i: number): void { this.run.splice(i, 1); }

  saveRun(): void {
    this.saving = true;
    this.api.saveRunOfShow(this.eventId, this.run.map(r => ({
      day: r.day || undefined, startTime: r.startTime, endTime: r.endTime || null, title: r.title, notes: r.notes || null, ownerUserId: r.ownerUserId,
    } as any))).subscribe({
      next: () => { this.saving = false; this.toast.success('Saved', 'The run of show is updated.'); this.load('run'); },
      error: e => this.fail(e, 'Please check the lines.'),
    });
  }

  // ---- tasks --------------------------------------------------------------------------------------------

  get openTasks(): OpsTask[] { return (this.pack?.tasks ?? []).filter(t => !t.done); }
  get doneTasks(): OpsTask[] { return (this.pack?.tasks ?? []).filter(t => t.done); }
  get lateCount(): number { return (this.pack?.tasks ?? []).filter(t => !t.done && t.overdue).length; }

  startTask(task: OpsTask | null): void {
    this.editing = task;
    this.taskForm = task
      ? { title: task.title, dueDate: task.dueDate.slice(0, 10), dueTime: task.dueTime ?? '', assigneeUserId: task.assigneeUserId, notes: task.notes ?? '', priority: task.priority ?? 'Normal' }
      : { title: '', dueDate: this.pack?.event.eventDate?.slice(0, 10) ?? iso(new Date()), dueTime: '', assigneeUserId: null, notes: '', priority: 'Normal' as TaskPriority };
    this.showTaskForm = true;
  }

  saveTask(): void {
    const f = this.taskForm;
    const body = { title: f.title, dueDate: f.dueDate, dueTime: f.dueTime || null, assigneeUserId: f.assigneeUserId, notes: f.notes || null, priority: f.priority };
    this.saving = true;
    const call = this.editing ? this.api.editTask(this.editing.eventTaskId, body) : this.api.addTask(this.eventId, body);
    call.subscribe({
      next: () => { this.saving = false; this.showTaskForm = false; this.editing = null; this.load(); },
      error: e => this.fail(e, 'Please check the task.'),
    });
  }

  /** Tasks being ticked: a second click before the first answer would send the opposite and leave the task where it was. */
  readonly busy = new Set<number>();

  tick(task: OpsTask): void {
    if (!this.canTick || this.busy.has(task.eventTaskId)) { return; }
    this.busy.add(task.eventTaskId);
    this.api.setDone(task.eventTaskId, !task.done).subscribe({
      next: u => { this.busy.delete(task.eventTaskId); Object.assign(task, { done: u.done, doneAt: u.doneAt, doneByName: u.doneByName, overdue: u.overdue }); this.cdr.markForCheck(); },
      error: e => { this.busy.delete(task.eventTaskId); this.fail(e, 'Could not update the task.'); },
    });
  }

  removeTask(task: OpsTask): void {
    Swal.fire({
      title: 'Delete this task?', text: task.title, icon: 'warning', showCancelButton: true,
      confirmButtonText: 'Delete', cancelButtonText: 'Keep it', customClass: { confirmButton: 'ui-swal-danger' },
    }).then(r => {
      if (!r.isConfirmed) { return; }
      this.api.deleteTask(task.eventTaskId).subscribe({ next: () => this.load(), error: e => this.fail(e, 'Could not delete the task.') });
    });
  }

  addChecklist(): void {
    this.api.applyTemplate(this.eventId).subscribe({
      next: r => { this.toast.success(r.added ? 'Checklist added' : 'Nothing new', r.added ? `${r.added} tasks added.` : 'Every task in the standard checklist is already here.'); this.load(); },
      error: e => this.fail(e, 'Could not add the checklist.'),
    });
  }

  dueText(t: OpsTask): string {
    const d = new Date(t.dueDate.slice(0, 10) + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    return t.dueTime ? `${d}, ${t.dueTime}` : d;
  }

  // ---- roster -----------------------------------------------------------------------------------------------

  addStaff(): void { this.staff.push({ userId: null, name: '', roleLabel: '', shiftStart: '', shiftEnd: '', notes: '' }); }
  removeStaff(i: number): void { this.staff.splice(i, 1); }

  saveStaff(): void {
    this.saving = true;
    this.api.saveStaff(this.eventId, this.staff.map(s => ({
      userId: s.userId, name: s.userId ? null : s.name, roleLabel: s.roleLabel, shiftStart: s.shiftStart || null, shiftEnd: s.shiftEnd || null, notes: s.notes || null,
    }))).subscribe({
      next: () => { this.saving = false; this.toast.success('Saved', 'The roster is updated.'); this.load('staff'); },
      error: e => this.fail(e, 'Please check the roster.'),
    });
  }

  // ---- layout ---------------------------------------------------------------------------------------------------

  saveLayout(): void {
    this.saving = true;
    const l = this.layout;
    this.api.saveLayout(this.eventId, {
      style: l.style, tables: Number(l.tables) || 0, seatsPerTable: Number(l.seatsPerTable) || 0, buffetStations: Number(l.buffetStations) || 0,
      hasStage: l.hasStage, hasDanceFloor: l.hasDanceFloor, notes: l.notes || null,
    }).subscribe({
      next: () => { this.saving = false; this.toast.success('Saved', 'The layout is updated.'); this.load('layout'); },
      error: e => this.fail(e, 'Please check the layout.'),
    });
  }

  get seats(): number { return (Number(this.layout.tables) || 0) * (Number(this.layout.seatsPerTable) || 0); }

  /** How many guests the planned seats leave without one (0 when there are enough, or no guest count). */
  get seatGap(): number { return Math.max(0, (this.pack?.event.guestCount || 0) - this.seats); }

  /** The plan drawn from the numbers: a stage along the top, tables in a grid (or seats in rows for theatre), buffet stations along the bottom. */
  get shapes(): Shape[] {
    const l = this.layout;
    const tables = Math.max(0, Math.min(Number(l.tables) || 0, 500));
    const out: Shape[] = [];
    const left = 20, right = 380, top = l.hasStage ? 50 : 20, bottom = 250 - (l.buffetStations > 0 ? 25 : 0);
    const width = right - left, height = bottom - top;

    if (l.style === 'Theatre') {
      const seats = Math.min(tables * (Number(l.seatsPerTable) || 0), 600);
      const perRow = 24, rows = Math.max(1, Math.ceil(seats / perRow));
      const stepX = width / perRow, stepY = Math.min(14, height / rows);
      for (let i = 0; i < seats; i++) {
        out.push({ kind: 'dot', x: left + (i % perRow) * stepX + stepX / 2, y: top + Math.floor(i / perRow) * stepY + 4, w: Math.max(3, stepX * 0.6), h: Math.max(3, stepY * 0.6) });
      }
      return out;
    }

    if (l.style === 'U-shape' && tables > 0) {
      const side = Math.ceil(tables / 3), size = 14;
      for (let i = 0; i < tables; i++) {
        const group = Math.min(2, Math.floor(i / side)), index = i % side;
        if (group === 0) { out.push({ kind: 'rect', x: left + 40, y: top + index * (size + 6), w: 40, h: size }); }
        else if (group === 1) { out.push({ kind: 'rect', x: left + 100 + index * 46, y: bottom - size - 4, w: 40, h: size }); }
        else { out.push({ kind: 'rect', x: right - 80, y: top + index * (size + 6), w: 40, h: size }); }
      }
      return out;
    }

    if (tables > 0) {
      const cols = Math.max(1, Math.ceil(Math.sqrt(tables * (width / Math.max(height, 1)))));
      const rows = Math.ceil(tables / cols);
      const cell = Math.min(width / cols, height / rows);
      const size = Math.max(6, Math.min(cell * 0.7, 34));
      const round = l.style === 'Banquet rounds' || l.style === 'Cocktail' || l.style === 'Custom';
      for (let i = 0; i < tables; i++) {
        const cx = left + (width - cols * cell) / 2 + (i % cols) * cell + cell / 2;
        const cy = top + (height - rows * cell) / 2 + Math.floor(i / cols) * cell + cell / 2;
        out.push(round ? { kind: 'circle', x: cx, y: cy, w: size, h: size } : { kind: 'rect', x: cx - size * 0.75, y: cy - size * 0.3, w: size * 1.5, h: size * 0.6 });
      }
    }
    return out;
  }

  get buffetWidth(): number { return Math.max(20, 360 / (this.buffets.length || 1) - 8); }

  get buffets(): number[] { return Array.from({ length: Math.min(Number(this.layout.buffetStations) || 0, 20) }, (_, i) => i); }
}
