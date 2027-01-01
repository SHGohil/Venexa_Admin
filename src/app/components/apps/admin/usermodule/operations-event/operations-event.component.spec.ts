import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import Swal, { SweetAlertResult } from 'sweetalert2';
import { OperationsService, OpsPack, OpsTask } from 'src/app/shared/services/operations.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { StatusWordPipe } from 'src/app/shared/utils/booking-status';
import { OperationsEventComponent } from './operations-event.component';

// GAP-08: only people who can open Day Operations are offered. A line given to someone else before that still says whose it is.
describe('OperationsEventComponent (who can be given work)', () => {
  const pack = {
    event: { eventsId: 5, guestName: 'Asha', eventDate: '2027-01-10', eventEndDate: '2027-01-10', venues: [], slots: [] },
    runOfShow: [
      { day: '2027-01-10', startTime: '18:00', endTime: null, title: 'Welcome', notes: null, ownerUserId: 2, ownerName: 'Seller' },
      { day: '2027-01-10', startTime: '19:00', endTime: null, title: 'Dinner', notes: null, ownerUserId: 1, ownerName: 'Ops lead' },
    ],
    tasks: [], staff: [{ userId: 2, name: 'Seller', roleLabel: 'Host', shiftStart: null, shiftEnd: null, notes: null }], layout: null,
  } as unknown as OpsPack;

  async function render() {
    TestBed.configureTestingModule({
      imports: [FormsModule, StatusWordPipe],
      declarations: [OperationsEventComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        { provide: OperationsService, useValue: { people: () => of([{ userId: 1, name: 'Ops lead' }]), pack: () => of(pack), staffClashes: () => of([]) } },
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '5' })) } },
        { provide: PermissionService, useValue: { has: () => true } },
        { provide: ToastService, useValue: { success: () => {} } },
      ],
    });
    const fixture = TestBed.createComponent(OperationsEventComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  const selects = (el: HTMLElement, label: string) => Array.from(el.querySelectorAll<HTMLSelectElement>(`select[aria-label^="${label}"]`));
  const offered = (select: HTMLSelectElement) => Array.from(select.options).map(o => o.textContent?.trim());

  it('shows whose a run-of-show line is when they can no longer be given work, and offers them on no other line', async () => {
    const [sellers, leads] = selects((await render()).nativeElement, 'Who looks after line');

    expect(sellers.selectedOptions[0].textContent?.trim()).toBe('Seller (no longer available)');
    expect(leads.selectedOptions[0].textContent?.trim()).toBe('Ops lead');
    expect(offered(leads)).toEqual(['Nobody in particular', 'Ops lead']);
  });

  // UI-19 (24 Dec 2026): a page that could not be read again after a save had no way back but refreshing the browser page.
  it('Try again after a save brings the page back, without calling the saved list unsaved', async () => {
    const page = (await render()).componentInstance;
    const api = TestBed.inject(OperationsService);
    page.run[0].title = 'Welcome drinks';
    expect(page.hasUnsavedChanges()).toBeTrue();
    api.saveRunOfShow = () => of(undefined) as never;
    api.pack = () => throwError(() => ({ status: 500 }));
    page.saveRun();
    expect(page.failed).not.toBe('');

    api.pack = () => of({ ...pack, runOfShow: [{ ...pack.runOfShow[0], title: 'Welcome drinks' }, pack.runOfShow[1]] });
    page.retry();
    expect(page.failed).toBe('');
    expect(page.loading).toBeFalse();
    expect(page.run[0].title).toBe('Welcome drinks');
    expect(page.hasUnsavedChanges()).toBeFalse();
  });

  it('does the same on the roster, where anyone else can be typed in', async () => {
    const fixture = await render();
    fixture.componentInstance.tab = 'staff';
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    const [person] = selects(fixture.nativeElement, 'Person');

    expect(person.selectedOptions[0].textContent?.trim()).toBe('Seller (no longer available)');
    expect(offered(person)).toEqual(['Someone not listed (type the name)', 'Seller (no longer available)', 'Ops lead']);
  });
});

// The bug list of Day operations (1 Jan 2027).
describe('OperationsEventComponent (lists, tasks and layout)', () => {
  const pad = (n: number) => String(n).padStart(2, '0');
  const today = (() => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; })();
  let api: jasmine.SpyObj<OperationsService>;
  let pack: OpsPack;
  let page: OperationsEventComponent;
  const answers = (...confirmed: boolean[]) => spyOn(Swal, 'fire').and.returnValues(
    ...confirmed.map(isConfirmed => Promise.resolve({ isConfirmed } as SweetAlertResult)));
  const settle = () => new Promise(resolve => setTimeout(resolve));

  const open = (id = '5') => {
    TestBed.configureTestingModule({
      providers: [
        { provide: OperationsService, useValue: api },
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id })) } },
        { provide: PermissionService, useValue: { has: () => true } },
        { provide: ToastService, useValue: { success: () => {} } },
      ],
    });
    TestBed.overrideComponent(OperationsEventComponent, { set: { template: '', styleUrls: [] } });
    page = TestBed.createComponent(OperationsEventComponent).componentInstance;
    page.ngOnInit();
  };

  beforeEach(() => {
    pack = {
      event: { eventsId: 5, guestName: 'Asha', eventDate: '2020-01-10T00:00:00', eventEndDate: '2020-01-12T00:00:00', venues: [], slots: [] },
      runOfShow: [], tasks: [], staff: [{ userId: null, name: 'Ravi', roleLabel: 'Host', shiftStart: null, shiftEnd: null, notes: null }], layout: null,
      runVersion: 'r1', staffVersion: 's1', layoutVersion: 'none',
    } as unknown as OpsPack;
    api = jasmine.createSpyObj<OperationsService>('OperationsService', ['people', 'pack', 'staffClashes', 'saveStaff', 'saveRunOfShow', 'saveLayout', 'addTask', 'applyTemplate']);
    api.people.and.returnValue(of([]));
    api.staffClashes.and.returnValue(of([]));
    api.pack.and.callFake(() => of(pack));
    api.addTask.and.returnValue(of({} as OpsTask));
  });

  // OPS-03
  it('sends the version the roster was opened at, also after a ticked task read the page again', () => {
    open();
    page.staff[0].notes = 'Early';
    pack = { ...pack, staffVersion: 's2', staff: [...pack.staff, { ...pack.staff[0], name: 'Meena' }] };
    api.saveRunOfShow.and.returnValue(of([]));
    page.saveRun();   // reads the page again; the roster being typed stays, so its version must stay too
    expect(page.staff.length).toBe(1);
    api.saveStaff.and.returnValue(of([]));
    page.saveStaff();
    expect(api.saveStaff.calls.mostRecent().args[2]).toBe('s1');
  });

  it('a roster someone else changed: Stay here keeps what was typed, Load the latest takes theirs', async () => {
    open();
    page.staff[0].notes = 'Early';
    pack = { ...pack, staffVersion: 's2', staff: [...pack.staff, { ...pack.staff[0], name: 'Meena' }] };
    api.saveStaff.and.returnValue(throwError(() => ({ status: 409, error: 'Someone else changed the roster.' })));
    answers(false, true);
    page.saveStaff();
    await settle();
    expect(page.staff.map(s => s.notes)).toEqual(['Early']);
    page.saveStaff();
    await settle();
    expect(page.staff.map(s => s.name)).toEqual(['Ravi', 'Meena']);
    expect(page.saving).toBeFalse();
  });

  // OPS-04
  it('sends the standard checklist once for a double click', () => {
    open();
    const answer = new Subject<{ added: number; skipped: number }>();
    api.applyTemplate.and.returnValue(answer);
    page.addChecklist();
    page.addChecklist();
    expect(api.applyTemplate).toHaveBeenCalledTimes(1);
    answer.next({ added: 8, skipped: 0 });
    page.addChecklist();
    expect(api.applyTemplate).toHaveBeenCalledTimes(2);
  });

  // OPS-05, OPS-06
  it('a new task is due today once the event has begun, and what is typed in it is not dropped without asking', async () => {
    open();
    await page.startTask(null);
    expect(page.taskForm.dueDate).toBe(today);
    expect(page.hasUnsavedChanges()).toBeFalse();
    page.taskForm.title = 'Call the florist';
    expect(page.hasUnsavedChanges()).toBeTrue();
    answers(false);
    void page.startTask({ eventTaskId: 9, title: 'Other', dueDate: '2020-01-10' } as OpsTask);
    await settle();
    expect(page.taskForm.title).toBe('Call the florist');
    expect(page.editing).toBeNull();
  });

  it('a new task for an event to come is due on its first day', async () => {
    pack = { ...pack, event: { ...pack.event, eventDate: '2090-05-01T00:00:00', eventEndDate: null } };
    open();
    await page.startTask(null);
    expect(page.taskForm.dueDate).toBe('2090-05-01');
  });

  // OPS-12, OPS-13
  it('names what is missing in a task and asks about a day far from the event', async () => {
    open();
    await page.startTask(null);
    expect(page.taskWrong('title')).toBeNull();
    page.taskForm.dueDate = '';
    await page.saveTask();
    expect(page.taskWrong('title')).toBe('Enter what has to be done.');
    expect(page.taskWrong('dueDate')).toBe('Choose the day it is due.');

    Object.assign(page.taskForm, { title: 'Pack up', dueDate: '2100-12-31' });
    answers(false, true);
    await page.saveTask();
    expect(api.addTask).not.toHaveBeenCalled();
    await page.saveTask();
    expect(api.addTask).toHaveBeenCalledTimes(1);
    Object.assign(page.taskForm, { title: 'Pack up', dueDate: '2020-01-14' });
    await page.saveTask();
    expect(api.addTask).toHaveBeenCalledTimes(2);   // near the event: nothing asked
  });

  it('names what is missing in a run of show and a roster line, only once Save was pressed', () => {
    open();
    page.addRun();
    page.addStaff();
    const line = page.run[0], person = page.staff[1];
    expect(page.runWrong(line, 'title')).toBeNull();
    page.saveRun();
    page.saveStaff();
    expect([page.runWrong(line, 'startTime'), page.runWrong(line, 'title')]).toEqual(['Enter the start time.', 'Enter what happens.']);
    expect([page.staffWrong(person, 'name'), page.staffWrong(person, 'roleLabel')]).toEqual(['Choose a person, or type a name.', 'Enter the role.']);
    expect(api.saveRunOfShow).not.toHaveBeenCalled();
    expect(api.saveStaff).not.toHaveBeenCalled();

    // OPS-02: any end before the start is the next day
    Object.assign(line, { startTime: '23:30', endTime: '00:30', title: 'Guests leave' });
    expect(page.nextDay(line)).toBeTrue();
    expect(page.runWrong(line, 'endTime')).toBeNull();
    Object.assign(line, { startTime: '18:30', endTime: '17:00' });
    expect(page.nextDay(line)).toBeTrue();
    expect(page.runWrong(line, 'endTime')).toBeNull();
    line.startTime = line.endTime = '01:30';
    expect(page.runWrong(line, 'endTime')).toBe('It must end after it starts.');
  });

  it('writes a shift with one time in words (OPS-08)', () => {
    open();
    expect([page.shiftText('09:30', '18:00'), page.shiftText('09:30', null), page.shiftText(null, '18:00'), page.shiftText(null, null)])
      .toEqual(['09:30–18:00', 'from 09:30', 'until 18:00', 'all day']);
  });

  // OPS-09
  it('draws a theatre in the rows and seats typed, clear of the dance floor', () => {
    open();
    Object.assign(page.layout, { style: 'Theatre', tables: 10, seatsPerTable: 12, hasStage: true, hasDanceFloor: true });
    const rows = new Map<number, number>();
    page.shapes.forEach(s => rows.set(s.y, (rows.get(s.y) ?? 0) + 1));
    expect([...rows.values()]).toEqual(Array(10).fill(12));
    expect(Math.min(...page.shapes.map(s => s.y - s.h / 2))).toBeGreaterThan(page.danceTop + page.danceHeight);
    expect(Math.max(...page.shapes.map(s => s.y))).toBeLessThan(250);
    page.layout.tables = 100;
    expect(page.rowsLeftOut).toBe(60);
  });

  // OPS-11
  it('says what is wrong with a number in the layout, counts it as none, and does not send it', () => {
    open();
    Object.assign(page.layout, { tables: -3, seatsPerTable: 12 });
    expect(page.numberWrong(-3, 500)).toBe('Enter a whole number from 0 to 500.');
    expect(page.numberWrong(1.5, 500)).not.toBeNull();
    expect(page.numberWrong(null, 500)).toBeNull();
    expect(page.seats).toBe(0);
    page.saveLayout();
    expect(api.saveLayout).not.toHaveBeenCalled();
  });

  // OPS-14
  for (const id of ['abc', '0', '-4', '99999999999']) {
    it(`says so for the address ${id} instead of loading for ever`, () => {
      open(id);
      expect(page.loading).toBeFalse();
      expect(page.failed).toContain('does not name an event');
      expect(api.pack).not.toHaveBeenCalled();
    });
  }
});
