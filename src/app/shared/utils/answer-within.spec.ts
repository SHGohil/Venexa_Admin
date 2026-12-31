import { HttpErrorResponse } from '@angular/common/http';
import { Subject } from 'rxjs';
import { apiErrorText } from './api-error';
import { ANSWER_SECONDS, NO_ANSWER, answerWithin } from './answer-within';

// LOGIN-02 (31 Dec 2026): a server that took the request and never answered left the button on "Signing in…" for good.
describe('answerWithin', () => {
  beforeEach(() => jasmine.clock().install().mockDate());
  afterEach(() => jasmine.clock().uninstall());

  const ask = (text?: string) => {
    const server = new Subject<string>();
    const got: (string | HttpErrorResponse)[] = [];
    server.pipe(answerWithin(text)).subscribe({ next: v => got.push(v), error: (e: HttpErrorResponse) => got.push(e) });
    return { server, got };
  };

  it('gives up when no answer came, says so, and drops an answer that is late', () => {
    const { server, got } = ask();
    jasmine.clock().tick(ANSWER_SECONDS * 1000 - 1);
    expect(got).toEqual([]);
    jasmine.clock().tick(1);
    expect(got.length).toBe(1);
    expect((got[0] as HttpErrorResponse).status).toBe(0);
    expect(apiErrorText(got[0], 'Please check the details.')).toBe(NO_ANSWER);
    server.next('late');
    expect(got.length).toBe(1);
  });

  it('passes an answer on, and says what the caller knows better', () => {
    const { server, got } = ask();
    server.next('in time');
    jasmine.clock().tick(ANSWER_SECONDS * 2000);
    expect(got).toEqual(['in time']);

    const own = ask('Try the new one first.');
    jasmine.clock().tick(ANSWER_SECONDS * 1000);
    expect(apiErrorText(own.got[0], '')).toBe('Try the new one first.');
  });
});
