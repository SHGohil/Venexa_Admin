import { ChangeDetectionStrategy, ChangeDetectorRef, Component, HostListener, OnInit, inject } from '@angular/core';
import { HasUnsavedChanges, warnOnUnload } from 'src/app/shared/guard/unsaved-changes.guard';
import { FormBuilder, Validators } from '@angular/forms';
import { PortalService, PortalSettings } from 'src/app/shared/services/portal.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';
import { apiErrorText } from 'src/app/shared/utils/api-error';

/** The owner's switch for the customer portal, and the advance that confirms a booking by itself. */
@Component({
  selector: 'app-portal-settings',
  templateUrl: './portal-settings.component.html',
  styleUrls: ['./portal-settings.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class PortalSettingsComponent implements OnInit, HasUnsavedChanges {
  private api = inject(PortalService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);

  /** R-40 / G-24: leaving the page or closing the tab with unsaved changes asks first. */
  hasUnsavedChanges(): boolean { return this.form.dirty && !this.saving; }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void { warnOnUnload(event, this.hasUnsavedChanges()); }

  info: PortalSettings | null = null;
  loading = true;
  /** The settings could not be loaded: the form is not shown, so defaults cannot be saved over the real values. */
  failed = false;
  saving = false;

  private readonly fb = inject(FormBuilder);
  readonly form = this.fb.group({
    enabled: [false],
    advancePercent: [25, [Validators.required, Validators.min(0), Validators.max(100)]],
  });

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading = true;
    this.failed = false;
    this.api.settings(true).subscribe({
      next: s => {
        this.info = s;
        this.form.reset({ enabled: s.enabled, advancePercent: s.advancePercent });
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => { this.loading = false; this.failed = true; this.cdr.markForCheck(); },
    });
  }

  save(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    this.saving = true;
    this.api.saveSettings({ enabled: !!v.enabled, advancePercent: Number(v.advancePercent) }).subscribe({
      next: () => { this.saving = false; this.form.markAsPristine(); this.toast.success('Saved', v.enabled ? 'The customer portal is on.' : 'The customer portal is off.'); this.cdr.markForCheck(); },
      error: error => {
        this.saving = false;
        Swal.fire({ icon: 'error', title: 'Could not save', text: apiErrorText(error, 'Please check the details.') });
        this.cdr.markForCheck();
      },
    });
  }
}
