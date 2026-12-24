import { HTTP_INTERCEPTORS, HttpClient, HttpErrorResponse, provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import Swal from 'sweetalert2';
import { keepQuiet, pageError } from '../utils/page-error';
import { environment } from '../../../environments/environment';
import { withRefreshLock } from '../services/auth-token';
import { SESSION_ENDED } from '../services/session.service';
import { AuthInterceptor } from './auth.interceptor';

const api = environment.backendAPIURL;
const refreshUrl = `${api}/Login/refresh`;

/**
 * The renewal waits for a cross-tab lock and a promise, so let those settle before looking for the next request. The browser answers in
 * order: once it has said which locks are held, every lock asked for before that has been given (on a busy computer 20 ms was too short).
 */
const settle = async () => {
  await new Promise(resolve => setTimeout(resolve, 20));
  await navigator.locks?.query();
  await new Promise(resolve => setTimeout(resolve, 0));
};

/** Each test of a failed load gets a minute of its own: what a page said in the one before does not count. */
let minutes = 0;

describe('AuthInterceptor session renewal', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let router: { url: string; navigated: boolean; navigate: jasmine.Spy };

  beforeEach(() => {
    router = { url: '/customers', navigated: true, navigate: jasmine.createSpy('navigate').and.resolveTo(true) };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
        { provide: HTTP_INTERCEPTORS, useClass: AuthInterceptor, multi: true },
        { provide: Router, useValue: router },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    localStorage.setItem('user', JSON.stringify({ token: 'old', userdata: { userId: 1 } }));
    spyOn(Swal, 'fire');
  });

  afterEach(() => {
    backend.verify();
    localStorage.removeItem('user');
  });

  const unauthorized = { status: 401, statusText: 'Unauthorized' };

  it('renews once for calls that fail together and retries them with the new token', async () => {
    const results: unknown[] = [];
    http.get(`${api}/a`).subscribe(r => results.push(r));
    http.get(`${api}/b`).subscribe(r => results.push(r));
    backend.expectOne(`${api}/a`).flush(null, unauthorized);
    backend.expectOne(`${api}/b`).flush(null, unauthorized);
    await settle();

    const refresh = backend.expectOne(refreshUrl);
    expect(refresh.request.withCredentials).toBeTrue();
    refresh.flush({ token: 'new' });
    await settle();

    for (const url of [`${api}/a`, `${api}/b`]) {
      const retry = backend.expectOne(url);
      expect(retry.request.headers.get('Authorization')).toBe('Bearer new');
      retry.flush('ok');
    }
    expect(results).toEqual(['ok', 'ok']);
    expect(JSON.parse(localStorage.getItem('user')!).token).toBe('new');
  });

  /** Two calls that fail together because the session is over; answers what their callers were told. */
  const endWithTwoCalls = async () => {
    const told: string[] = [];
    for (const path of ['a', 'b']) {
      http.post(`${api}/${path}`, {}).subscribe({ next: () => told.push('answer'), error: (e: HttpErrorResponse) => told.push(`${e.status} ${e.error}`), complete: () => told.push('ended') });
      backend.expectOne(`${api}/${path}`).flush(null, unauthorized);
    }
    await settle();
    // What the API answers when the refresh cookie has expired or another tab signed out.
    backend.expectOne(refreshUrl).flush('A refresh token is required.', { status: 400, statusText: 'Bad Request' });
    await settle();
    return told;
  };

  it('ends the session once, when renewal fails with something other than 401, and the pages left behind are told nothing (UI-16)', async () => {
    expect(await endWithTwoCalls()).toEqual(['ended', 'ended']);
    expect(localStorage.getItem('user')).toBeNull();
    expect(router.navigate).toHaveBeenCalledOnceWith(['/auth/login'], { queryParams: { returnUrl: '/customers' }, state: { sessionEnded: SESSION_ENDED } });
    expect(Swal.fire).not.toHaveBeenCalled();
  });

  it('tells a page the person chose to stay on why its call was refused', async () => {
    router.navigate.and.resolveTo(false);   // the unsaved-changes guard: Stay
    expect(await endWithTwoCalls()).toEqual([`401 ${SESSION_ENDED}`, `401 ${SESSION_ENDED}`]);
    expect(Swal.fire).not.toHaveBeenCalled();
  });

  it('ends the session when the call is refused again with the renewed login', async () => {
    let told = '';
    http.get(`${api}/a`).subscribe({ error: () => (told = 'error'), complete: () => (told = 'ended') });
    backend.expectOne(`${api}/a`).flush(null, unauthorized);
    await settle();
    backend.expectOne(refreshUrl).flush({ token: 'new' });
    await settle();
    backend.expectOne(`${api}/a`).flush(null, unauthorized);
    await settle();
    expect(told).toBe('ended');
    expect(router.navigate).toHaveBeenCalledTimes(1);
  });

  it('answers a call made on the sign-in page itself, which stays where it is', async () => {
    router.url = '/auth/login?returnUrl=%2Fquotes';
    expect(await endWithTwoCalls()).toEqual([`401 ${SESSION_ENDED}`, `401 ${SESSION_ENDED}`]);
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('uses the token another tab has already renewed instead of renewing again', async () => {
    let result: unknown;
    http.get(`${api}/a`).subscribe(r => (result = r));
    // Another tab renewed while this call was on its way (both share localStorage and the cookie).
    localStorage.setItem('user', JSON.stringify({ token: 'from-other-tab', userdata: { userId: 1 } }));
    backend.expectOne(`${api}/a`).flush(null, unauthorized);
    await settle();

    backend.expectNone(refreshUrl);
    const retry = backend.expectOne(`${api}/a`);
    expect(retry.request.headers.get('Authorization')).toBe('Bearer from-other-tab');
    retry.flush('ok');
    expect(result).toBe('ok');
  });

  it('says in the error box why a call failed, in the API\'s words or by the real reason (UI-15)', () => {
    const says = (status: number, body: object | string | null) => {
      (Swal.fire as unknown as jasmine.Spy).calls.reset();
      http.post(`${api}/a`, {}).subscribe({ error: () => {} });
      backend.expectOne(`${api}/a`).flush(body, { status, statusText: 'x' });
      const shown = (Swal.fire as unknown as jasmine.Spy).calls.mostRecent().args[0];
      return `${shown.titleText}: ${shown.text}`;
    };
    expect(says(400, 'Select Venues')).toBe('Something went wrong: Select Venues');
    expect(says(400, { title: 'One or more validation errors occurred.', errors: { Name: ['The name is too long.'] } })).toBe('Something went wrong: The name is too long.');
    expect(says(403, null)).toBe('Not allowed: You are not allowed to do this. Ask an administrator if you need it.');
    backend.match(`${api}/me`);   // a 403 also reads the person's permissions again (UI-12 of the review)
    expect(says(404, { title: 'Not Found' })).toBe('Not found: This no longer exists, or you cannot see it.');
    expect(says(500, { title: 'An unexpected error occurred.' })).toContain('Server error: Something went wrong on the server.');
    expect(says(400, null)).toBe('Something went wrong: Please try again. If it keeps happening, contact support.');
  });

  // UI-18 (24 Dec 2026): a failed load was said in the pop-up and on the page; one server fault raised a pop-up for the page's filters too.
  describe('a failed load', () => {
    const shown = () => (Swal.fire as unknown as jasmine.Spy).calls.allArgs().map(a => a[0].titleText);
    const fails = (path: string, status: number, said?: (e: HttpErrorResponse) => void) => {
      http.get(`${api}/${path}`).subscribe({ error: e => said?.(e) });
      return () => backend.expectOne(`${api}/${path}`).flush(null, { status, statusText: 'x' });
    };
    beforeEach(() => { jasmine.clock().install(); jasmine.clock().mockDate(new Date(Date.now() + 60_000 * ++minutes)); });
    afterEach(() => jasmine.clock().uninstall());

    it('raises the pop-up only when no page has said it', () => {
      fails('list', 500, e => pageError(e))();
      fails('refresh', 404, e => keepQuiet(e))();
      jasmine.clock().tick(6000);
      expect(shown()).toEqual([]);

      fails('filters', 500)();
      expect(shown()).toEqual([]);   // the page is given a moment
      jasmine.clock().tick(300);
      expect(shown()).toEqual(['Server error']);
    });

    it('is said once when the page and its filters fail together, whichever answers first', () => {
      const list = fails('list', 500, e => pageError(e));
      const filters = fails('filters', 500);
      filters();
      jasmine.clock().tick(1000);
      expect(shown()).toEqual([]);   // the list has not answered yet
      list();
      jasmine.clock().tick(6000);
      expect(shown()).toEqual([]);
    });

    it('still says what the page does not: another reason, or a failure later on', () => {
      fails('list', 500, e => pageError(e))();
      fails('one', 404)();
      jasmine.clock().tick(300);
      expect(shown()).toEqual(['Not found']);
      jasmine.clock().tick(3000);
      fails('details', 500)();
      jasmine.clock().tick(300);
      expect(shown()).toEqual(['Not found', 'Server error']);
    });

    it('does not wait for ever for a load that never answers', () => {
      const slow = fails('slow', 500);
      fails('filters', 500)();
      jasmine.clock().tick(5500);
      expect(shown()).toEqual(['Server error']);
      slow();
      jasmine.clock().tick(6000);
    });
  });

  it('still reports a failure of the retried call itself', async () => {
    http.post(`${api}/a`, {}).subscribe({ error: () => {} });
    backend.expectOne(`${api}/a`).flush(null, unauthorized);
    await settle();
    backend.expectOne(refreshUrl).flush({ token: 'new' });
    await settle();
    backend.expectOne(`${api}/a`).flush('Venue already booked.', { status: 409, statusText: 'Conflict' });

    expect(Swal.fire).toHaveBeenCalledOnceWith(jasmine.objectContaining({ titleText: 'Could not do that', text: 'Venue already booked.' }));   // it was headed "Conflict" (UI-40)
    expect(router.navigate).not.toHaveBeenCalled();
  });
});

describe('withRefreshLock', () => {
  it('runs the renewal under the shared lock where the browser has one', async () => {
    const held: string[] = [];
    const result = await withRefreshLock(async () => {
      const state = await navigator.locks.query();
      held.push(...(state.held ?? []).map(l => l.name!));
      return 'done';
    });
    expect(result).toBe('done');
    expect(held).toContain('venexa-refresh');
  });

  it('lets one renewal finish before the next starts', async () => {
    const order: string[] = [];
    let release!: () => void;
    const first = withRefreshLock(() => new Promise<void>(resolve => { order.push('first start'); release = () => { order.push('first end'); resolve(); }; }));
    const second = withRefreshLock(async () => { order.push('second start'); });
    await settle();
    expect(order).toEqual(['first start']);
    release();
    await Promise.all([first, second]);
    expect(order).toEqual(['first start', 'first end', 'second start']);
  });

  it('simply runs the renewal where the browser has no Web Locks', async () => {
    spyOnProperty(navigator, 'locks', 'get').and.returnValue(undefined as any);
    expect(await withRefreshLock(async () => 'ran')).toBe('ran');
  });
});
