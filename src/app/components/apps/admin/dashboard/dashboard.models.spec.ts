import { addDays, change, parseYmd, resolvePeriod, spanDays, ymd } from './dashboard.models';

// G-12: the dashboard's date arithmetic (the figures themselves come from the API).
describe('dashboard periods', () => {
  const d = (s: string) => parseYmd(s)!;
  const days = (p: { from: Date; to: Date; prevFrom: Date; prevTo: Date }) => [ymd(p.from), ymd(p.to), ymd(p.prevFrom), ymd(p.prevTo)];

  it('reads yyyy-MM-dd as a local day and counts both ends of a span', () => {
    expect(ymd(d('2026-12-03'))).toBe('2026-12-03');
    expect(parseYmd('3/12/2026')).toBeNull();
    expect(spanDays(d('2026-12-01'), d('2026-12-03'))).toBe(3);
    expect(ymd(addDays(d('2026-12-31'), 1))).toBe('2027-01-01');
  });

  it('compares today with yesterday', () => {
    expect(days(resolvePeriod('today', d('2026-12-07')))).toEqual(['2026-12-07', '2026-12-07', '2026-12-06', '2026-12-06']);
  });

  it('starts the week on Monday and compares with the same days last week', () => {
    // 07 Dec 2026 is a Monday, 10 Dec a Thursday
    expect(days(resolvePeriod('week', d('2026-12-10')))).toEqual(['2026-12-07', '2026-12-10', '2026-11-30', '2026-12-03']);
    expect(days(resolvePeriod('week', d('2026-12-13')))).toEqual(['2026-12-07', '2026-12-13', '2026-11-30', '2026-12-06']);   // Sunday
  });

  it('compares this month so far with the same days of last month, clamped to its length', () => {
    expect(days(resolvePeriod('month', d('2026-12-03')))).toEqual(['2026-12-01', '2026-12-03', '2026-11-01', '2026-11-03']);
    expect(days(resolvePeriod('month', d('2027-03-31')))).toEqual(['2027-03-01', '2027-03-31', '2027-02-01', '2027-02-28']);
  });

  it('runs quarters and the financial year from April', () => {
    expect(days(resolvePeriod('quarter', d('2026-12-07')))).toEqual(['2026-10-01', '2026-12-07', '2026-07-01', '2026-09-07']);
    expect(days(resolvePeriod('fy', d('2027-02-10')))).toEqual(['2026-04-01', '2027-02-10', '2025-04-01', '2026-02-10']);
    expect(days(resolvePeriod('fy', d('2026-04-01')))).toEqual(['2026-04-01', '2026-04-01', '2025-04-01', '2025-04-01']);
  });

  it('compares a custom range with the equally long stretch just before it', () => {
    const p = resolvePeriod('custom', d('2026-12-07'), { from: d('2026-11-10'), to: d('2026-11-19') });
    expect(days(p)).toEqual(['2026-11-10', '2026-11-19', '2026-10-31', '2026-11-09']);
  });
});

describe('change between periods', () => {
  it('gives the difference, the percentage and the direction', () => {
    expect(change(150, 100)).toEqual({ diff: 50, pct: 50, dir: 'up' });
    expect(change(50, 100)).toEqual({ diff: -50, pct: -50, dir: 'down' });
    expect(change(100, 100).dir).toBe('flat');
  });

  it('has no percentage when there was nothing before', () => {
    expect(change(10, 0)).toEqual({ diff: 10, pct: null, dir: 'up' });
  });
});
