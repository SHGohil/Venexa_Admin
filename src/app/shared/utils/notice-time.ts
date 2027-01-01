/**
 * When a notice came: "Today, 10:54 am", "Yesterday, 10:54 am", "3 days ago", and the day itself after a week (NOT-01, 1 Jan 2027).
 * A notice says what was true at that moment ("no one has replied for 16 hours"), so without it an older one misleads.
 */
export function noticeTime(at: string | null | undefined, now = new Date()): string {
  if (!at) { return ''; }
  const then = new Date(at);
  if (Number.isNaN(then.getTime())) { return ''; }
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((midnight(now) - midnight(then)) / 86_400_000);
  // a server's clock slightly ahead of this computer's is still today
  if (days <= 1) { return `${days === 1 ? 'Yesterday' : 'Today'}, ${then.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true })}`; }
  return days <= 7 ? `${days} days ago` : then.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}
