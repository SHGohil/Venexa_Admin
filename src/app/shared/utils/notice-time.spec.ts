import { noticeTime } from './notice-time';

describe('noticeTime', () => {
  const now = new Date(2027, 0, 10, 9, 0);
  const at = (day: number, hour: number, minute = 0) => noticeTime(new Date(2027, 0, day, hour, minute).toISOString(), now).toLowerCase().replace(/\s+/g, ' ');

  it('says the time for today and yesterday, then how many days ago, then the day', () => {
    expect(at(10, 0, 5)).toBe('today, 12:05 am');
    expect(at(10, 9, 2)).toBe('today, 9:02 am');      // the server's clock is a little ahead
    expect(at(9, 22, 54)).toBe('yesterday, 10:54 pm');
    expect(at(8, 23, 59)).toBe('2 days ago');
    expect(at(3, 8)).toBe('7 days ago');
    expect(at(2, 8)).toBe('02 jan 2027');
  });

  it('says nothing for a notice without a time', () => {
    expect(noticeTime(null)).toBe('');
    expect(noticeTime('nonsense')).toBe('');
  });
});
