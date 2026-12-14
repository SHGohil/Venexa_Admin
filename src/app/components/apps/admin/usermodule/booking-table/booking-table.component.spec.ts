import { BookingTableComponent } from './booking-table.component';

/** Review N-UI-14 (12 Dec 2026): a booking logged a minute ago said "1 day open". */
describe('BookingTableComponent days open', () => {
  const table = Object.create(BookingTableComponent.prototype) as BookingTableComponent;

  it('counts calendar days, not hours rounded up', () => {
    const now = new Date(2026, 11, 14, 10, 0);
    expect(table.days(new Date(2026, 11, 14, 9, 59).toISOString(), now)).toBe(0);
    expect(table.days(new Date(2026, 11, 13, 23, 0).toISOString(), now)).toBe(1);
    expect(table.days(new Date(2026, 11, 4, 12, 0).toISOString(), now)).toBe(10);
    expect(table.days('not a date', now)).toBe(0);
  });
});
