import { HttpErrorResponse } from '@angular/common/http';
import { apiErrorText } from './api-error';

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
