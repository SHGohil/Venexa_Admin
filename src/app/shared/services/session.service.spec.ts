import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import Swal from 'sweetalert2';
import { environment } from '../../../environments/environment';
import { ModalService } from './modal.service';
import { PermissionService } from './permission.service';
import { SESSION_ENDED, SessionService, isSignInPage, safeReturnUrl } from './session.service';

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

  it('ends the session although the sign-in page could not be downloaded (UI-17)', async () => {
    router.navigate.and.rejectWith(new TypeError('Failed to fetch dynamically imported module'));

    expect(await session.signOut({ retireOnServer: true })).toBeTrue();

    backend.expectOne(`${environment.backendAPIURL}/Login/logout`).flush(null);
    expect(localStorage.getItem('user')).toBeNull();
    expect(permissions.has('users.manage')).toBeFalse();
  });

  // LOGIN-01, LOGIN-09: the sign-in page opens while the saved login is still there, and must know that this is the way out.
  it('is leaving until the sign-in page is open or the person stays', async () => {
    const during: boolean[] = [];
    router.navigate.and.callFake(() => { during.push(session.isLeaving); return Promise.resolve(false); });
    await session.signOut({ retireOnServer: true });
    expect(session.isLeaving).toBeFalse();
    await session.ended();
    expect(session.isLeaving).toBeFalse();
    expect(during).toEqual([true, true]);
  });

  it('ends the session on the sign-in page itself, without going anywhere (LOGIN-01)', async () => {
    (router as unknown as { url: string }).url = '/auth/login?returnUrl=%2Fquotes';
    expect(await session.signOut({ retireOnServer: true })).toBeTrue();
    backend.expectOne(`${environment.backendAPIURL}/Login/logout`).flush(null);
    expect(router.navigate).not.toHaveBeenCalled();
    expect(localStorage.getItem('user')).toBeNull();
  });

  it('signs out locally even when the server call fails', async () => {
    await session.signOut({ retireOnServer: true });
    backend.expectOne(`${environment.backendAPIURL}/Login/logout`).flush(null, { status: 0, statusText: 'Unknown Error' });
    expect(localStorage.getItem('user')).toBeNull();
  });
});

// UI-16: the login ended with a form open, and the form stayed over the sign-in page with a message that blamed what was typed.
describe('SessionService.ended', () => {
  let session: SessionService;
  let router: { url: string; navigated: boolean; navigate: jasmine.Spy };
  let modal: jasmine.SpyObj<ModalService>;
  let closePopup: jasmine.Spy;
  const signedIn = (token = 'old') => localStorage.setItem('user', JSON.stringify({ token, userdata: { userId: 1 } }));

  beforeEach(() => {
    router = { url: '/payments/event/12?tab=plan', navigated: true, navigate: jasmine.createSpy('navigate').and.resolveTo(true) };
    modal = jasmine.createSpyObj<ModalService>('ModalService', ['dismissAll', 'hasUnsavedChanges']);
    modal.hasUnsavedChanges.and.returnValue(false);
    closePopup = spyOn(Swal, 'close');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: Router, useValue: router }, { provide: ModalService, useValue: modal }],
    });
    signedIn();
    session = TestBed.inject(SessionService);
  });

  afterEach(() => localStorage.removeItem('user'));

  it('goes to the sign-in page with the reason and the way back, and closes what was open above the page', async () => {
    expect(await session.ended()).toBeTrue();

    expect(router.navigate).toHaveBeenCalledOnceWith(['/auth/login'], { queryParams: { returnUrl: '/payments/event/12?tab=plan' }, state: { sessionEnded: SESSION_ENDED } });
    expect(modal.dismissAll).toHaveBeenCalledTimes(1);
    expect(closePopup).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('user')).toBeNull();
  });

  it('says that what was typed in an open window was not saved', async () => {
    modal.hasUnsavedChanges.and.returnValue(true);
    await session.ended();
    expect(router.navigate.calls.mostRecent().args[1].state.sessionEnded).toBe(`${SESSION_ENDED} What you typed in the open window was not saved.`);
  });

  it('goes once for calls that fail together, and not again for a late one', async () => {
    expect(await Promise.all([session.ended(), session.ended({ background: true })])).toEqual([true, true]);
    router.url = '/auth/login?returnUrl=%2Fquotes';
    expect(await session.ended()).toBeTrue();
    expect(router.navigate).toHaveBeenCalledTimes(1);
  });

  it('keeps the page and the saved login while it asks and when the person stays', async () => {
    router.navigate.and.callFake(() => {
      expect(localStorage.getItem('user')).withContext('while the page asks').not.toBeNull();   // cleared, the page thought nothing could be edited and dropped the text
      return Promise.resolve(false);
    });
    expect(await session.ended()).toBeFalse();
    expect(localStorage.getItem('user')).not.toBeNull();
    expect(modal.dismissAll).not.toHaveBeenCalled();
  });

  it('does not repeat the question for a poll on that page, but does for a save, on another page, and for a later login', async () => {
    router.navigate.and.resolveTo(false);
    await session.ended();
    expect(await session.ended({ background: true })).toBeFalse();
    expect(router.navigate).toHaveBeenCalledTimes(1);

    await session.ended();
    expect(router.navigate).withContext('a save').toHaveBeenCalledTimes(2);
    router.url = '/quotes';
    await session.ended({ background: true });
    expect(router.navigate).withContext('another page').toHaveBeenCalledTimes(3);
    signedIn('signed in again in another tab');
    await session.ended({ background: true });
    expect(router.navigate).withContext('that login ended too').toHaveBeenCalledTimes(4);
  });

  it('comes back to the address the app was opened with, when the session had already ended', async () => {
    router.url = '/';
    router.navigated = false;
    spyOn(TestBed.inject(Location), 'path').and.returnValue('/invoices/4');
    await session.ended();
    expect(router.navigate.calls.mostRecent().args[1].queryParams).toEqual({ returnUrl: '/invoices/4' });
  });

  it('forgets a login that no longer works when the app was opened on the sign-in page, which then stays (LOGIN-09)', async () => {
    router.url = '/';
    router.navigated = false;
    spyOn(TestBed.inject(Location), 'path').and.returnValue('/auth/login');
    expect(await session.ended()).toBeTrue();
    expect(router.navigate).not.toHaveBeenCalled();
    expect(localStorage.getItem('user')).toBeNull();
  });

  it('drops a way back that is not inside the app', async () => {
    router.url = '//evil.example/x';
    await session.ended();
    expect(router.navigate.calls.mostRecent().args[1].queryParams).toEqual({});
  });
});

describe('isSignInPage', () => {
  it('knows the sign-in page from any other', () => {
    for (const yes of ['/auth/login', '/auth/login?returnUrl=%2Fquotes', '/auth']) { expect(isSignInPage(yes)).withContext(yes).toBeTrue(); }
    for (const no of ['/', '/authors', '/customers?from=/auth/login', '', null, undefined]) { expect(isSignInPage(no)).withContext(String(no)).toBeFalse(); }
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
