import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { PermissionService } from './permission.service';

// Review UI-12 (10 Dec 2026): the permissions were read once per session, so a changed role showed only after signing out.
describe('PermissionService refresh', () => {
  let permissions: PermissionService;
  let backend: HttpTestingController;
  const me = `${environment.backendAPIURL}/me`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    localStorage.setItem('user', JSON.stringify({ token: 't', userdata: { userId: 1 } }));
    permissions = TestBed.inject(PermissionService);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    backend.verify();
    jasmine.clock().uninstall();
    ['user', 'permissions'].forEach(k => localStorage.removeItem(k));
  });

  it('reads the permissions again once the copy in use is old, and shows a right taken away', async () => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date(2026, 11, 10, 10, 0));
    const first = permissions.load();
    backend.expectOne(me).flush({ roleName: 'Manager', permissions: [{ key: 'payments.record', scope: 'all' }] });
    await first;
    expect(permissions.has('payments.record')).toBeTrue();

    await permissions.refreshIfOlderThan(60_000);   // just read: no second request
    backend.expectNone(me);

    jasmine.clock().tick(61_000);
    const again = permissions.refreshIfOlderThan(60_000);
    backend.expectOne(me).flush({ roleName: 'Manager', permissions: [] });   // an admin took the right away
    await again;
    expect(permissions.has('payments.record')).toBeFalse();
  });

  // The calendar shows every booking; a seller who sees only their own must not be offered to change someone else's.
  it('knows who is signed in and which bookings they may open', async () => {
    const own = permissions.load();
    backend.expectOne(me).flush({ userId: 7, roleName: 'Sales Executive', permissions: [{ key: 'events.view', scope: 'own' }] });
    await own;
    expect(permissions.userId).toBe(7);
    expect(permissions.canSeeEvent(7)).toBeTrue();
    expect(permissions.canSeeEvent(1)).toBeFalse();
    expect(permissions.canSeeEvent(null)).toBeFalse();   // a booking with no owner is nobody's own

    permissions.clear();
    expect(permissions.userId).toBeNull();
    expect(permissions.canSeeEvent(7)).toBeFalse();

    const all = permissions.load();
    backend.expectOne(me).flush({ userId: 2, roleName: 'Sales Manager', permissions: [{ key: 'events.view', scope: 'all' }] });
    await all;
    expect(permissions.canSeeEvent(1)).toBeTrue();
    expect(permissions.canSeeEvent(null)).toBeTrue();
  });

  it('makes one request when several ask at once', async () => {
    const a = permissions.load();
    const b = permissions.load();
    backend.expectOne(me).flush({ roleName: 'Admin', permissions: [] });
    await Promise.all([a, b]);
  });

  it('says why the permissions did not load, and sends nobody to a page before they are known (LOGIN-01)', async () => {
    const failed = permissions.load();
    backend.expectOne(me).flush(null, { status: 503, statusText: 'Service Unavailable' });
    await failed;
    expect((permissions.loadError as { status: number }).status).toBe(503);
    expect(permissions.homePath()).toBe('/auth/login');

    const loaded = permissions.load();
    backend.expectOne(me).flush({ userId: 7, roleName: 'Nothing ticked', permissions: [] });
    await loaded;
    expect(permissions.loadError).toBeNull();
    expect(permissions.homePath()).withContext('known, and nothing is allowed').toBe('/resetpassword');
  });
});
