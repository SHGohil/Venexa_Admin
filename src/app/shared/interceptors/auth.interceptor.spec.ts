import { HTTP_INTERCEPTORS, HttpClient, HttpErrorResponse, provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import Swal from 'sweetalert2';
import { environment } from '../../../environments/environment';
import { withRefreshLock } from '../services/auth-token';
import { AuthInterceptor } from './auth.interceptor';

const api = environment.backendAPIURL;
const refreshUrl = `${api}/Login/refresh`;

/** The renewal waits for a cross-tab lock and a promise, so let those settle before looking for the next request. */
const settle = () => new Promise(resolve => setTimeout(resolve, 20));

describe('AuthInterceptor session renewal', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let router: jasmine.SpyObj<Router>;

  beforeEach(() => {
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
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

  it('ends the session once, without an error dialog, when renewal fails with something other than 401', async () => {
    const errors: HttpErrorResponse[] = [];
    http.get(`${api}/a`).subscribe({ error: e => errors.push(e) });
    http.get(`${api}/b`).subscribe({ error: e => errors.push(e) });
    backend.expectOne(`${api}/a`).flush(null, unauthorized);
    backend.expectOne(`${api}/b`).flush(null, unauthorized);
    await settle();

    // What the API answers when the refresh cookie has expired or another tab signed out.
    backend.expectOne(refreshUrl).flush('A refresh token is required.', { status: 400, statusText: 'Bad Request' });
    await settle();

    expect(localStorage.getItem('user')).toBeNull();
    expect(router.navigate).toHaveBeenCalledOnceWith(['/auth/login']);
    expect(Swal.fire).not.toHaveBeenCalled();
    expect(errors.map(e => e.status)).toEqual([401, 401]);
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

  it('still reports a failure of the retried call itself', async () => {
    http.get(`${api}/a`).subscribe({ error: () => {} });
    backend.expectOne(`${api}/a`).flush(null, unauthorized);
    await settle();
    backend.expectOne(refreshUrl).flush({ token: 'new' });
    await settle();
    backend.expectOne(`${api}/a`).flush('Venue already booked.', { status: 409, statusText: 'Conflict' });

    expect(Swal.fire).toHaveBeenCalledTimes(1);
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
