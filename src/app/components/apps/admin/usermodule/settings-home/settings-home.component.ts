import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ListAddress } from 'src/app/shared/utils/list-address';
import { SETTINGS_GROUPS, SettingsGroup, settingMatches } from '../settings-nav/settings-groups';

/**
 * All settings on one page (`/settings`): the screens in their groups, each with what it changes, and a filter over titles,
 * descriptions and everyday words, kept in the address for Back (SET-02). Only screens the person may open are listed; a group with none is left out.
 */
@Component({
  selector: 'app-settings-home',
  templateUrl: './settings-home.component.html',
  styleUrls: ['./settings-home.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class SettingsHomeComponent {
  private readonly perm = inject(PermissionService);

  /** The groups with only the screens this person may open. */
  private readonly allowed: SettingsGroup[] = SETTINGS_GROUPS
    .map(g => ({ ...g, links: g.links.filter(l => this.perm.has(l.permission) && (l.alsoPermission ?? []).every(p => this.perm.has(p))) }))
    .filter(g => g.links.length);

  readonly total = this.allowed.reduce((n, g) => n + g.links.length, 0);

  /** Counted from what this person may open: it said "2 screens you can open, in five groups" above a single group. */
  readonly subtitle = (() => {
    const words = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
    const groups = this.allowed.length;
    const screens = `${this.total} ${this.total === 1 ? 'screen' : 'screens'} you can open`;
    return groups > 1 ? `${screens}, in ${words[groups] ?? groups} groups` : screens;
  })();
  shown: SettingsGroup[] = this.allowed;
  private term = '';
  private readonly address = new ListAddress();

  constructor() { this.search = this.address.text('q'); }

  get search(): string { return this.term; }
  set search(value: string) {
    this.term = value;
    const t = value.trim();
    this.address.remember({ q: t });
    this.shown = !t ? this.allowed : this.allowed
      .map(g => ({ ...g, links: g.links.filter(l => settingMatches(l, g.name, t)) }))
      .filter(g => g.links.length);
  }

  get count(): number { return this.shown.reduce((n, g) => n + g.links.length, 0); }
}
