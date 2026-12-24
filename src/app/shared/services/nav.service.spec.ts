import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { Menu, NavService } from './nav.service';
import { PermissionService } from './permission.service';
import { SETTINGS_GROUPS } from 'src/app/components/apps/admin/usermodule/settings-nav/settings-groups';

describe('NavService: the menu item a page belongs to', () => {
  let nav: NavService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: PermissionService, useValue: { has: () => true, changes$: new Subject<void>() } }] });
    nav = TestBed.inject(NavService);
  });

  for (const [url, title] of [
    ['/payments', 'Payments'], ['/payments/received', 'Money received'], ['/payments/event/12', 'Payments'], ['/payments?tab=all', 'Payments'],
    ['/settings', 'All settings'], ['/settings/users', 'Users'], ['/settings/approvals', 'Change requests'],
  ]) {
    it(`${url} is "${title}"`, () => expect(nav.itemFor(url)?.title).toBe(title));
  }

  // UI-40 (24 Dec 2026). The headings and the browser tabs are compared in e2e-pw/focus-and-words.spec.ts.
  it('a settings page has one name, in the menu and on All settings', () => {
    const menu = new Map((nav.items.value as Menu[]).filter(i => i.path).map(i => [i.path!, i.title]));
    const others = SETTINGS_GROUPS.flatMap(g => g.links).filter(l => menu.get(l.path) !== l.title).map(l => `${l.title} / ${menu.get(l.path)}`);
    expect(others).toEqual([]);
  });

  it('a page outside the menu has none', () => expect(nav.itemFor('/bookings/6')).toBeUndefined());
});
