import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { PermissionService } from '../services/permission.service';
import { SessionService } from '../services/session.service';
import { signInPageGuard } from './sign-in-page.guard';

@Component({ template: '', standalone: true })
class BlankPage {}

// LOGIN-09 (31 Dec 2026): someone signed in who opened the sign-in address saw an empty form.
describe('The sign-in address', () => {
  let router: Router;
  const permissions = { userId: 7 as number | null, homePath: () => '/dashboard' };
  const session = { isLeaving: false };

  beforeEach(() => {
    permissions.userId = 7;
    session.isLeaving = false;
    localStorage.setItem('user', JSON.stringify({ token: `x.${btoa(JSON.stringify({ exp: 4102444800 }))}.y` }));
    TestBed.configureTestingModule({
      providers: [
        { provide: PermissionService, useValue: permissions },
        { provide: SessionService, useValue: session },
        provideRouter([{ path: 'auth/login', component: BlankPage, canActivate: [signInPageGuard] }, { path: 'dashboard', component: BlankPage }, { path: 'quotes', component: BlankPage }]),
      ],
    });
    router = TestBed.inject(Router);
  });

  afterEach(() => localStorage.removeItem('user'));

  it('takes someone signed in home, or to the page it names inside the app', async () => {
    await router.navigateByUrl('/auth/login');
    expect(router.url).toBe('/dashboard');
    await router.navigateByUrl('/auth/login?returnUrl=%2Fquotes%3Ftab%3Dsent');
    expect(router.url).toBe('/quotes?tab=sent');
    await router.navigateByUrl('/auth/login?returnUrl=%2F%2Fevil.example');
    expect(router.url).toBe('/dashboard');
  });

  it('opens for anyone who is not signed in, is signing out, or whose details did not load', async () => {
    session.isLeaving = true;
    await router.navigateByUrl('/auth/login');
    expect(router.url).withContext('Sign out').toBe('/auth/login');

    await router.navigateByUrl('/dashboard');
    session.isLeaving = false;
    permissions.userId = null;
    await router.navigateByUrl('/auth/login');
    expect(router.url).withContext('details not loaded').toBe('/auth/login');

    await router.navigateByUrl('/dashboard');
    permissions.userId = 7;
    localStorage.removeItem('user');
    await router.navigateByUrl('/auth/login');
    expect(router.url).withContext('not signed in').toBe('/auth/login');
  });
});
