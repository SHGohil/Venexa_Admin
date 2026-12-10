/**
 * The sentence to show when an API call failed. The API answers a deliberate refusal with plain text written for the user
 * ("Venue already booked…"), and a validation failure or fault with a ProblemDetails object. Older screens showed only the
 * plain text, so a validation message fell through to their generic line. This reads both: the plain text, else the
 * validation messages, else the detail. A ProblemDetails title ("One or more validation errors occurred.") is never shown:
 * the caller's fallback says more. A downloaded file's error (a Blob) also falls back.
 */
export function apiErrorText(e: unknown, fallback: string, maxLength = 300): string {
  const body = (e as { error?: unknown } | null | undefined)?.error;
  if (typeof body === 'string') {
    const text = body.trim();
    // a long body is an HTML error page or a stack trace, not a message for a person
    return text && text.length < maxLength ? text : fallback;
  }
  if (!body || typeof body !== 'object' || body instanceof Blob) return fallback;
  const problem = body as { errors?: unknown; detail?: unknown };
  if (problem.errors && typeof problem.errors === 'object') {
    const messages = Object.values(problem.errors as Record<string, unknown>)
      .flat()
      .filter((m): m is string => typeof m === 'string' && m.trim() !== '');
    if (messages.length) return [...new Set(messages)].join(' ');
  }
  if (typeof problem.detail === 'string' && problem.detail.trim()) return problem.detail.trim();
  return fallback;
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
    return fallback;
  }
  let parsed: unknown = text;
  try {
    parsed = JSON.parse(text);   // a ProblemDetails object, or a JSON string ("…")
  } catch {
    // plain text
  }
  return apiErrorText({ error: parsed }, fallback, maxLength);
}
