/**
 * "31 Dec", or "31 Dec 2100" when it is not this year: without the year a wrong one was not noticed (OPS-13, 1 Jan 2027).
 * `day` is a calendar day, "2026-12-31" with or without a time.
 */
export function shortDay(day: string, today = new Date()): string {
  const d = new Date(day.slice(0, 10) + 'T00:00:00');
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
}
