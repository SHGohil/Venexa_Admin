import { FormControl } from '@angular/forms';
import { afterEventNote, followUpDay, followUpDayProblem, lastFollowUpDay } from './follow-up-day';
import { localDay } from './local-day';

describe('the day of a follow-up', () => {
  const inDays = (n: number, from = localDay()) => { const d = new Date(`${from}T12:00:00`); d.setDate(d.getDate() + n); return localDay(d); };
  const YEAR = 'Choose a day within the next 2 years. Please check the year.';

  it('takes today up to two years ahead', () => {
    for (const day of [localDay(), inDays(30), lastFollowUpDay(), '', null, undefined]) { expect(followUpDayProblem(day)).withContext(String(day)).toBeNull(); }
    expect(Number(lastFollowUpDay().slice(0, 4))).toBe(new Date().getFullYear() + 2);
  });

  it('refuses a later day, a year of five digits and a day in the past, each in words', () => {
    for (const day of [inDays(1, lastFollowUpDay()), '2207-01-05', '9999-12-31', '20270-01-05', '12027-01-05']) { expect(followUpDayProblem(day)).withContext(day).toBe(YEAR); }
    expect(followUpDayProblem(inDays(-1))).toBe('Choose today or a later day.');
  });

  it('is a form rule that holds the words', () => {
    expect(followUpDay(new FormControl('2207-01-05'))).toEqual({ day: YEAR });
    expect(followUpDay(new FormControl(localDay()))).toBeNull();
  });

  it('warns for a day after the event only', () => {
    const event = inDays(20);
    expect(afterEventNote(inDays(21), `${event}T00:00:00`)).toContain('This is after the event date (');
    for (const day of [event, inDays(3), '', '2207-01-05']) { expect(afterEventNote(day, event)).withContext(day).toBe(''); }
    expect(afterEventNote(inDays(3), inDays(-5))).withContext('the event is over: every day is after it').toBe('');
    expect(afterEventNote(inDays(3), null)).withContext('no date yet').toBe('');
  });
});
