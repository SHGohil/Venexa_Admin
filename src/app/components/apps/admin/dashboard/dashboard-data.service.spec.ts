import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { BillingService } from 'src/app/shared/services/billing.service';
import { FollowUpsService } from 'src/app/shared/services/follow-ups.service';
import { InsightsService } from 'src/app/shared/services/insights.service';
import { PaymentsService } from 'src/app/shared/services/payments.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { PrivacyService } from 'src/app/shared/services/privacy.service';
import { ReportsService } from 'src/app/shared/services/reports.service';
import { SetupService } from 'src/app/shared/services/setup.service';
import { TodaysqueryService } from 'src/app/shared/services/todaysquery.service';
import { DashboardDataService } from './dashboard-data.service';
import { DashEvent, addDays, startOfDay, ymd } from './dashboard.models';

const today = startOfDay(new Date());
/** The API's form of a day: midnight without a time zone. */
const day = (offset: number) => `${ymd(addDays(today, offset))}T00:00:00`;

/** Answers like GET Events/{status}/status: `when` looks at the last day of a booking, `from` and `to` at its first day. */
function apiWith(rows: any[]) {
  return (status: number, filters: { when?: string; from?: string; to?: string }) => of(rows.filter(r => {
    if (r.eventStatusId !== status) { return false; }
    if (!r.eventDate) { return !filters.from && !filters.to; }
    const first = r.eventDate.slice(0, 10), last = (r.eventEndDate ?? r.eventDate).slice(0, 10);
    return (filters.when !== 'upcoming' || last >= ymd(today)) && (!filters.from || first >= filters.from) && (!filters.to || first <= filters.to);
  }));
}

/** The dashboard's data over these bookings and this many overdue follow-ups; nothing is loaded yet. */
function dataWith(rows: any[], overdue = 0): DashboardDataService {
  TestBed.configureTestingModule({
    providers: [DashboardDataService,
      { provide: PermissionService, useValue: { has: (p: string) => p === 'events.view' || p === 'followups.view', canEditEvents: false } },
      { provide: ReportsService, useValue: { getDailyquery: apiWith(rows) } },
      { provide: FollowUpsService, useValue: { summary: () => of({ dueToday: 0, overdue, upcoming: 0 }), list: () => of({ items: [], total: 0 }) } },
      ...[TodaysqueryService, PaymentsService, BillingService, PrivacyService, SetupService, InsightsService].map(provide => ({ provide, useValue: {} }))],
  });
  return TestBed.inject(DashboardDataService);
}

describe('DashboardDataService bookings', () => {
  const upcoming = (rows: any[]): DashEvent[] => {
    const data = dataWith(rows);
    data.loadBookings();
    const b = data.bookings();
    if (b.state !== 'ready') { throw new Error(`bookings are ${b.state}`); }
    return b.data.upcoming;
  };

  // DASH-03: it left the list on its second day, because the API was asked for first days from today on.
  it('keeps a confirmed booking of several days until its last day', () => {
    const list = upcoming([
      { eventsId: 1, eventStatusId: 2, eventDate: day(-3), eventEndDate: day(-1) },
      { eventsId: 2, eventStatusId: 2, eventDate: day(-2), eventEndDate: day(0) },
      { eventsId: 3, eventStatusId: 2, eventDate: day(-1), eventEndDate: day(1) },
      { eventsId: 4, eventStatusId: 2, eventDate: day(0) },
    ]);
    expect(list.map(e => e.id)).toEqual([2, 3, 4]);
    expect(list[1].endDate).toEqual(addDays(today, 1));
  });

  it('keeps to the next 60 days', () => {
    const list = upcoming([
      { eventsId: 1, eventStatusId: 2, eventDate: day(60) },
      { eventsId: 2, eventStatusId: 2, eventDate: day(61) },
      { eventsId: 3, eventStatusId: 1, eventDate: day(61) },
    ]);
    expect(list.map(e => e.id)).toEqual([1]);
  });

  // DASH-04: only the first slot was shown, so a booking for breakfast and lunch read as breakfast only.
  it('says how many more time slots a booking has', () => {
    const slots = (...names: string[]) => names.map((eventTimeName, i) => ({ eventTimeId: i + 1, eventTimeName }));
    const list = upcoming([
      { eventsId: 1, eventStatusId: 2, eventDate: day(1), eventTimeIdslist: slots('Breakfast') },
      { eventsId: 2, eventStatusId: 2, eventDate: day(2), eventTimeIdslist: slots('Breakfast', 'Lunch') },
      { eventsId: 3, eventStatusId: 2, eventDate: day(3), eventTimeIdslist: slots('Breakfast', 'Lunch', 'Dinner') },
      { eventsId: 4, eventStatusId: 2, eventDate: day(4), eventTimeIdslist: [] },
    ]);
    expect(list.map(e => e.slot)).toEqual(['Breakfast', 'Breakfast +1', 'Breakfast +2', '']);
  });
});

describe('DashboardDataService events today', () => {
  // DASH-01: the API's list of the day holds every booking on it, so enquiries and lost bookings were counted as events.
  const todays = (...statuses: number[]): DashboardDataService => {
    const data = dataWith([]);
    TestBed.inject(TodaysqueryService).getTodaysquerys = () => of(statuses.map((eventStatusId, i) => ({ eventsId: i + 1, eventStatusId })));
    data.loadToday();
    return data;
  };

  it('counts only the confirmed bookings of the day', () => {
    const data = todays(2, 0, 2, 1, 3, 2);
    expect(data.ledger().events).toBe(3);
    expect(data.overview()).toContain('3 events on the floor today');
  });

  it('says there are none when nothing of the day is confirmed', () => {
    const data = todays(0, 1, 3);
    expect(data.ledger().events).toBe(0);
    expect(data.overview()).toContain('No events on the floor today');
  });
});

describe('DashboardDataService attention', () => {
  // DASH-02: the limit was midnight at the start of the third day, so a hold ending later that day was left out.
  it('counts every tentative hold that runs out within 72 hours', () => {
    const hold = (eventsId: number, hours: number) => (
      { eventsId, eventStatusId: 1, eventDate: day(30), holdExpiresAt: new Date(Date.now() + hours * 3_600_000).toISOString() });
    const data = dataWith([hold(1, 19), hold(2, 71), hold(3, 71), hold(4, 73)]);
    data.loadBookings();
    expect(data.attention().map(a => a.title)).toEqual(['3 tentative holds lapsing']);
  });

  // DASH-05: it opened the Today tab, which lists other follow-ups.
  it('opens the Overdue tab of Follow-ups from the overdue follow-ups', () => {
    const data = dataWith([], 3);
    data.loadFollowUps();
    const [item] = data.attention();
    expect(item.title).toBe('3 overdue follow-ups');
    expect(item.link).toBe('/follow-ups');
    expect(item.query).toEqual({ tab: 'overdue' });
  });
});
