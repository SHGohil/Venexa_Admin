import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AdminGuard } from './admin.guard';

@Component({ template: '', standalone: true })
class BlankPage {}

/**
 * Review N-UI-6 (13 Dec 2026): a signed-in person who opened the site's own address, or one that is not a page, was sent to the
 * sign-in page. They go home now; anyone else still goes to sign in.
 */
describe('Where the site address leads', () => {
  const token = (exp: number) => `x.${btoa(JSON.stringify({ exp }))}.y`;

  const routes = [
    { path: '', redirectTo: () => AdminGuard.isSignedIn() ? '/dashboard' : '/auth/login', pathMatch: 'full' as const },
    { path: 'auth/login', component: BlankPage },
    { path: 'dashboard', component: BlankPage },
    { path: '**', redirectTo: () => AdminGuard.isSignedIn() ? '/dashboard' : '/auth/login' },
  ];

  beforeEach(() => {
    localStorage.removeItem('user');
    TestBed.configureTestingModule({ providers: [provideRouter(routes)] });
  });

  afterEach(() => localStorage.removeItem('user'));

  it('takes someone signed in home, from the root and from an address that is not a page', async () => {
    localStorage.setItem('user', JSON.stringify({ token: token(4102444800) }));
    const router = TestBed.inject(Router);

    expect(AdminGuard.isSignedIn()).toBeTrue();
    await router.navigateByUrl('/no-such-page');
    expect(router.url).toBe('/dashboard');
    await router.navigateByUrl('/auth/login');
    await router.navigateByUrl('/');   // the root itself (the router ignores '/' while it is already at '/')
    expect(router.url).toBe('/dashboard');
  });

  it('takes anyone else to the sign-in page', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/no-such-page');
    expect(router.url).toBe('/auth/login');

    localStorage.setItem('user', JSON.stringify({ token: 'not-a-token' }));
    expect(AdminGuard.isSignedIn()).toBeFalse();
  });
});
