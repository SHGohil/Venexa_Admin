import { HttpErrorResponse } from '@angular/common/http';
import { NO_CONNECTION, SERVER_FAULT, apiErrorText, apiErrorTextAsync, guestErrorText } from './api-error';

// Older screens showed only a plain-text body; a ProblemDetails body fell through to their generic line.
describe('apiErrorText', () => {
  const failed = (error: unknown, status = 400) => new HttpErrorResponse({ error, status });

  it('shows the API\'s own plain-text reason', () => {
    expect(apiErrorText(failed('Venue already booked for that slot. '), 'Please try again.')).toBe('Venue already booked for that slot.');
  });

  it('shows the validation messages of a ProblemDetails body, once each, and not its title', () => {
    const body = { title: 'One or more validation errors occurred.', status: 400,
      errors: { Name: ['The name is too long.'], Phone: ['Enter a 10-digit phone number.', 'The name is too long.'] } };
    expect(apiErrorText(failed(body), 'Please check the details.')).toBe('The name is too long. Enter a 10-digit phone number.');
  });

  it('shows the detail when there are no validation messages', () => {
    expect(apiErrorText(failed({ title: 'Conflict', detail: 'The quote was already accepted.' }, 409), 'x')).toBe('The quote was already accepted.');
  });

  // UI-15 (23 Dec 2026): all of these said "Please check the details", as if the person had typed something wrong
  it('names the real reason when the API sent no words', () => {
    const says = (status: number, body: unknown = null) => apiErrorText(failed(body, status), 'Please check the details.');
    expect(says(0, new ProgressEvent('error'))).toBe(NO_CONNECTION);
    expect(says(403)).toBe('You are not allowed to do this. Ask an administrator if you need it.');
    expect(says(404, { title: 'Not Found', status: 404 })).toBe('This no longer exists, or you cannot see it.');
    expect(says(429, '')).toBe('Too many tries in a short time. Please wait a minute and try again.');
    expect(says(500, { title: 'An unexpected error occurred.' })).toBe(SERVER_FAULT);
    expect(says(503)).toBe(SERVER_FAULT);
  });

  it('never shows an error page, short or long', () => {
    expect(apiErrorText(failed('<html><title>502 Bad Gateway</title></html>', 502), 'x')).toBe(SERVER_FAULT);
    expect(apiErrorText(failed(' <!DOCTYPE html>' + 'x'.repeat(400), 404), 'x')).toBe('This no longer exists, or you cannot see it.');
    expect(apiErrorText(failed('x'.repeat(400), 500), 'x')).toBe(SERVER_FAULT);
  });

  it('shows the API\'s own words before the reason its status gives', () => {
    expect(apiErrorText(failed('You cannot change your own role.', 403), 'x')).toBe('You cannot change your own role.');
    expect(apiErrorText(failed('The assistant could not be reached just now.', 503), 'x')).toBe('The assistant could not be reached just now.');
  });

  it('falls back only when the status says nothing: a bad request without words, a file, no status', () => {
    expect(apiErrorText(failed(''), 'Please try again.')).toBe('Please try again.');
    expect(apiErrorText(failed({ title: 'Bad Request' }), 'Please try again.')).toBe('Please try again.');
    expect(apiErrorText(failed(new Blob(['nope'])), 'The file could not be made.')).toBe('The file could not be made.');
    expect(apiErrorText(undefined, 'Please try again.')).toBe('Please try again.');
    expect(apiErrorText({ error: null }, 'Please try again.')).toBe('Please try again.');
  });

  it('tells a guest about the connection, and otherwise what the page says to do: there is no administrator or support to ask', () => {
    const says = (status: number, body: unknown = null) => guestErrorText(failed(body, status), 'Please try again, or call us.');
    expect(says(0)).toBe(NO_CONNECTION);
    expect(says(429)).toContain('wait a minute');
    expect(says(500, { title: 'An unexpected error occurred.' })).toBe('Please try again, or call us.');
    expect(says(403)).toBe('Please try again, or call us.');
    expect(says(409, 'That time was just taken.')).toBe('That time was just taken.');
  });
});

// Review CON-12 (10 Dec 2026): a download's error body is a Blob, and its message was never shown.
describe('apiErrorTextAsync', () => {
  const blob = (text: string, type = 'text/plain') => ({ error: new Blob([text], { type }) });

  it('reads a plain-text refusal from a download', async () => {
    expect(await apiErrorTextAsync(blob('No invoices in these days.'), 'fallback')).toBe('No invoices in these days.');
  });

  it('reads a JSON string and a ProblemDetails from a download', async () => {
    expect(await apiErrorTextAsync(blob('"Enter the PIN code first."', 'application/json'), 'fallback')).toBe('Enter the PIN code first.');
    expect(await apiErrorTextAsync(blob(JSON.stringify({ title: 'One or more validation errors occurred.', errors: { to: ['The end date is before the start date.'] } }),
      'application/problem+json'), 'fallback')).toBe('The end date is before the start date.');
  });

  it('allows a longer message where the caller asks for one, and falls back on an error page', async () => {
    const long = 'Missing: ' + 'x'.repeat(400);
    expect(await apiErrorTextAsync(blob(long), 'fallback')).toBe('fallback');
    expect(await apiErrorTextAsync(blob(long), 'fallback', 1500)).toBe(long);
    expect(await apiErrorTextAsync(blob('<html>' + 'y'.repeat(400) + '</html>', 'text/html'), 'fallback')).toBe('fallback');
  });

  it('names the real reason when the file has no message in it', async () => {
    const fault = new HttpErrorResponse({ error: new Blob([JSON.stringify({ title: 'An unexpected error occurred.' })], { type: 'application/problem+json' }), status: 500 });
    expect(await apiErrorTextAsync(fault, 'The file could not be made.')).toBe(SERVER_FAULT);
    expect(await apiErrorTextAsync(new HttpErrorResponse({ error: new ProgressEvent('error'), status: 0 }), 'The file could not be made.')).toBe(NO_CONNECTION);
  });

  it('treats a body that is not a Blob as apiErrorText does', async () => {
    expect(await apiErrorTextAsync({ error: 'Plain' }, 'fallback')).toBe('Plain');
    expect(await apiErrorTextAsync(null, 'fallback')).toBe('fallback');
  });
});
