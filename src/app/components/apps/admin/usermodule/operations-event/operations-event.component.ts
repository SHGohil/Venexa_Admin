import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, HostListener, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { LAYOUT_STYLES, OperationsService, OpsLayout, OpsPack, OpsPerson, OpsTask, OpsStaffClash, TaskPriority } from 'src/app/shared/services/operations.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';
import { apiErrorText } from 'src/app/shared/utils/api-error';
import { goToFirstMistake } from 'src/app/shared/utils/first-mistake';
import { shortDay } from 'src/app/shared/utils/short-day';

function pad(n: number): string { return String(n).padStart(2, '0'); }
function iso(d: Date): string { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
/** The checks here can name several things at once, so a longer message is allowed. */
const errorText = (e: unknown, fallback: string): string => apiErrorText(e, fallback, 1000);

interface RunRow { day: string; startTime: string; endTime: string; title: string; notes: string; ownerUserId: number | null; }
interface StaffRow { userId: number | null; name: string; roleLabel: string; shiftStart: string; shiftEnd: string; notes: string; }
interface Shape { kind: 'circle' | 'rect' | 'dot'; x: number; y: number; w: number; h: number; }

/** Everything the floor team needs for one booking: run of show, tasks, roster and layout. */
import { HasUnsavedChanges, confirmDiscard, warnOnUnload } from 'src/app/shared/guard/unsaved-changes.guard';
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
  hasUnsavedChanges(): boolean { return this.canManage && (this.runDirty || this.staffDirty || this.layoutDirty || this.taskDirty); }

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
  /** The version each list on screen was opened at (OPS-03): it moves on only when the list itself is replaced. */
  private versions: { run?: string; staff?: string; layout?: string } = {};
  private taskSnap = '';
  /** Lines and the task whose Save was pressed: only those say what is missing (OPS-12). */
  private readonly checked = new WeakSet<object>();

  private destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    this.loadPeople();
    // The roster clash warning links to the other booking on this same page: the router keeps the component, so the page must
    // follow the address, or it kept showing (and saving to) the first booking.
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const text = params.get('id') ?? '';
      const id = /^[1-9]\d{0,8}$/.test(text) ? Number(text) : 0;
      if (!id) {   // not an event's address, such as a badly copied link: it stood loading for ever (OPS-14)
        this.eventId = 0;
        this.pack = null;
        this.loading = false;
        this.failed = 'The address of this page does not name an event. Open the event from Day operations.';
        this.cdr.markForCheck();
        return;
      }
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
    if (!keepRun) { this.run = run; this.versions.run = p.runVersion; }
    if (!keepStaff) { this.staff = staff; this.versions.staff = p.staffVersion; }
    if (!keepLayout) {
      this.versions.layout = p.layoutVersion;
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

  /**
   * A list that was not saved. When someone else changed it meanwhile (409) what was typed stays on screen, and the person chooses:
   * the later save used to remove the other person's work without a word (OPS-03, 1 Jan 2027).
   */
  private listRefused(e: any, list: 'run' | 'staff' | 'layout', fallback: string): void {
    if (e?.status !== 409) { this.fail(e, fallback); return; }
    this.saving = false;
    this.cdr.markForCheck();
    Swal.fire({
      icon: 'warning', title: 'Changed by someone else',
      text: errorText(e, fallback) + ' You can load the latest one and make your change again, or stay here to copy what you typed first.',
      showCancelButton: true, confirmButtonText: 'Load the latest', cancelButtonText: 'Stay here', focusCancel: true,
    }).then(r => { if (r.isConfirmed) { this.load(list); } });
  }

  /** Marks these as checked; true when every one is right, else the cursor goes to the first mistake. */
  private allRight(items: object[], wrong: () => boolean): boolean {
    items.forEach(i => this.checked.add(i));
    if (!wrong()) { return true; }
    this.cdr.markForCheck();
    goToFirstMistake();
    return false;
  }

  // ---- run of show ----------------------------------------------------------------------------------

  /** It ends before it starts: after midnight (OPS-02). */
  nextDay(r: RunRow): boolean { return !!r.startTime && !!r.endTime && r.endTime < r.startTime; }

  runWrong(r: RunRow, field: 'startTime' | 'endTime' | 'title'): string | null {
    if (!this.checked.has(r)) { return null; }
    if (field === 'startTime') { return r.startTime ? null : 'Enter the start time.'; }
    if (field === 'title') { return r.title.trim() ? null : 'Enter what happens.'; }
    if (!r.startTime || !r.endTime) { return null; }
    if (r.endTime === r.startTime) { return 'It must end after it starts.'; }
    const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
    return this.nextDay(r) && minutes(r.endTime) + 24 * 60 - minutes(r.startTime) > 12 * 60 ? 'This ends before it starts.' : null;   // the API's rule
  }

  addRun(): void {
    const last = this.run[this.run.length - 1];
    this.run.push({ day: last?.day ?? this.days[0]?.value ?? '', startTime: '', endTime: '', title: '', notes: '', ownerUserId: null });
  }

  removeRun(i: number): void { this.run.splice(i, 1); }

  saveRun(): void {
    if (!this.allRight(this.run, () => this.run.some(r => this.runWrong(r, 'startTime') || this.runWrong(r, 'endTime') || this.runWrong(r, 'title')))) { return; }
    this.saving = true;
    this.api.saveRunOfShow(this.eventId, this.run.map(r => ({
      day: r.day || undefined, startTime: r.startTime, endTime: r.endTime || null, title: r.title, notes: r.notes || null, ownerUserId: r.ownerUserId,
    } as any)), this.versions.run).subscribe({
      next: () => { this.saving = false; this.toast.success('Saved', 'The run of show is updated.'); this.load('run'); },
      error: e => this.listRefused(e, 'run', 'Please check the lines.'),
    });
  }

  // ---- tasks --------------------------------------------------------------------------------------------

  get openTasks(): OpsTask[] { return (this.pack?.tasks ?? []).filter(t => !t.done); }
  get doneTasks(): OpsTask[] { return (this.pack?.tasks ?? []).filter(t => t.done); }
  get lateCount(): number { return (this.pack?.tasks ?? []).filter(t => !t.done && t.overdue).length; }

  /** Something typed in the task form that is not saved: it was lost without a question (OPS-05). */
  get taskDirty(): boolean { return this.showTaskForm && JSON.stringify(this.taskForm) !== this.taskSnap; }

  private async mayDropTask(): Promise<boolean> {
    return !this.taskDirty || await confirmDiscard('The task you are typing has not been saved.');
  }

  async cancelTask(): Promise<void> {
    if (!await this.mayDropTask()) { return; }
    this.showTaskForm = false;
    this.editing = null;
    this.cdr.markForCheck();
  }

  /** The first day of the event, or today once that has passed: a new task was overdue as soon as it was added (OPS-06). */
  private get usualDueDay(): string {
    const first = this.pack?.event.eventDate?.slice(0, 10) ?? '', today = iso(new Date());
    return first > today ? first : today;
  }

  async startTask(task: OpsTask | null): Promise<void> {
    if (!await this.mayDropTask()) { return; }
    this.editing = task;
    this.taskForm = task
      ? { title: task.title, dueDate: task.dueDate.slice(0, 10), dueTime: task.dueTime ?? '', assigneeUserId: task.assigneeUserId, notes: task.notes ?? '', priority: task.priority ?? 'Normal' }
      : { title: '', dueDate: this.usualDueDay, dueTime: '', assigneeUserId: null, notes: '', priority: 'Normal' as TaskPriority };
    this.taskSnap = JSON.stringify(this.taskForm);
    this.showTaskForm = true;
    this.cdr.markForCheck();
  }

  taskWrong(field: 'title' | 'dueDate'): string | null {
    if (!this.checked.has(this.taskForm) || this.taskForm[field]?.trim()) { return null; }
    return field === 'title' ? 'Enter what has to be done.' : 'Choose the day it is due.';
  }

  /** More than a year before or after the event: most likely a slip in the year (OPS-13). */
  private farFromEvent(day: string): boolean {
    const e = this.pack?.event;
    if (!e?.eventDate || this.editing?.dueDate.slice(0, 10) === day) { return false; }
    const at = (d: string) => Date.parse(d.slice(0, 10));
    const year = 366 * 86_400_000;
    return at(day) < at(e.eventDate) - year || at(day) > at(e.eventEndDate ?? e.eventDate) + year;
  }

  async saveTask(): Promise<void> {
    const f = this.taskForm;
    if (this.saving || !this.allRight([f], () => !!(this.taskWrong('title') || this.taskWrong('dueDate')))) { return; }
    if (this.farFromEvent(f.dueDate)) {
      const day = new Date(f.dueDate + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
      const answer = await Swal.fire({
        icon: 'question', titleText: `Is it due on ${day}?`, text: 'That is more than a year from the event.',
        showCancelButton: true, confirmButtonText: 'Yes, save it', cancelButtonText: 'Change the day', focusCancel: true,
      });
      if (!answer.isConfirmed) { return; }
    }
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
      this.api.deleteTask(task.eventTaskId).subscribe({
        next: () => {
          if (this.editing?.eventTaskId === task.eventTaskId) { this.showTaskForm = false; this.editing = null; }   // there is nothing left to save it to
          this.load();
        },
        error: e => this.fail(e, 'Could not delete the task.'),
      });
    });
  }

  /** Locked while it works: a double click added every task twice (OPS-04). */
  addingChecklist = false;

  addChecklist(): void {
    if (this.addingChecklist) { return; }
    this.addingChecklist = true;
    this.api.applyTemplate(this.eventId).subscribe({
      next: r => { this.addingChecklist = false; this.toast.success(r.added ? 'Checklist added' : 'Nothing new', r.added ? `${r.added} task${r.added === 1 ? '' : 's'} added.` : 'Every task in the standard checklist is already here.'); this.load(); },
      error: e => { this.addingChecklist = false; this.fail(e, 'Could not add the checklist.'); },
    });
  }

  dueText(t: OpsTask): string {
    const d = shortDay(t.dueDate);
    return t.dueTime ? `${d}, ${t.dueTime}` : d;
  }

  // ---- roster -----------------------------------------------------------------------------------------------

  addStaff(): void { this.staff.push({ userId: null, name: '', roleLabel: '', shiftStart: '', shiftEnd: '', notes: '' }); }
  removeStaff(i: number): void { this.staff.splice(i, 1); }

  staffWrong(s: StaffRow, field: 'name' | 'roleLabel'): string | null {
    if (!this.checked.has(s)) { return null; }
    if (field === 'roleLabel') { return s.roleLabel.trim() ? null : 'Enter the role.'; }
    return s.userId || s.name.trim() ? null : 'Choose a person, or type a name.';
  }

  /** "16:00–23:30", "from 16:00" when it has no end, "all day" without times: the warning said "09:30–null" (OPS-08). */
  shiftText(start: string | null, end: string | null): string {
    if (start && end) { return `${start}–${end}`; }
    return start ? `from ${start}` : end ? `until ${end}` : 'all day';
  }

  saveStaff(): void {
    if (!this.allRight(this.staff, () => this.staff.some(s => this.staffWrong(s, 'name') || this.staffWrong(s, 'roleLabel')))) { return; }
    this.saving = true;
    this.api.saveStaff(this.eventId, this.staff.map(s => ({
      userId: s.userId, name: s.userId ? null : s.name, roleLabel: s.roleLabel, shiftStart: s.shiftStart || null, shiftEnd: s.shiftEnd || null, notes: s.notes || null,
    })), this.versions.staff).subscribe({
      next: () => { this.saving = false; this.toast.success('Saved', 'The roster is updated.'); this.load('staff'); },
      error: e => this.listRefused(e, 'staff', 'Please check the roster.'),
    });
  }

  // ---- layout ---------------------------------------------------------------------------------------------------

  /** What is wrong with a number typed here; an empty box counts as 0 (OPS-11). */
  numberWrong(value: unknown, max: number): string | null {
    if (value == null || value === '') { return null; }
    const n = Number(value);
    return Number.isInteger(n) && n >= 0 && n <= max ? null : `Enter a whole number from 0 to ${max}.`;
  }

  private numberOf(value: unknown, max: number): number { return this.numberWrong(value, max) ? 0 : Number(value) || 0; }
  get tables(): number { return this.numberOf(this.layout.tables, 500); }
  private get seatsEach(): number { return this.numberOf(this.layout.seatsPerTable, 30); }

  get layoutWrong(): boolean {
    const l = this.layout;
    return !!(this.numberWrong(l.tables, 500) || this.numberWrong(l.seatsPerTable, 30) || this.numberWrong(l.buffetStations, 20));
  }

  saveLayout(): void {
    if (this.layoutWrong) { goToFirstMistake(); return; }
    this.saving = true;
    const l = this.layout;
    this.api.saveLayout(this.eventId, {
      style: l.style, tables: Number(l.tables) || 0, seatsPerTable: Number(l.seatsPerTable) || 0, buffetStations: Number(l.buffetStations) || 0,
      hasStage: l.hasStage, hasDanceFloor: l.hasDanceFloor, notes: l.notes || null,
    }, this.versions.layout).subscribe({
      next: () => { this.saving = false; this.toast.success('Saved', 'The layout is updated.'); this.load('layout'); },
      error: e => this.listRefused(e, 'layout', 'Please check the layout.'),
    });
  }

  get seats(): number { return this.tables * this.seatsEach; }

  /** How many guests the planned seats leave without one (0 when there are enough, or no guest count). */
  get seatGap(): number { return Math.max(0, (this.pack?.event.guestCount || 0) - this.seats); }

  /** Rows a theatre plan has room for; the page says how many more there are. */
  readonly maxRows = 40;
  get rowsLeftOut(): number { return this.layout.style === 'Theatre' && this.seatsEach ? Math.max(0, this.tables - this.maxRows) : 0; }

  /** The dance floor: in the middle of a U-shape, else between the stage and the seats or tables. */
  get danceTop(): number { return this.layout.style === 'U-shape' ? 105 : this.layout.hasStage ? 42 : 12; }
  get danceHeight(): number { return this.layout.style === 'U-shape' ? 60 : 34; }

  /** The plan drawn from the numbers: a stage along the top, tables in a grid (or seats in rows for theatre), buffet stations along the bottom. */
  get shapes(): Shape[] {
    const l = this.layout;
    const tables = this.tables;
    const out: Shape[] = [];
    const left = 20, right = 380, bottom = 250 - (this.buffets.length ? 25 : 0);
    // Seats and tables start under the dance floor, not on it; a U-shape goes round it (OPS-09).
    const top = l.hasDanceFloor && l.style !== 'U-shape' ? this.danceTop + this.danceHeight + 8 : l.hasStage ? 50 : 20;
    const width = right - left, height = bottom - top;

    if (l.style === 'Theatre') {
      // The rows and the seats in each as they were typed (it was always 24 to a row).
      const perRow = this.seatsEach, rows = Math.min(tables, this.maxRows);
      if (!perRow || !rows) { return out; }
      const stepX = Math.min(16, width / perRow), stepY = Math.min(16, height / rows), size = Math.max(2, Math.min(stepX, stepY) * 0.6);
      const start = 200 - (perRow * stepX) / 2;
      for (let row = 0; row < rows; row++) {
        for (let seat = 0; seat < perRow; seat++) {
          out.push({ kind: 'dot', x: start + (seat + 0.5) * stepX, y: top + (row + 0.5) * stepY, w: size, h: size });
        }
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

  get buffets(): number[] { return Array.from({ length: this.numberOf(this.layout.buffetStations, 20) }, (_, i) => i); }
}
