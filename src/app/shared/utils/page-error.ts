import { apiErrorText, apiRefusalText } from './api-error';

/** Failed calls a page has taken care of: the general pop-up leaves them alone (see `AuthInterceptor.reportLoad`). */
const handled = new WeakSet<object>();
/** When, and at which address, a page last said that the server, not one record, was the trouble. */
let saidAt = 0;
let saidOn = '';

/** No answer, too many tries or a server fault: the server is the trouble, so the other loads of the page fail with it. */
export function isServerWide(e: unknown): boolean {
  const status = (e as { status?: unknown } | null | undefined)?.status;
  return typeof status === 'number' && (status === 0 || status === 429 || status >= 500);
}

/** The API refused what was chosen (the last day before the first, too long a period): asking the same again gets the same answer, so
 *  the page gives the reason without "Try again". */
export function isRefused(e: unknown): boolean { return (e as { status?: unknown } | null | undefined)?.status === 400; }

/** For a load nobody asked for (a refresh every minute): it may fail without a word, and what is on screen stays. */
export function keepQuiet(e: unknown): void {
  if (e && typeof e === 'object') { handled.add(e); }
}

/**
 * Why a page or list could not be loaded, for the page to show in its place; the general pop-up then stays closed. A failed load used
 * to be said twice, in a pop-up and on the page, and the page guessed the reason ("The booking may have been deleted", "Please check
 * your connection") when the server had failed (UI-18, 24 Dec 2026).
 *
 * `gone` is the page's own sentence for a record that is not there or not this person's: it is used for a 404 and a 403 only. For a
 * 404 it goes before the words of the API, which are a bare "Event not found." also for a booking of someone else.
 */
export function pageError(e: unknown, gone?: string): string {
  keepQuiet(e);
  if (isServerWide(e)) { saidAt = Date.now(); saidOn = location.href; }
  const status = (e as { status?: unknown } | null | undefined)?.status;
  if (status === 404 && gone) { return gone; }
  if (status === 403 || status === 404) {
    return apiRefusalText(e) ?? gone ?? (status === 403 ? 'You are not allowed to see this. Ask an administrator if you need it.' : 'This no longer exists, or you cannot see it.');
  }
  // The reference of a server fault is left to the general pop-up: in a page's message it only puzzled people (24 Dec 2026).
  return apiErrorText(e, 'Please try again. If it keeps happening, contact support.');
}

/** A fault on the server carries the request's trace id (T40): shown so a person can quote it, and support can find the log lines. */
export function faultReference(e: unknown): string | null {
  const error = e as { status?: number; headers?: { get(name: string): string | null }; error?: { traceId?: unknown } } | null | undefined;
  if (!error || !((error.status ?? 0) >= 500)) { return null; }
  const trace = error.headers?.get?.('X-Trace-Id') ?? error.error?.traceId;
  return typeof trace === 'string' && /^[0-9a-f]{32}$/i.test(trace) ? `Reference ${trace}: quote it if you report this.` : null;
}

/** True when a page has taken care of this failure itself. */
export function isHandled(e: unknown): boolean { return !!e && typeof e === 'object' && handled.has(e); }

/** True when the page on screen has said, at this time or later, that the server is the trouble. What the page before it said is gone. */
export function pageSaidSince(time: number): boolean { return saidAt >= time && saidOn === location.href; }
