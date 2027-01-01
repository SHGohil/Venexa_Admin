import { FormControl } from '@angular/forms';
import { localDay } from './local-day';
import { firstMoneyDay, receivedDay, receivedDayDoubt, receivedDayProblem } from './payment-day';

const on = (years: number, days = 0): string => { const d = new Date(); return localDay(new Date(d.getFullYear() + years, d.getMonth(), d.getDate() + days)); };

describe('the days of money', () => {
  const YEAR = 'This is more than 2 years ago. Please check the year.', FUTURE = 'The date received cannot be in the future.';

  it('takes the last two years for an entry, and an empty box', () => {
    for (const day of ['', null, undefined, localDay(), on(0, -40), on(-2, 1)]) { expect(receivedDayProblem(day)).withContext(String(day)).toBeNull(); }
    for (const day of ['2002-12-26', '0026-12-26', on(-2, -2)]) { expect(receivedDayProblem(day)).withContext(day).toBe(YEAR); }
    for (const day of [on(0, 1), '20260-12-26']) { expect(receivedDayProblem(day)).withContext(day).toBe(FUTURE); }
    expect(receivedDay(new FormControl('2002-12-26'))).toEqual({ day: YEAR });
    expect(receivedDay(new FormControl(''))).toBeNull();
  });

  it('asks once about an earlier financial year and a day before the booking was made', () => {
    jasmine.clock().install().mockDate(new Date(2027, 0, 1, 12));
    try {
      for (const day of ['', null, '2026-04-01', '2026-12-31', '2027-01-01']) { expect(receivedDayDoubt(day, null)).withContext(String(day)).toBe(''); }
      expect(receivedDayDoubt('2026-03-31', '2026-01-10T00:00:00')).toBe('31 Mar 2026 is in an earlier financial year (2025-26).');
      expect(receivedDayDoubt('2026-12-20', '2026-12-22T00:00:00')).toBe('20 Dec 2026 is before the booking was made (22 Dec 2026).');
      expect(receivedDayDoubt('2026-12-22', '2026-12-22T00:00:00')).withContext('the day it was made').toBe('');
      expect(receivedDayDoubt('2026-03-31', '2026-12-22T00:00:00')).toBe('31 Mar 2026 is in an earlier financial year (2025-26), and before the booking was made (22 Dec 2026).');
      jasmine.clock().mockDate(new Date(2027, 3, 1, 12));
      expect(receivedDayDoubt('2027-03-31', null)).withContext('from 1 April').toBe('31 Mar 2027 is in an earlier financial year (2026-27).');
    } finally { jasmine.clock().uninstall(); }
  });

  it('counts two years from 29 February as the server does', () => {
    jasmine.clock().install().mockDate(new Date(2028, 1, 29, 12));
    try { expect(firstMoneyDay()).toBe('2026-02-28'); } finally { jasmine.clock().uninstall(); }
  });
});
