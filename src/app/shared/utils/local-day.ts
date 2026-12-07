// Calendar days as the person at the screen counts them.
//
// `date.toISOString().slice(0, 10)` is the day in UTC, not the local one: from midnight to 05:30 in India it is still
// yesterday, so a screen that opened on "today" that way opened on the day before (code review F6). Build day strings
// from the local date parts instead. Staff browsers are set to India time, so the local day is the business's day.

const pad = (n: number) => String(n).padStart(2, '0');

/** `yyyy-mm-dd` of the local calendar day that `date` (default: now) falls on. */
export function localDay(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** `yyyy-mm-ddT00:00:00` (no time zone): the start of that local day, in the form the API's DateTime query values take. */
export function localDayStart(date: Date = new Date()): string {
  return `${localDay(date)}T00:00:00`;
}
