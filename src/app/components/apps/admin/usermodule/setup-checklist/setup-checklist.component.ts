import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ModuleState, SetupChecklist, SetupService, SetupStep } from 'src/app/shared/services/setup.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { apiErrorText } from 'src/app/shared/utils/api-error';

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
  private toast = inject(ToastService);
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

  load(): void {
    this.error = null;
    this.api.checklist().subscribe({
      next: c => { this.checklist = c; this.cdr.markForCheck(); },
      error: () => { this.error = 'The checklist could not be loaded.'; this.cdr.markForCheck(); },
    });
  }

  get required(): SetupStep[] { return this.checklist?.steps.filter(s => s.required) ?? []; }
  get optional(): SetupStep[] { return this.checklist?.steps.filter(s => !s.required) ?? []; }

  get percent(): number {
    const c = this.checklist;
    return c && c.requiredTotal ? Math.round((c.requiredDone / c.requiredTotal) * 100) : 0;
  }

  saveModules(): void {
    if (this.savingModules) return;
    this.savingModules = true;
    this.moduleError = null;
    this.api.saveModules(this.modules.filter(m => !m.on).map(m => m.key)).subscribe({
      next: () => {
        this.savingModules = false;
        this.toast.success('Saved', 'The menu now shows only the parts you use.');
        this.permissions.load();   // the signed-in person's menu changes straight away
        this.cdr.markForCheck();
      },
      error: (e: HttpErrorResponse) => {
        this.savingModules = false;
        this.moduleError = apiErrorText(e, 'The switches were not saved.');
        this.cdr.markForCheck();
      },
    });
  }
}
