import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ModuleState, SetupChecklist, SetupService, SetupStep } from 'src/app/shared/services/setup.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { apiErrorText } from 'src/app/shared/utils/api-error';
import { pageError } from 'src/app/shared/utils/page-error';

/**
 * Getting set up (backlog T34): the steps a new venue goes through, each done or not according to its own data and each with the
 * screen that does it, then the parts of Venexa it can switch off when it does not use them.
 */
@Component({
  selector: 'app-setup-checklist',
  templateUrl: './setup-checklist.component.html',
  styleUrls: ['./setup-checklist.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class SetupChecklistComponent implements OnInit {
  private api = inject(SetupService);
  private cdr = inject(ChangeDetectorRef);
  private permissions = inject(PermissionService);

  checklist: SetupChecklist | null = null;
  modules: ModuleState[] = [];
  savingModules = false;
  error: string | null = null;
  /** Why the module switches were not saved, shown beside their Save button. */
  moduleError: string | null = null;

  ngOnInit(): void {
    this.load();
    this.api.modules().subscribe({ next: m => { this.modules = m; this.cdr.markForCheck(); }, error: () => {} });
  }

  /**
   * Steps done since this checklist was last on screen, ticked with a "Done" mark on the way back from the screen that did them
   * (review, UI improvement 14). What was done is kept in the tab only.
   */
  justDone = new Set<string>();
  private static readonly SeenKey = 'vx.setup.done';

  private noteDone(c: SetupChecklist): void {
    const now = c.steps.filter(s => s.done).map(s => s.key);
    let before: string[] | null = null;
    try { before = JSON.parse(sessionStorage.getItem(SetupChecklistComponent.SeenKey) ?? 'null'); } catch { before = null; }
    this.justDone = new Set(Array.isArray(before) ? now.filter(k => !before!.includes(k)) : []);
    try { sessionStorage.setItem(SetupChecklistComponent.SeenKey, JSON.stringify(now)); } catch { /* storage blocked: no marks */ }
  }

  /** A step's link, split for routerLink: the API sends "/settings/master-data?tab=venues" to open the exact tab. */
  pathOf(link: string): string { return link.split('?')[0]; }
  queryOf(link: string): Record<string, string> | null {
    const q = link.split('?')[1];
    if (!q) { return null; }
    const out: Record<string, string> = {};
    new URLSearchParams(q).forEach((v, k) => { out[k] = v; });
    return out;
  }

  load(): void {
    this.error = null;
    this.api.checklist().subscribe({
      next: c => { this.noteDone(c); this.checklist = c; this.cdr.markForCheck(); },
      error: e => { this.error = pageError(e); this.cdr.markForCheck(); },
    });
  }

  get required(): SetupStep[] { return this.checklist?.steps.filter(s => s.required) ?? []; }
  get optional(): SetupStep[] { return this.checklist?.steps.filter(s => !s.required) ?? []; }

  get percent(): number {
    const c = this.checklist;
    return c && c.requiredTotal ? Math.round((c.requiredDone / c.requiredTotal) * 100) : 0;
  }

  /** The module whose switch was just saved, for the "Saved" word beside it. */
  savedModule: string | null = null;
  /** Said when the answer shows that a colleague switched other parts since this page was opened (SETUP-01, 1 Jan 2027). */
  changedMeanwhile = '';

  /**
   * A switch applies when it is flipped (review, UI improvement 14): it waited for a Save button at the foot of the card, and a
   * switch that does nothing until then reads as broken. A switch that is not saved goes back to where it was.
   */
  toggleModule(m: ModuleState, on: boolean): void {
    if (this.savingModules) return;
    m.on = on;
    this.savingModules = true;
    this.moduleError = null;
    this.savedModule = null;
    this.changedMeanwhile = '';
    this.api.switchModule(m.key, on).subscribe({
      next: now => {
        const others = now.filter(x => x.key !== m.key && this.modules.some(was => was.key === x.key && was.on !== x.on));
        this.changedMeanwhile = others.length ? `Changed by someone else meanwhile: ${others.map(x => `${x.name} is ${x.on ? 'on' : 'off'}`).join(', ')}.` : '';
        this.modules = now;
        this.savingModules = false;
        this.savedModule = m.key;
        this.permissions.load();   // the signed-in person's menu changes straight away
        this.cdr.markForCheck();
      },
      error: (e: HttpErrorResponse) => {
        this.savingModules = false;
        m.on = !on;
        this.moduleError = apiErrorText(e, 'The switch was not saved.');
        this.cdr.markForCheck();
      },
    });
  }
}
