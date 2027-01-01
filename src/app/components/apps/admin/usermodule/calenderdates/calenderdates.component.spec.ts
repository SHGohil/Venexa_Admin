import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZoneChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NEVER, Subject, of } from 'rxjs';
import { environment } from 'src/environments/environment';
import { BookingHistoryService } from 'src/app/shared/services/booking-history.service';
import { CalenderService } from 'src/app/shared/services/calender.service';
import { EventDataService } from 'src/app/shared/services/event-data.service';
import { LeadSourcesService } from 'src/app/shared/services/lead-sources.service';
import { LostReasonsService } from 'src/app/shared/services/lost-reasons.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ReportsService } from 'src/app/shared/services/reports.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { BookingsAreaModule } from '../bookings-area.module';
import { CalenderdatesComponent } from './calenderdates.component';

// The calendar shows every booking, so sellers see what is free. A seller who sees only their own bookings was given the edit dialog
// for anyone's, and the save answered "Event not found" (22 Dec 2026). Someone else's booking now opens read-only.
describe('CalenderdatesComponent opening a booking', () => {
  let component: CalenderdatesComponent;
  let bookings: jasmine.SpyObj<BookingHistoryService>;
  let modal: jasmine.SpyObj<ModalService>;
  const adminsBooking = { eventsId: 1, guestName: 'Priya Shah', ownerUserId: 1, ownerName: 'admin' };
  const sellersBooking = { eventsId: 5, guestName: 'Ravi', ownerUserId: 7, ownerName: 'Dhrumi Patel' };

  /** Signs in as user 7 with these permissions, as GET /api/me answers. */
  const signIn = async (permissions: { key: string; scope: string }[]) => {
    const perm = TestBed.inject(PermissionService);
    const loading = perm.load();
    TestBed.inject(HttpTestingController).expectOne(`${environment.backendAPIURL}/me`).flush({ userId: 7, roleName: 'Test', permissions });
    await loading;
    component = TestBed.createComponent(CalenderdatesComponent).componentInstance;   // ngOnInit is not run: nothing is loaded
  };
  const seller = [{ key: 'events.view', scope: 'own' }, { key: 'events.edit.request', scope: 'all' }];

  beforeEach(() => {
    localStorage.setItem('user', JSON.stringify({ token: 't', userdata: { userId: 7 } }));
    bookings = jasmine.createSpyObj<BookingHistoryService>('BookingHistoryService', ['booking']);
    bookings.booking.and.returnValue(of({ eventsId: 5, guestName: 'Ravi, loaded' }));
    modal = jasmine.createSpyObj<ModalService>('ModalService', ['open', 'dismissAll']);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(),
        { provide: BookingHistoryService, useValue: bookings },
        { provide: ModalService, useValue: modal },
        { provide: CalenderService, useValue: {} },
        { provide: ReportsService, useValue: {} },
        { provide: EventDataService, useValue: {} },
        { provide: ToastService, useValue: {} },
        { provide: LeadSourcesService, useValue: {} },
        { provide: LostReasonsService, useValue: {} }],
    });
    TestBed.overrideComponent(CalenderdatesComponent, { set: { template: '', styleUrls: [] } });
  });

  afterEach(() => ['user', 'permissions'].forEach(k => localStorage.removeItem(k)));

  it("opens a seller's own booking in the edit dialog", async () => {
    await signIn(seller);
    component.onviewdeails(sellersBooking, null);
    expect(component.editingAllowed).toBeTrue();
    expect(modal.open).toHaveBeenCalled();
  });

  it("opens someone else's booking read-only, from the calendar's own row, without asking the API for it", async () => {
    await signIn(seller);
    component.onviewdeails(adminsBooking, null);
    expect(component.editingAllowed).toBeFalse();
    expect(component.viewdails).toBe(adminsBooking);
    expect(bookings.booking).not.toHaveBeenCalled();   // the API would answer "not found"
  });

  it("lets someone who sees every booking change anyone's", async () => {
    await signIn([{ key: 'events.view', scope: 'all' }, { key: 'events.edit.direct', scope: 'all' }]);
    component.onviewdeails(adminsBooking, null);
    expect(component.editingAllowed).toBeTrue();
  });

  it('shows a booking read-only, loaded from the API, to someone who may see it but not change it', async () => {
    await signIn([{ key: 'events.view', scope: 'all' }]);
    component.onviewdeails(sellersBooking, null);
    expect(component.editingAllowed).toBeFalse();
    expect(bookings.booking).toHaveBeenCalledOnceWith(5);
    expect(component.viewdails.guestName).toBe('Ravi, loaded');
  });
});

/**
 * UI-02 (23 Dec 2026): the chosen day's details open under the grid, which was below the screen, and the page stayed where it was, so a
 * click on a day seemed to do nothing. While the answer was on its way, and for good when it failed, the panel also kept the date and
 * the bookings of the day before.
 */
describe('CalenderdatesComponent choosing a day', () => {
  let fixture: ComponentFixture<CalenderdatesComponent>;
  let answers: Subject<unknown>[];
  let scroll: jasmine.Spy;

  const now = new Date();
  const key = (day: number) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const month = {
    month: now.getMonth() + 1,
    venuedata: [{ venueId: 1, venueName: 'Grand Hall' }],
    days: [10, 11].map(d => ({ date: `${key(d)}T00:00:00`, weekDay: 'Day', events: [], buffers: [] })),
  };
  const bookingsOn = (day: number, guestName: string) => ({
    previousdate: `${key(day - 1)}T00:00:00`, currentdate: `${key(day)}T00:00:00`, nextdate: `${key(day + 1)}T00:00:00`, previousDateEvents: [], nextDateEvents: [],
    currentDateEvents: [{ eventsId: day, guestName, eventStatusId: 2, eventDate: `${key(day)}T00:00:00`, venuelist: [], eventTimeIdslist: [], createdDate: now.toISOString() }],
  });

  const host = () => fixture.nativeElement as HTMLElement;
  const panel = () => host().querySelector<HTMLElement>('.cal-daypanel');
  const cell = (i: number) => host().querySelectorAll<HTMLElement>('td.cal-cell')[i];
  const choose = async (i: number) => {
    cell(i).click();
    fixture.detectChanges();
    await new Promise(done => setTimeout(done));
  };
  const answer = (send: (to: Subject<unknown>) => void) => { send(answers[answers.length - 1]); fixture.detectChanges(); };

  beforeEach(async () => {
    localStorage.setItem('user', JSON.stringify({ token: 't', userdata: { userId: 7 } }));
    localStorage.setItem('vx.calendar', JSON.stringify({ view: 'month', hidden: [] }));
    answers = [];
    const calendar = jasmine.createSpyObj<CalenderService>('CalenderService', ['onecalenderdates', 'specialdates', 'currentdateevents', 'daySlots']);
    calendar.onecalenderdates.and.returnValue(of(month) as never);
    calendar.specialdates.and.returnValue(of([]) as never);
    calendar.daySlots.and.returnValue(NEVER);
    calendar.currentdateevents.and.callFake((() => { const a = new Subject<unknown>(); answers.push(a); return a; }) as never);
    scroll = spyOn(HTMLElement.prototype, 'scrollIntoView');
    TestBed.configureTestingModule({
      imports: [BookingsAreaModule],
      providers: [provideZoneChangeDetection(), provideHttpClient(), provideHttpClientTesting(), provideRouter([]), { provide: CalenderService, useValue: calendar }],   // zone: the page redraws after each answer, as main.ts sets it up
    });
    fixture = TestBed.createComponent(CalenderdatesComponent);
    document.body.appendChild(fixture.nativeElement);   // the keyboard can only be on something that is in the page
    fixture.detectChanges();
    await new Promise(done => setTimeout(done));
    fixture.detectChanges();
    scroll.calls.reset();
  });

  afterEach(() => ['user', 'vx.calendar'].forEach(k => localStorage.removeItem(k)));

  it('moves the page to the chosen day and puts the keyboard on its date', async () => {
    expect(panel()).toBeNull();
    await choose(0);
    expect(scroll.calls.mostRecent().object).toBe(panel());
    expect(scroll.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ block: 'start' }));
    expect(document.activeElement).toBe(panel()!.querySelector('h2'));
    expect(document.activeElement!.textContent).toContain('10 ');
  });

  it("never shows one day's bookings under another day's date, and says so when a day cannot be loaded", async () => {
    await choose(0);
    answer(a => a.next(bookingsOn(10, 'Mehta wedding')));
    expect(panel()!.textContent).toContain('Mehta wedding');

    await choose(1);
    expect(panel()!.querySelector('h2')!.textContent).toContain('11 ');
    expect(panel()!.textContent).not.toContain('Mehta wedding');
    answer(a => a.error(new Error('offline')));
    expect(panel()!.querySelector('[role="alert"]')!.textContent).toContain('could not be loaded');
    expect(panel()!.textContent).not.toContain('Mehta wedding');

    panel()!.querySelector<HTMLButtonElement>('[role="alert"] button')!.click();
    answer(a => a.next(bookingsOn(11, 'Shah reception')));
    expect(panel()!.textContent).toContain('Shah reception');
    expect(panel()!.querySelector('[role="alert"]')).toBeNull();
  });

  it('goes back to the day in the grid when the details are closed', async () => {
    await choose(1);
    [...panel()!.querySelectorAll('button')].find(b => b.textContent!.trim() === 'Close')!.click();
    fixture.detectChanges();
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(cell(1));
    expect(scroll.calls.mostRecent().object).toBe(cell(1));
  });
});

// The Calendar bugs of the bug list (CAL-01, 03, 04 and 05; 1 Jan 2027).
describe('CalenderdatesComponent month, week and saved bookings', () => {
  let page: CalenderdatesComponent;
  let calendar: jasmine.SpyObj<CalenderService>;

  const booking = (eventsId: number, eventStatusId: number, venueId = 1) => ({ eventsId, eventStatusId, venuelist: [{ venueId }] });
  const show = (year: number, monthIndex: number) => { page.currentYear = year; page.currentMonthIndex = monthIndex; page.view = 'month'; };

  beforeEach(() => {
    calendar = jasmine.createSpyObj<CalenderService>('CalenderService', ['onecalenderdates', 'specialdates', 'currentdateevents', 'daySlots']);
    calendar.onecalenderdates.and.returnValue(NEVER);
    calendar.currentdateevents.and.returnValue(NEVER);
    calendar.daySlots.and.returnValue(NEVER);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: CalenderService, useValue: calendar },
        { provide: ModalService, useValue: jasmine.createSpyObj<ModalService>('ModalService', ['open', 'dismissAll']) }],
    });
    TestBed.overrideComponent(CalenderdatesComponent, { set: { template: '', styleUrls: [] } });
    page = TestBed.createComponent(CalenderdatesComponent).componentInstance;
  });
  afterEach(() => localStorage.removeItem('vx.calendar'));

  it('counts a booking of several days once (CAL-01)', () => {
    page.onecalendarData = { venuedata: [], days: [
      { events: [booking(1, 2), booking(2, 0)] }, { events: [booking(1, 2), booking(3, 2, 9)] }, { events: [booking(1, 2), booking(2, 0), booking(4, 3)] },
    ] };
    expect(page.monthSummary).toEqual({ confirmed: 2, held: 0, lapsed: 0, open: 1, lost: 1 });
    page.hiddenVenues = new Set([9]);
    expect(page.monthSummary!.confirmed).toBe(1);
  });

  it('opens Week in the month on screen, on the chosen day only when it is there (CAL-03)', () => {
    page.selectedDay = '2030-12-10';
    show(2031, 1);
    page.setView('week');
    expect(page.dayKey(page.weekStart)).toBe('2031-01-27');   // the week of 1 February
    show(2030, 11);
    page.setView('week');
    expect(page.dayKey(page.weekStart)).toBe('2030-12-09');
    page.selectedDay = '2031-02-01';   // its week is mostly January, which is what the month shows after choosing it in the week
    show(2031, 0);
    page.setView('week');
    expect(page.dayKey(page.weekStart)).toBe('2031-01-27');
  });

  it('asks again which slots are free after a booking is saved (CAL-04)', () => {
    page.onEventSaved();
    expect(calendar.daySlots).not.toHaveBeenCalled();   // no day is open
    page.selectedDay = '2031-02-10';
    page.onEventSaved();
    expect(calendar.daySlots).toHaveBeenCalledOnceWith('2031-02-10');
  });

  it('marks special dates of every year, for a week across New Year (CAL-05)', () => {
    calendar.specialdates.and.returnValue(of([{ date: '2030-12-31', year: 2030 }, { date: '2031-01-01', year: 2031 }, { date: null, year: 2031 }]) as never);
    page.getSpecialDates();
    expect(['2030-12-31T00:00:00', '2031-01-01T00:00:00', '2031-01-02T00:00:00'].map(d => page.isSpecialDate(d))).toEqual([true, true, false]);
  });
});
