import { HttpErrorResponse } from '@angular/common/http';
import { MonoTypeOperatorFunction, throwError, timeout } from 'rxjs';

/** How long someone waits at the sign-in page for a server that does not answer. */
export const ANSWER_SECONDS = 20;
export const NO_ANSWER = 'The server did not answer. Please try again in a moment.';

/**
 * Gives up on a call that gets no answer: a server that takes the request and then hangs. The browser itself waits for minutes, and the
 * button stayed on "Signing in…" without a word (LOGIN-02, 31 Dec 2026). It fails like a lost connection (status 0), with a sentence of
 * its own that `apiErrorText` shows. Pass `text` for a call that may have done its work all the same, and say what to do then.
 */
export function answerWithin<T>(text = NO_ANSWER): MonoTypeOperatorFunction<T> {
  return timeout({
    first: ANSWER_SECONDS * 1000,
    with: () => throwError(() => new HttpErrorResponse({ status: 0, statusText: 'No answer', error: text })),
  });
}
