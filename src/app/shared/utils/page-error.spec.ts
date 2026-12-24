import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { NO_CONNECTION, SERVER_FAULT } from './api-error';
import { faultReference, isHandled, isRefused, isServerWide, keepQuiet, pageError, pageSaidSince } from './page-error';

const failure = (status: number, error: unknown = null, headers?: Record<string, string>) => new HttpErrorResponse({ status, error, headers: new HttpHeaders(headers) });

// UI-18 (24 Dec 2026): "The booking may have been deleted, or you may not be allowed to see it" was said when the server had failed.
describe('pageError', () => {
  const GONE = 'It may have been deleted, or you may not be allowed to see it.';

  it('says "deleted or not allowed" only when that is so', () => {
    expect(pageError(failure(404), GONE)).toBe(GONE);
    expect(pageError(failure(403), GONE)).toBe(GONE);
    expect(pageError(failure(0), GONE)).toBe(NO_CONNECTION);
    expect(pageError(failure(500), GONE)).toBe(SERVER_FAULT);
    expect(pageError(failure(429), GONE)).toContain('wait a minute');
  });

  it('puts the words of the API first', () => {
    expect(pageError(failure(400, 'Choose a window of up to a year.'))).toBe('Choose a window of up to a year.');
    expect(pageError(failure(403, 'Only the owner may open it.'), GONE)).toBe('Only the owner may open it.');
    expect(pageError(failure(404, 'Event not found.'), GONE)).withContext('it may be there, but not for this person').toBe(GONE);
  });

  it('has a sentence for a list that is not allowed or not there, and never an empty one', () => {
    expect(pageError(failure(403))).toContain('not allowed to see this');
    expect(pageError(failure(404))).toContain('no longer exists');
    for (const odd of [undefined, null, {}, new Error('x'), failure(400)]) { expect(pageError(odd)).toContain('Please try again.'); }
  });

  it('leaves the reference of a server fault to the pop-up', () => {
    const id = '0123456789abcdef0123456789abcdef';
    expect(pageError(failure(500, null, { 'X-Trace-Id': id }))).toBe(SERVER_FAULT);
    expect(faultReference(failure(500, { traceId: id }))).toContain(id);
    expect(faultReference(failure(400, { traceId: id }))).toBeNull();
    expect(faultReference(failure(500, { traceId: 'not one' }))).toBeNull();
  });

  it('tells the general pop-up that the page has said it', () => {
    const said = failure(404), quiet = failure(500), other = failure(500);
    pageError(said);
    keepQuiet(quiet);
    expect([said, quiet, other].map(isHandled)).toEqual([true, true, false]);
  });

  it('remembers that the server was the trouble, not that one record was missing', () => {
    const later = Date.now() + 864e5;   // past the clocks other tests put forward
    spyOn(Date, 'now').and.returnValue(later);
    pageError(failure(404));
    keepQuiet(failure(500));
    expect(pageSaidSince(later)).toBeFalse();
    pageError(failure(503));
    expect(pageSaidSince(later)).toBeTrue();
    const here = location.href;
    history.replaceState(null, '', '#/another-page');
    expect(pageSaidSince(later)).withContext('what the page before said is gone').toBeFalse();
    history.replaceState(null, '', here);
    expect([0, 429, 500, 503].every(s => isServerWide(failure(s)))).toBeTrue();
    expect([400, 401, 403, 404, 409].some(s => isServerWide(failure(s)))).toBeFalse();
  });

  it('tells a choice the API refused from a load worth trying again (UI-19)', () => {
    expect(isRefused(failure(400, 'Choose a period of up to 366 days.'))).toBeTrue();
    for (const status of [0, 403, 404, 429, 500]) { expect(isRefused(failure(status))).withContext(String(status)).toBeFalse(); }
    expect(isRefused(null)).toBeFalse();
  });
});
