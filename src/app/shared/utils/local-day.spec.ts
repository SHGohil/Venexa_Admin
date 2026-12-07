import { localDay, localDayStart } from './local-day';

// F6: the day is the local one, never the UTC one.
describe('localDay', () => {
  it('formats a date by its local year, month and day, padded', () => {
    expect(localDay(new Date(2026, 0, 5, 9, 30))).toBe('2026-01-05');
    expect(localDay(new Date(2026, 11, 31, 23, 59, 59))).toBe('2026-12-31');
  });

  it('keeps the local day just after midnight, where toISOString() can give the day before', () => {
    // 00:15 local time: in India (UTC+05:30) this is 18:45 the previous day in UTC.
    const justAfterMidnight = new Date(2026, 11, 7, 0, 15);
    expect(localDay(justAfterMidnight)).toBe('2026-12-07');
    if (justAfterMidnight.getTimezoneOffset() < 0) {
      // Only true east of UTC (as in India): shows the bug the helper replaces.
      expect(justAfterMidnight.toISOString().slice(0, 10)).toBe('2026-12-06');
    }
  });

  it('defaults to today', () => {
    const now = new Date();
    expect(localDay()).toBe(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`);
  });

  it('gives the start of the local day for API date values', () => {
    expect(localDayStart(new Date(2026, 2, 9, 4, 0))).toBe('2026-03-09T00:00:00');
  });
});
