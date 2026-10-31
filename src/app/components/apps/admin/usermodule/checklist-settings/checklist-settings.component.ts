import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { OperationsService, OpsTemplateItem } from 'src/app/shared/services/operations.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';

/** The standard checklist that "Add the standard checklist" puts on an event; due days count from the event's first day. */
@Component({
  selector: 'app-checklist-settings',
  templateUrl: './checklist-settings.component.html',
  styleUrls: ['./checklist-settings.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class ChecklistSettingsComponent implements OnInit {
  items: OpsTemplateItem[] = [];
  loading = true;
  saving = false;

  constructor(private api: OperationsService, private toast: ToastService, private cdr: ChangeDetectorRef, public perm: PermissionService) {}

  ngOnInit(): void {
    this.api.template().subscribe({
      next: t => { this.items = t; this.loading = false; this.cdr.markForCheck(); },
      error: () => { this.loading = false; this.cdr.markForCheck(); },
    });
  }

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
      next: t => { this.saving = false; this.items = t; this.toast.success('Saved', 'New events get this checklist when you add it.'); this.cdr.markForCheck(); },
      error: e => {
        this.saving = false;
        Swal.fire({ icon: 'error', title: 'Could not save', text: typeof e?.error === 'string' ? e.error : 'Please check the lines.' });
        this.cdr.markForCheck();
      },
    });
  }
}
