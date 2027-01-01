import { ChangeDetectionStrategy, ChangeDetectorRef, Component, HostListener, OnInit, inject } from '@angular/core';
import { OperationsService, OpsTemplateItem } from 'src/app/shared/services/operations.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';

/** The standard checklist that "Add the standard checklist" puts on an event; days before count from the event's first day, days after from its last (OPS-10). */
import { HasUnsavedChanges, warnOnUnload } from 'src/app/shared/guard/unsaved-changes.guard';
import { apiErrorText } from 'src/app/shared/utils/api-error';
@Component({
  selector: 'app-checklist-settings',
  templateUrl: './checklist-settings.component.html',
  styleUrls: ['./checklist-settings.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class ChecklistSettingsComponent implements OnInit, HasUnsavedChanges {
  private api = inject(OperationsService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);
  perm = inject(PermissionService);

  /** R-40 / G-24: asked by the route guard and on closing or reloading the tab. */
  hasUnsavedChanges(): boolean { return this.canManage && this.dirty; }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void { warnOnUnload(event, this.hasUnsavedChanges()); }

  items: OpsTemplateItem[] = [];
  loading = true;
  failed = false;
  saving = false;
  /** The list as last loaded or saved, to say when there are changes not saved yet. */
  private snap = '[]';

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading = true;
    this.failed = false;
    this.api.template(true).subscribe({
      next: t => { this.keep(t); this.loading = false; this.cdr.markForCheck(); },
      error: () => { this.loading = false; this.failed = true; this.cdr.markForCheck(); },
    });
  }

  private keep(t: OpsTemplateItem[]): void { this.items = t; this.snap = this.key(); }
  private key(): string { return JSON.stringify(this.items.map(i => [i.title, Number(i.dueOffsetDays) || 0])); }

  get canManage(): boolean { return this.perm.has('operations.manage'); }
  get dirty(): boolean { return this.key() !== this.snap; }

  add(): void { this.items.push({ title: '', dueOffsetDays: -1 }); }
  remove(i: number): void { this.items.splice(i, 1); }

  move(i: number, by: number): void {
    const j = i + by;
    if (j < 0 || j >= this.items.length) { return; }
    [this.items[i], this.items[j]] = [this.items[j], this.items[i]];
  }

  /** "7 days before" in words. */
  when(days: number): string {
    const n = Number(days) || 0;
    if (n === 0) { return 'on the day'; }
    return `${Math.abs(n)} day${Math.abs(n) === 1 ? '' : 's'} ${n < 0 ? 'before' : 'after'}`;
  }

  save(): void {
    this.saving = true;
    this.api.saveTemplate(this.items.map(i => ({ title: i.title, dueOffsetDays: Number(i.dueOffsetDays) || 0 }))).subscribe({
      next: t => { this.saving = false; this.keep(t); this.toast.success('Saved', 'New events get this checklist when you add it.'); this.cdr.markForCheck(); },
      error: e => {
        this.saving = false;
        Swal.fire({ icon: 'error', title: 'Could not save', text: apiErrorText(e, 'Please check the lines.') });
        this.cdr.markForCheck();
      },
    });
  }
}
