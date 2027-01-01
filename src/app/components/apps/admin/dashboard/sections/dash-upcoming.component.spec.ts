import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DashEvent, addDays, startOfDay } from '../dashboard.models';
import { DashUpcomingComponent } from './dash-upcoming.component';

/** DASH-03: a booking of several days stays in the list while it runs, so its row must not read "1 days ago". */
describe('DashUpcomingComponent', () => {
  const today = startOfDay(new Date());

  const when = (first: number, last: number | null): string => {
    const e: DashEvent = {
      id: 1, date: addDays(today, first), endDate: last === null ? null : addDays(today, last), title: 'Expo', customer: 'Asha', venue: '', slot: '',
      statusId: 2, owner: '', created: null, holdExpires: null, raw: {},
    };
    TestBed.configureTestingModule({ imports: [DashUpcomingComponent], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(DashUpcomingComponent);
    fixture.componentRef.setInput('bookings', { state: 'ready', data: { upcoming: [e] } });
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).querySelector('.ui-timeline-when')?.textContent?.trim() ?? '';
  };

  it('says which day of a running booking today is', () => { expect(when(-1, 1)).toBe('Today, day 2 of 3'); });
  it('says so on its last day too', () => { expect(when(-2, 0)).toBe('Today, day 3 of 3'); });
  it('says Today on the first day', () => { expect(when(0, 2)).toBe('Today'); });
  it('says Today for a booking of one day', () => { expect(when(0, null)).toBe('Today'); });
  it('says Tomorrow', () => { expect(when(1, null)).toBe('Tomorrow'); });
  it('counts the days to a later booking', () => { expect(when(5, 6)).toBe('In 5 days'); });
});
