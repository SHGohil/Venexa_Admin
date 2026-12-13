import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { PermissionService } from './permission.service';
import { SessionService, safeReturnUrl } from './session.service';

// F7: one sign-out for the menu and for an ended session; it removes the session and keeps the browser's preferences.
describe('SessionService.signOut', () => {
  let session: SessionService;
  let backend: HttpTestingController;
  let router: jasmine.SpyObj<Router>;
  let permissions: PermissionService;

  const preferences: Record<string, string> = { theme: 'dark', 'vx.pageSize': '50', 'vx.calendar': '{"view":"week"}', 'vx-dash-period': 'month' };

  beforeEach(() => {
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    router.navigate.and.resolveTo(true);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: Router, useValue: router }],
    });
    localStorage.setItem('user', JSON.stringify({ token: 't', userdata: { userId: 1 } }));
    localStorage.setItem('permissions', JSON.stringify({ roleName: 'Admin', permissions: [{ key: 'users.manage', scope: 'all' }] }));
    Object.entries(preferences).forEach(([k, v]) => localStorage.setItem(k, v));
    session = TestBed.inject(SessionService);
    backend = TestBed.inject(HttpTestingController);
    permissions = TestBed.inject(PermissionService);
  });

  afterEach(() => {
    backend.verify();
    ['user', 'permissions', ...Object.keys(preferences)].forEach(k => localStorage.removeItem(k));
  });

  it('removes the saved login and the cached permissions, in storage and in memory', async () => {
    expect(permissions.has('users.manage')).toBeTrue();   // restored from the cache at start

    await session.signOut();

    expect(localStorage.getItem('user')).toBeNull();
    expect(localStorage.getItem('permissions')).toBeNull();
    expect(permissions.has('users.manage')).toBeFalse();
    expect(router.navigate).toHaveBeenCalledOnceWith(['/auth/login']);
  });

  it('keeps the preferences (localStorage.clear() used to wipe them)', async () => {
    await session.signOut({ retireOnServer: true });
    backend.expectOne(`${environment.backendAPIURL}/Login/logout`).flush(null);

    Object.entries(preferences).forEach(([k, v]) => expect(localStorage.getItem(k)).withContext(k).toBe(v));
  });

  it('retires the refresh token on the server only when asked, sending the cookie', async () => {
    await session.signOut();
    backend.expectNone(`${environment.backendAPIURL}/Login/logout`);

    await session.signOut({ retireOnServer: true });
    const logout = backend.expectOne(`${environment.backendAPIURL}/Login/logout`);
    expect(logout.request.method).toBe('POST');
    expect(logout.request.withCredentials).toBeTrue();
    logout.flush(null);
  });

  // Review N-UI-8 (13 Dec 2026): Sign out on a screen with unsaved changes, then "Stay", left a signed-out screen whose calls all failed.
  it('keeps the session when the person chooses to stay on a screen with unsaved changes', async () => {
    router.navigate.and.resolveTo(false);   // the unsaved-changes guard: Stay

    expect(await session.signOut({ retireOnServer: true })).toBeFalse();

    backend.expectNone(`${environment.backendAPIURL}/Login/logout`);
    expect(localStorage.getItem('user')).not.toBeNull();
    expect(permissions.has('users.manage')).toBeTrue();
  });

  it('signs out locally even when the server call fails', async () => {
    await session.signOut({ retireOnServer: true });
    backend.expectOne(`${environment.backendAPIURL}/Login/logout`).flush(null, { status: 0, statusText: 'Unknown Error' });
    expect(localStorage.getItem('user')).toBeNull();
  });

  it('passes an address inside the app on to the sign-in page, and drops any other', async () => {
    await session.signOut({ returnUrl: '/payments/event/12?tab=plan' });
    expect(router.navigate).toHaveBeenCalledWith(['/auth/login'], { queryParams: { returnUrl: '/payments/event/12?tab=plan' } });

    router.navigate.calls.reset();
    await session.signOut({ returnUrl: '//evil.example/x' });
    expect(router.navigate).toHaveBeenCalledOnceWith(['/auth/login']);
  });

  it('keeps the address the sign-in page already carries when the session ends again there', async () => {
    await session.signOut({ returnUrl: '/auth/login?returnUrl=%2Fquotes%2F3' });
    expect(router.navigate).toHaveBeenCalledOnceWith(['/auth/login'], { queryParams: { returnUrl: '/quotes/3' } });

    router.navigate.calls.reset();
    await session.signOut({ returnUrl: '/auth/login?returnUrl=https%3A%2F%2Fevil.example' });
    expect(router.navigate).toHaveBeenCalledOnceWith(['/auth/login']);
  });
});

describe('safeReturnUrl', () => {
  it('accepts an address inside the app', () => {
    expect(safeReturnUrl('/dashboard')).toBe('/dashboard');
    expect(safeReturnUrl('/payments/event/5?x=1#y')).toBe('/payments/event/5?x=1#y');
  });

  it('refuses anything that could leave the app, loop or is empty', () => {
    for (const bad of [null, undefined, 42, '', '/', 'dashboard', '//evil.example', '/\\evil.example', '\\\\evil.example',
      'https://evil.example', 'javascript:alert(1)', ' //evil.example', '/dash\nboard', '/auth/login', '/auth/login?returnUrl=/x']) {
      expect(safeReturnUrl(bad)).withContext(String(bad)).toBeNull();
    }
  });
});
