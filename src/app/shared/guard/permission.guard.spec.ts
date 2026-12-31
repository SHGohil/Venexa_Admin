import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { PermissionService } from '../services/permission.service';
import { ToastService } from '../services/toast.service';
import { PermissionGuard } from './permission.guard';

@Component({ template: '', standalone: true })
class BlankPage {}

/** UI-38 (24 Dec 2026): someone who opened a page their role does not allow landed on their home page without a word. */
describe('A page the role does not allow', () => {
  let toast: jasmine.SpyObj<ToastService>;
  let router: Router;
  let permissions: PermissionService;
  let userId: number | null;

  const may = (...keys: string[]) => spyOn(permissions, 'has').and.callFake(key => keys.includes(key));

  beforeEach(() => {
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['warning']);
    const canActivate = [PermissionGuard];
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: ToastService, useValue: toast }, provideRouter([
        { path: 'dashboard', component: BlankPage },
        { path: 'auth/login', component: BlankPage },
        { path: 'invoices', title: 'Invoices · TithiBook', component: BlankPage, canActivate, data: { permission: 'finance.view' } },
        { path: 'either', title: 'Either · TithiBook', component: BlankPage, canActivate, data: { permission: ['finance.view', 'events.view'] } },
        { path: 'both', title: 'Both · TithiBook', component: BlankPage, canActivate, data: { permission: 'finance.view', alsoPermission: ['events.view'] } },
        { path: 'untitled', component: BlankPage, canActivate, data: { permission: 'finance.view' } },
        { path: 'free', title: 'Free · TithiBook', component: BlankPage, canActivate },
      ])],
    });
    router = TestBed.inject(Router);
    permissions = TestBed.inject(PermissionService);
    userId = 7;
    spyOnProperty(permissions, 'userId').and.callFake(() => userId);
    spyOn(permissions, 'homePath').and.returnValue('/dashboard');
  });

  it('takes the person home and names the page they may not open', async () => {
    may('dashboard.view');
    await router.navigateByUrl('/invoices');
    expect(router.url).toBe('/dashboard');
    expect(toast.warning).toHaveBeenCalledOnceWith('You do not have access to “Invoices”', jasmine.any(String), jasmine.any(Number));
  });

  it('says so for a page without a name too', async () => {
    may();
    await router.navigateByUrl('/untitled');
    expect(toast.warning.calls.mostRecent().args[0]).toBe('You do not have access to that page');
  });

  it('opens a page the role allows, and says nothing', async () => {
    may('events.view');
    for (const page of ['/either', '/free']) {
      await router.navigateByUrl(page);
      expect(router.url).toBe(page);
    }
    expect(toast.warning).not.toHaveBeenCalled();
  });

  it('asks for every further permission a page needs', async () => {
    may('finance.view');
    await router.navigateByUrl('/both');
    expect(router.url).toBe('/dashboard');
    expect(toast.warning).toHaveBeenCalledTimes(1);
  });

  it('goes to the sign-in page while the role is not known (the server is out of reach), which says so and comes back', async () => {
    may();
    userId = null;
    await router.navigateByUrl('/invoices?page=2');
    expect(router.url).toBe('/auth/login?returnUrl=%2Finvoices%3Fpage%3D2');
    expect(toast.warning).not.toHaveBeenCalled();
  });
});
