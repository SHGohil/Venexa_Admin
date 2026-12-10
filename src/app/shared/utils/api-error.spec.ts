import { HttpErrorResponse } from '@angular/common/http';
import { apiErrorText, apiErrorTextAsync } from './api-error';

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

  it('falls back for a fault, an empty body, an HTML page, a file download and a dropped connection', () => {
    expect(apiErrorText(failed({ title: 'An error occurred while processing your request.' }, 500), 'Please try again.')).toBe('Please try again.');
    expect(apiErrorText(failed(''), 'Please try again.')).toBe('Please try again.');
    expect(apiErrorText(failed('<html>' + 'x'.repeat(400) + '</html>', 502), 'Please try again.')).toBe('Please try again.');
    expect(apiErrorText(failed(new Blob(['nope'])), 'The file could not be made.')).toBe('The file could not be made.');
    expect(apiErrorText(failed(null, 0), 'Please try again.')).toBe('Please try again.');
    expect(apiErrorText(undefined, 'Please try again.')).toBe('Please try again.');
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

  it('treats a body that is not a Blob as apiErrorText does', async () => {
    expect(await apiErrorTextAsync({ error: 'Plain' }, 'fallback')).toBe('Plain');
    expect(await apiErrorTextAsync(null, 'fallback')).toBe('fallback');
  });
});
