// Types and date arithmetic for the dashboard. No figures are computed here: every number shown comes from the API.

export const DAY = 86_400_000;

/** yyyy-MM-dd in the browser's own day (the API reads dates as India days, like the other screens). */
export function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

/** Parses yyyy-MM-dd as a local day (not UTC midnight, which would be the day before in India). */
export function parseYmd(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
}

/** Days from a to b, both counted (1 Dec to 3 Dec is 3). */
export function spanDays(a: Date, b: Date): number {
  return Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / DAY) + 1;
}

/** The same day-of-month in a month `delta` months away, clamped to that month's length (31 Mar − 1 month → 28/29 Feb). */
function shiftMonths(d: Date, delta: number): Date {
  const first = new Date(d.getFullYear(), d.getMonth() + delta, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return new Date(first.getFullYear(), first.getMonth(), Math.min(d.getDate(), last));
}

// ------------------------------------------------------------------------------------------------------------
// The period the figures cover, and the stretch they are compared with
// ------------------------------------------------------------------------------------------------------------

export type PeriodKey = 'today' | 'week' | 'month' | 'quarter' | 'fy' | 'custom';

export const PERIODS: { key: PeriodKey; label: string; short: string }[] = [
  { key: 'today', label: 'Today', short: 'Today' },
  { key: 'week', label: 'This week', short: 'Week' },
  { key: 'month', label: 'This month', short: 'Month' },
  { key: 'quarter', label: 'This quarter', short: 'Quarter' },
  { key: 'fy', label: 'This financial year', short: 'FY' },
  { key: 'custom', label: 'Custom range', short: 'Custom' },
];

/** The longest period the Insights endpoint accepts (InsightsController.MaxDays). */
export const MAX_PERIOD_DAYS = 366;

export interface Period {
  key: PeriodKey;
  from: Date;
  to: Date;
  /** The equally long stretch just before (or the same stretch of the previous week, month, quarter or year). */
  prevFrom: Date;
  prevTo: Date;
  /** "vs yesterday", "vs last month"… (the page states the exact days compared). */
  compareLabel: string;
}

/**
 * Resolves a period up to today, compared like for like: this month so far (1–3 Dec) against the same days of last
 * month (1–3 Nov), not against the whole of November. Weeks start on Monday; the financial year runs April to March
 * (as invoice numbering and Accounts Export already do); quarters are April–June, July–September and so on, which are
 * also the calendar quarters.
 */
export function resolvePeriod(key: PeriodKey, today: Date, custom?: { from: Date; to: Date }): Period {
  const t = startOfDay(today);
  switch (key) {
    case 'today': {
      const y = addDays(t, -1);
      return { key, from: t, to: t, prevFrom: y, prevTo: y, compareLabel: 'vs yesterday' };
    }
    case 'week': {
      const from = addDays(t, -((t.getDay() + 6) % 7));        // Monday
      return { key, from, to: t, prevFrom: addDays(from, -7), prevTo: addDays(t, -7), compareLabel: 'vs last week' };
    }
    case 'month': {
      const from = new Date(t.getFullYear(), t.getMonth(), 1);
      return { key, from, to: t, prevFrom: shiftMonths(from, -1), prevTo: shiftMonths(t, -1), compareLabel: 'vs last month' };
    }
    case 'quarter': {
      const from = new Date(t.getFullYear(), Math.floor(t.getMonth() / 3) * 3, 1);
      return { key, from, to: t, prevFrom: shiftMonths(from, -3), prevTo: shiftMonths(t, -3), compareLabel: 'vs last quarter' };
    }
    case 'fy': {
      const fyStartYear = t.getMonth() >= 3 ? t.getFullYear() : t.getFullYear() - 1;
      const from = new Date(fyStartYear, 3, 1);
      return { key, from, to: t, prevFrom: shiftMonths(from, -12), prevTo: shiftMonths(t, -12), compareLabel: 'vs last year' };
    }
    case 'custom': {
      const from = startOfDay(custom?.from ?? t), to = startOfDay(custom?.to ?? t);
      const len = spanDays(from, to);
      return { key, from, to, prevFrom: addDays(from, -len), prevTo: addDays(from, -1), compareLabel: 'vs the period before' };
    }
  }
}

/** Whole-figure change, or null when there is nothing to compare with. */
export interface Change {
  /** Percentage change; null when the earlier figure was 0 (a percentage would be meaningless). */
  pct: number | null;
  diff: number;
  dir: 'up' | 'down' | 'flat';
}

export function change(now: number, before: number): Change {
  const diff = now - before;
  return {
    diff,
    pct: before ? (diff / Math.abs(before)) * 100 : null,
    dir: Math.abs(diff) < 0.005 ? 'flat' : diff > 0 ? 'up' : 'down',
  };
}

/**
 * A change in words, without a sign (the arrow beside it shows the direction). Rounding printed "+0%" for a small rise, and a
 * figure that fell to nothing read "−100%" (review N-FE-54 to N-FE-62).
 */
export function pctText(c: Change): string {
  if (c.dir === 'flat') return 'no change';
  if (c.pct === null) return c.diff > 0 ? 'new' : 'no change';
  if (c.pct <= -99.95) return 'down to none';
  const size = Math.abs(c.pct);
  if (size < 0.1) return 'under 0.1%';
  return `${size < 10 ? size.toFixed(1) : Math.round(size)}%`;
}

// ------------------------------------------------------------------------------------------------------------
// Widgets
// ------------------------------------------------------------------------------------------------------------

/** What a widget is doing: still loading, loaded, or failed (with the API's own words where it gave any). */
export type Load<T> = { state: 'loading' } | { state: 'ready'; data: T } | { state: 'error'; error: string; reason: string };

export const LOADING = { state: 'loading' } as const;

/** One booking as the dashboard lists it (from GET Events/{status}/status). `raw` is the row the booking dialog needs. */
export interface DashEvent {
  id: number;
  date: Date | null;
  /** The last day; the same as `date` for a booking of one day. */
  endDate: Date | null;
  title: string;
  customer: string;
  venue: string;
  slot: string;
  statusId: number;
  owner: string;
  created: Date | null;
  holdExpires: Date | null;
  raw: unknown;
}

/** Something that needs a person's attention, with where to deal with it. */
export interface Attention {
  key: string;
  tone: 'error' | 'warning' | 'info';
  icon: string;
  title: string;
  text: string;
  link?: string;
  /** What follows the `?` of the link, for a page that opens on a tab. */
  query?: Record<string, string>;
}

/** One KPI card, ready to draw. */
export interface Kpi {
  key: string;
  label: string;
  icon: 'enquiries' | 'confirmed' | 'revenue' | 'dues';
  state: 'loading' | 'ready' | 'error';
  error?: string;
  value?: number;
  format?: 'int' | 'inr-compact';
  /** The exact figure (₹ in full) for the tooltip and screen readers. */
  exact?: string;
  link?: string;
  feature?: boolean;
  /** A change against the comparison period, already worded. */
  trend?: { dir: 'up' | 'down' | 'flat'; strong: string; text: string; tone: 'up' | 'down' | 'flat' | 'warn' };
  /** A line with no arrow (for figures that are not compared). */
  note?: string;
  foot?: string;
  mix?: { key: string; label: string; value: number; pct: number }[];
  aria: string;
}
