import { formatDate } from '@angular/common';
import { AbstractControl } from '@angular/forms';
import { notPast } from '../validators/related-fields';
import { localDay } from './local-day';

// The day of a follow-up, wherever one is planned. A year typed wrongly (2207, or 2028 for 2027) was saved without a word: the follow-up
// left Today for the end of Upcoming, and nobody was reminded to call the guest (FU-01, 1 Jan 2027).

/** The last day a follow-up can be planned for; the API has the same limit. As the `max` of a date box it also keeps the year to four digits. */
export function lastFollowUpDay(): string {
  const day = new Date();
  day.setFullYear(day.getFullYear() + 2);
  return localDay(day);
}

/** Why a follow-up cannot be planned for this day, or null; an empty box is left to Validators.required. */
export function followUpDayProblem(day: string | null | undefined): string | null {
  if (!day) { return null; }
  if (day.length > 10 || day > lastFollowUpDay()) { return 'Choose a day within the next 2 years. Please check the year.'; }   // longer: a year of five digits
  return notPast({ value: day } as AbstractControl) ? 'Choose today or a later day.' : null;
}

/** The same as a form rule: its error `day` holds the words to show. */
export function followUpDay(control: AbstractControl): { day: string } | null {
  const problem = followUpDayProblem(control.value);
  return problem ? { day: problem } : null;
}

/** A follow-up after the event is usually a slip of one year. Only a warning, as it can be meant; not for an event that is already over. */
export function afterEventNote(day: string | null | undefined, eventDate: string | null | undefined): string {
  const event = String(eventDate ?? '').slice(0, 10);
  if (!day || followUpDayProblem(day) || event < localDay() || day <= event) { return ''; }
  return `This is after the event date (${formatDate(event, 'dd MMM yyyy', 'en-US')}). Please check the date.`;
}
