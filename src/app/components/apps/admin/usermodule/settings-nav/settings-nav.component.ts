import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { SETTINGS_GROUPS } from './settings-groups';

/**
 * The strip under a settings page's header: a way back to all settings, and the other screens of the same group, so moving
 * between related settings is one click. Groups and titles come from `SETTINGS_GROUPS`; a screen the person may not open is
 * not shown.
 */
@Component({
  selector: 'app-settings-nav',
  template: `
    @if (group) {
      <nav class="ui-setnav" uiStrip [attr.aria-label]="group + ' settings'">
        <a class="ui-setnav-all" routerLink="/settings">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>
          All settings
        </a>
        <span class="ui-setnav-label">{{ group }}</span>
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
  private readonly found = SETTINGS_GROUPS.find(g => g.links.some(l => l.path === this.current));
  readonly group = this.found?.name ?? null;
  readonly links = (this.found?.links ?? []).filter(l => this.perm.has(l.permission) && (l.alsoPermission ?? []).every(p => this.perm.has(p)));
}
