import { ChangeDetectionStrategy, ChangeDetectorRef, Component, HostListener, OnInit, inject } from '@angular/core';
import { HasUnsavedChanges, warnOnUnload } from 'src/app/shared/guard/unsaved-changes.guard';
import { FormBuilder, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { AutomationSettings, AutomationsService } from 'src/app/shared/services/automations.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { apiErrorText } from 'src/app/shared/utils/api-error';
import { isWrong } from 'src/app/shared/validators/related-fields';

/**
 * Automations (backlog T35, `/settings/automations`, settings.manage): the first follow-up made for every new enquiry, the alert for
 * an enquiry nobody has acted on, and the WhatsApp reminders to the customer before a quote lapses or a hold runs out. A switch is
 * a number of hours or days; 0 (or unticked) is off. The API does all of it; this page only sets it.
 */
@Component({
  selector: 'app-automation-settings',
  templateUrl: './automation-settings.component.html',
  styleUrls: ['./automation-settings.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class AutomationSettingsComponent implements OnInit, HasUnsavedChanges {
  /** R-40 / G-24: leaving the page or closing the tab with unsaved changes asks first. */
  hasUnsavedChanges(): boolean { return this.form.dirty && !this.saving; }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void { warnOnUnload(event, this.hasUnsavedChanges()); }

  private api = inject(AutomationsService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);
  private fb = inject(FormBuilder);
  readonly wrong = isWrong;

  info: AutomationSettings | null = null;
  loading = true;
  /** The settings could not be loaded: the form is not shown, so defaults cannot be saved over the real values. */
  failed = false;
  saving = false;
  error: string | null = null;

  readonly form = this.fb.group({
    autoFirstFollowUp: [true],
    untouchedAlertHours: [2, [Validators.required, Validators.min(0), Validators.max(72)]],
    quoteExpiryReminderDays: [2, [Validators.required, Validators.min(0), Validators.max(14)]],
    holdExpiryReminder: [true],
  });

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading = true;
    this.failed = false;
    this.api.settings(true).subscribe({
      next: s => {
        this.info = s;
        this.form.reset({ autoFirstFollowUp: s.autoFirstFollowUp, untouchedAlertHours: s.untouchedAlertHours, quoteExpiryReminderDays: s.quoteExpiryReminderDays, holdExpiryReminder: s.holdExpiryReminder });
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => { this.loading = false; this.failed = true; this.error = 'The automations could not be loaded.'; this.cdr.markForCheck(); },
    });
  }

  save(): void {
    this.error = null;
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    this.saving = true;
    this.api.save({
      autoFirstFollowUp: !!v.autoFirstFollowUp,
      untouchedAlertHours: Number(v.untouchedAlertHours),
      quoteExpiryReminderDays: Number(v.quoteExpiryReminderDays),
      holdExpiryReminder: !!v.holdExpiryReminder,
    }).subscribe({
      next: () => { this.saving = false; this.form.markAsPristine(); this.toast.success('Saved', 'The automations are updated.'); this.cdr.markForCheck(); },
      error: (e: HttpErrorResponse) => {
        this.saving = false;
        this.error = apiErrorText(e, 'The automations were not saved. Please try again.');
        this.cdr.markForCheck();
      },
    });
  }
}
