import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { PermissionService } from 'src/app/shared/services/permission.service';

interface SettingsLink { path: string; title: string; permission: string; }

/**
 * The settings screens in groups of related ones. The menu keeps its order (the setup checklist's, T34); this strip under a
 * settings page's header shows the other screens of the same group, so moving between related settings is one click.
 * Titles and permissions are the menu's own (`NavService`); a screen the person may not open is not shown.
 */
const GROUPS: { name: string; links: SettingsLink[] }[] = [
  { name: 'Your venue', links: [
    { path: '/settings/setup', title: 'Getting Set Up', permission: 'settings.manage' },
    { path: '/settings/business', title: 'Business Profile', permission: 'settings.manage' },
    { path: '/settings/master-data', title: 'Master Data', permission: 'lookups.manage' },
    { path: '/settings/rooms', title: 'Rooms', permission: 'lookups.manage' },
    { path: '/settings/specials', title: 'Special Dates', permission: 'specialdates.view' },
    { path: '/settings/checklist', title: 'Standard Checklist', permission: 'operations.view' },
  ] },
  { name: 'Prices and policies', links: [
    { path: '/settings/rate-card', title: 'Rate Card', permission: 'quotes.view' },
    { path: '/settings/pricing', title: 'Packages & Seasons', permission: 'quotes.view' },
    { path: '/settings/cancellation', title: 'Cancellation Policy', permission: 'settings.manage' },
  ] },
  { name: 'Customers and messages', links: [
    { path: '/settings/portal', title: 'Customer Portal', permission: 'settings.manage' },
    { path: '/settings/public-enquiry', title: 'Website Enquiries', permission: 'settings.manage' },
    { path: '/settings/documents', title: 'Documents & Email', permission: 'settings.manage' },
    { path: '/settings/automations', title: 'Automations', permission: 'settings.manage' },
    { path: '/settings/assistant', title: 'Assistant Settings', permission: 'settings.manage' },
  ] },
  { name: 'Data and records', links: [
    { path: '/settings/accounting', title: 'Accounting & Calendar', permission: 'settings.manage' },
    { path: '/settings/import', title: 'Import from Excel', permission: 'settings.manage' },
    { path: '/settings/privacy', title: 'Privacy', permission: 'settings.manage' },
  ] },
  { name: 'Team and access', links: [
    { path: '/settings/users', title: 'Users', permission: 'users.view' },
    { path: '/settings/roles', title: 'Roles', permission: 'roles.manage' },
    { path: '/settings/audit', title: 'Access Log', permission: 'audit.view' },
  ] },
];

@Component({
  selector: 'app-settings-nav',
  template: `
    @if (group && links.length > 1) {
      <nav class="ui-setnav" [attr.aria-label]="group + ' settings'">
        <span class="ui-setnav-label" aria-hidden="true">{{ group }}</span>
        @for (l of links; track l.path) {
          <a [routerLink]="l.path" [attr.aria-current]="l.path === current ? 'page' : null">{{ l.title }}</a>
        }
      </nav>
    }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class SettingsNavComponent {
  private readonly perm = inject(PermissionService);
  readonly current = inject(Router).url.split('?')[0];
  private readonly found = GROUPS.find(g => g.links.some(l => l.path === this.current));
  readonly group = this.found?.name ?? null;
  readonly links = (this.found?.links ?? []).filter(l => this.perm.has(l.permission));
}
