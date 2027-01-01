import { shortDay } from './short-day';

// OPS-13: a task due in 2100 read "31 Dec", like any other.
describe('shortDay', () => {
  const today = new Date(2026, 11, 29);
  it('leaves this year out and names any other', () => {
    expect(shortDay('2026-12-31T00:00:00', today)).toBe('31 Dec');
    expect(shortDay('2100-12-31', today)).toBe('31 Dec 2100');
    expect(shortDay('2027-01-02', today)).toBe('2 Jan 2027');
  });
});
