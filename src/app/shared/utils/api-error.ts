export const NO_CONNECTION = 'The server did not respond. Check your connection and try again.';
export const SERVER_FAULT = 'Something went wrong on the server. Please try again. If it keeps happening, contact support.';
const TOO_MANY = 'Too many tries in a short time. Please wait a minute and try again.';

/**
 * What the API itself said, or null when it sent no words for a person. The API answers a deliberate refusal with plain text written
 * for the user ("Venue already booked…"), and a validation failure or fault with a ProblemDetails object. This reads both: the plain
 * text, else the validation messages, else the detail. A ProblemDetails title ("One or more validation errors occurred.") is never
 * shown, and neither is an error page of the web server in front of the API, however short, or a downloaded file's error (a Blob).
 */
export function apiRefusalText(e: unknown, maxLength = 300): string | null {
  const body = (e as { error?: unknown } | null | undefined)?.error;
  if (typeof body === 'string') {
    const text = body.trim();
    // a long body is a stack trace, not a message for a person
    return text && !text.startsWith('<') && text.length < maxLength ? text : null;
  }
  if (!body || typeof body !== 'object' || body instanceof Blob) return null;
  const problem = body as { errors?: unknown; detail?: unknown };
  if (problem.errors && typeof problem.errors === 'object') {
    const messages = Object.values(problem.errors as Record<string, unknown>)
      .flat()
      .filter((m): m is string => typeof m === 'string' && m.trim() !== '');
    if (messages.length) return [...new Set(messages)].join(' ');
  }
  return typeof problem.detail === 'string' && problem.detail.trim() ? problem.detail.trim() : null;
}

/** Why a call failed when the API sent no words: the cause its status gives away, or null when that says nothing (a plain 400). */
export function technicalReason(e: unknown): string | null {
  const status = (e as { status?: unknown } | null | undefined)?.status;
  if (typeof status !== 'number') return null;
  if (status === 0) return NO_CONNECTION;
  if (status === 403) return 'You are not allowed to do this. Ask an administrator if you need it.';
  if (status === 404) return 'This no longer exists, or you cannot see it.';
  if (status === 429) return TOO_MANY;
  return status >= 500 ? SERVER_FAULT : null;
}

/**
 * The sentence to show when an API call failed: the API's own words, else the technical reason, else the caller's fallback. The
 * fallback ("Please check the details.") is so shown only when the details may really be wrong: a lost connection, a server fault
 * and "not allowed" used to be blamed on what was typed (UI-15, 23 Dec 2026). A screen with better words for one status puts them
 * between `apiRefusalText` and this (see `cancel-booking`).
 */
export function apiErrorText(e: unknown, fallback: string, maxLength = 300): string {
  return apiRefusalText(e, maxLength) ?? technicalReason(e) ?? fallback;
}

/** The same on the customers' own pages: a guest has no administrator or support to ask, so there the fallback says what to do. */
export function guestErrorText(e: unknown, fallback: string): string {
  const status = (e as { status?: unknown } | null | undefined)?.status;
  return apiRefusalText(e) ?? (status === 0 ? NO_CONNECTION : status === 429 ? TOO_MANY : fallback);
}

/**
 * The same for a download (`responseType: 'blob'`), whose error body arrives as a Blob: it is read, as plain text or as a JSON
 * ProblemDetails, and then given the same treatment. The vendor CSVs and the e-invoice downloads showed only their own fallback,
 * or the raw JSON of a validation failure, instead of the API's message (review CON-12, 10 Dec 2026). An e-invoice refusal lists
 * every missing detail, so those callers allow a longer message.
 */
export async function apiErrorTextAsync(e: unknown, fallback: string, maxLength = 300): Promise<string> {
  const body = (e as { error?: unknown } | null | undefined)?.error;
  if (!(body instanceof Blob)) {
    return apiErrorText(e, fallback, maxLength);
  }
  let text: string;
  try {
    text = await body.text();
  } catch {
    return technicalReason(e) ?? fallback;
  }
  let parsed: unknown = text;
  try {
    parsed = JSON.parse(text);   // a ProblemDetails object, or a JSON string ("…")
  } catch {
    // plain text
  }
  return apiErrorText({ error: parsed, status: (e as { status?: unknown }).status }, fallback, maxLength);
}
