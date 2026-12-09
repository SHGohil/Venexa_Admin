import { ChangeDetectionStrategy, ChangeDetectorRef, Component, HostListener, OnInit, inject } from '@angular/core';
import { HasUnsavedChanges, warnOnUnload } from 'src/app/shared/guard/unsaved-changes.guard';
import { FormBuilder, Validators } from '@angular/forms';
import { AssistService, AssistSettings } from 'src/app/shared/services/assist.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';
import { apiErrorText } from 'src/app/shared/utils/api-error';

/** The owner's switch for the assistant, the house style it is given, and what it has been used for. */
@Component({
  selector: 'app-assistant-settings',
  templateUrl: './assistant-settings.component.html',
  styleUrls: ['./assistant-settings.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class AssistantSettingsComponent implements OnInit, HasUnsavedChanges {
  private api = inject(AssistService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);

  /** R-40 / G-24: leaving the page or closing the tab with unsaved changes asks first. */
  hasUnsavedChanges(): boolean { return this.form.dirty && !this.saving; }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void { warnOnUnload(event, this.hasUnsavedChanges()); }

  info: AssistSettings | null = null;
  loading = true;
  /** The settings could not be loaded: the form is not shown, so defaults cannot be saved over the real values. */
  failed = false;
  saving = false;

  private readonly fb = inject(FormBuilder);
  readonly form = this.fb.group({
    enabled: [false],
    note: ['', Validators.maxLength(1000)],
  });

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading = true;
    this.failed = false;
    this.api.settings(true).subscribe({
      next: s => {
        this.info = s;
        this.form.reset({ enabled: s.enabled, note: s.note ?? '' });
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
    this.api.saveSettings({ enabled: !!v.enabled, note: v.note ?? '' }).subscribe({
      next: () => { this.saving = false; this.form.markAsPristine(); this.toast.success('Saved', v.enabled ? 'The assistant is on.' : 'The assistant is off.'); this.cdr.markForCheck(); },
      error: e => {
        this.saving = false;
        Swal.fire({ icon: 'error', title: 'Could not save', text: apiErrorText(e, 'Please check the details.') });
        this.cdr.markForCheck();
      },
    });
  }
}
