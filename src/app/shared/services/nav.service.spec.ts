import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { NavService } from './nav.service';
import { PermissionService } from './permission.service';

describe('NavService: the menu item a page belongs to', () => {
  let nav: NavService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: PermissionService, useValue: { has: () => true, changes$: new Subject<void>() } }] });
    nav = TestBed.inject(NavService);
  });

  for (const [url, title] of [
    ['/payments', 'Payments'], ['/payments/received', 'Money received'], ['/payments/event/12', 'Payments'], ['/payments?tab=all', 'Payments'],
    ['/settings', 'All settings'], ['/settings/users', 'Users'], ['/settings/approvals', 'Change Requests'],
  ]) {
    it(`${url} is "${title}"`, () => expect(nav.itemFor(url)?.title).toBe(title));
  }

  it('a page outside the menu has none', () => expect(nav.itemFor('/bookings/6')).toBeUndefined());
});
