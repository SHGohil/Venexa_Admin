import { formatDate } from '@angular/common';
import { AbstractControl } from '@angular/forms';
import { localDay } from './local-day';

// The days of money: when an entry was received and when an instalment is due. The API has the same limits for an entry; here they are said
// beside the box. A wrong year was saved without a word, and a saved entry cannot be edited, only reversed (PAY-01, 1 Jan 2027).

const YEARS_BACK = 2;

/** `day` (`yyyy-mm-dd`) moved by whole years; 29 February becomes the 28th where there is none, as on the server. */
function plusYears(day: string, years: number): string {
  const year = Number(day.slice(0, 4)) + years;
  const noLeapDay = day.slice(5) === '02-29' && new Date(year, 1, 29).getMonth() !== 1;
  return `${String(year).padStart(4, '0')}-${noLeapDay ? '02-28' : day.slice(5)}`;
}

/** The first day money can be dated. As the `min` of a date box it is only a hint to its picker: a typed day gets past it. */
export function firstMoneyDay(): string { return plusYears(localDay(), -YEARS_BACK); }

/** The Indian financial year a day falls in, April to March, as receipt numbers write it: 2026-27. */
function financialYear(day: string): string {
  const year = Number(day.slice(0, 4)) - (day.slice(5, 7) < '04' ? 1 : 0);
  return `${year}-${String((year + 1) % 100).padStart(2, '0')}`;
}

const say = (day: string): string => formatDate(day, 'd MMM yyyy', 'en-US');

/**
 * What to ask about before an entry of this day is saved, or '' (PAY-01): a day in an earlier financial year, or before the booking was
 * made. Both can be right (a booking typed in late), so they are asked and not refused; when both are true it is one question.
 */
export function receivedDayDoubt(day: string | null | undefined, bookedOn: string | null | undefined): string {
  if (!day) { return ''; }
  const booked = String(bookedOn ?? '').slice(0, 10), why: string[] = [];
  if (financialYear(day) < financialYear(localDay())) { why.push(`in an earlier financial year (${financialYear(day)})`); }
  if (booked && day < booked) { why.push(`before the booking was made (${say(booked)})`); }
  return why.length ? `${say(day)} is ${why.join(', and ')}.` : '';
}

/** Why an entry cannot have been received on this day, or null; an empty box means today. */
export function receivedDayProblem(day: string | null | undefined): string | null {
  if (!day) { return null; }
  if (day.length > 10 || day > localDay()) { return 'The date received cannot be in the future.'; }   // longer: a year of five digits
  return day < firstMoneyDay() ? `This is more than ${YEARS_BACK} years ago. Please check the year.` : null;
}

/** The same as a form rule: its error `day` holds the words to show. */
export function receivedDay(control: AbstractControl): { day: string } | null {
  const problem = receivedDayProblem(control.value);
  return problem ? { day: problem } : null;
}

/**
 * What to look at again in the day an instalment is due, or null (PAY-04). Never a refusal: a booking typed in late has instalments from
 * before today, and some customers pay after the event. `year` is given for more than 3 years ago or more than a year after the event, where
 * a typing slip is likely, to be written out in front.
 */
export function dueDayWarning(day: string | null | undefined, eventDate: string | null | undefined): { year: string; text: string } | null {
  if (!day) { return null; }
  const today = localDay(), event = String(eventDate ?? '').slice(0, 10), year = day.slice(0, 4);
  if (day < today) {
    return { year: day < plusYears(today, -3) ? year : '', text: 'This day has passed, so the instalment is overdue at once unless the money received covers it. Please check the date.' };
  }
  if (!event || day <= event) { return null; }
  return { year: day > plusYears(event, 1) ? year : '', text: `This is after the event date (${say(event)}). Please check the date.` };
}
