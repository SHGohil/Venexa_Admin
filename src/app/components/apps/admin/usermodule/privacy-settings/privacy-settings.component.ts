import { ChangeDetectionStrategy, ChangeDetectorRef, Component, HostListener, OnInit, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import Swal from 'sweetalert2';
import { concatMap, from, reduce, tap } from 'rxjs';
import { PrivacyService, PrivacySettings, RetentionDue } from 'src/app/shared/services/privacy.service';
import { HasUnsavedChanges, warnOnUnload } from 'src/app/shared/guard/unsaved-changes.guard';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';

/**
 * Privacy (India's data protection law, DPDP, backlog T30): the privacy notice customers are shown on the enquiry form and their page,
 * how long details are kept, and the customers and bookings now past that time, which the owner reviews and clears. Nothing is
 * removed until a person chooses it here.
 */
import { ClientPage } from 'src/app/shared/components/pager/pager.component';
import { apiErrorText } from 'src/app/shared/utils/api-error';
import { pageError } from 'src/app/shared/utils/page-error';
import { goToFirstMistake } from 'src/app/shared/utils/first-mistake';
import { isWrong, wholeNumber } from 'src/app/shared/validators/related-fields';
@Component({
  selector: 'app-privacy-settings',
  templateUrl: './privacy-settings.component.html',
  styleUrls: ['./privacy-settings.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class PrivacySettingsComponent implements OnInit, HasUnsavedChanges {
  /** Page of the records past retention on screen (rows per page is chosen under the list). */
  pg = new ClientPage();
  private api = inject(PrivacyService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);
  perm = inject(PermissionService);

  settings: PrivacySettings | null = null;
  /** The venue's own notice; empty means the default wording is used. */
  noticeText = '';
  /** The API's limits, said at each box: it named only the first mistake, at the bottom of the page (PRIV-03, 1 Jan 2027). */
  readonly periods = new FormGroup({
    months: new FormControl<number | null>(24, [Validators.required, wholeNumber, Validators.min(6), Validators.max(120)]),
    years: new FormControl<number | null>(8, [Validators.required, wholeNumber, Validators.min(8), Validators.max(20)]),
  });
  readonly wrong = isWrong;
  saving = false;
  error: string | null = null;

  due: RetentionDue[] | null = null;
  chosen = new Set<string>();
  clearing = false;
  /** The list could not be loaded (said as such, not as "nothing is past its time"). */
  dueFailed = '';

  /** What was last loaded or saved: leaving with another notice or other periods asks first (UI-07), as the other settings screens do. */
  private savedForm = '';
  private get typedForm(): string { return JSON.stringify([this.noticeText.trim(), this.periods.value.months, this.periods.value.years]); }
  hasUnsavedChanges(): boolean { return !!this.settings && !this.saving && this.typedForm !== this.savedForm; }
  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void { warnOnUnload(event, this.hasUnsavedChanges()); }

  ngOnInit(): void {
    this.load();
    if (this.perm.has('customers.privacy')) this.loadDue();
  }

  load(): void {
    this.error = null;
    this.api.settings(true).subscribe({
      next: s => {
        this.settings = s;
        this.noticeText = s.noticeText ?? '';
        this.periods.reset({ months: s.enquiryRetentionMonths, years: s.bookedRetentionYears });
        this.savedForm = this.typedForm;
        this.cdr.markForCheck();
      },
      error: e => { this.error = pageError(e); this.cdr.markForCheck(); },
    });
  }

  loadDue(): void {
    this.dueFailed = '';
    this.api.due().subscribe({
      // Every row starts ticked, except one the person unticked to keep: a reload (after a save or a removal) ticked those
      // again, ready for a removal that cannot be undone.
      next: d => { this.due = d; this.chosen = new Set(d.map(x => this.key(x)).filter(k => !this.kept.has(k))); this.cdr.markForCheck(); },
      error: e => { this.due = []; this.dueFailed = pageError(e); this.cdr.markForCheck(); },
    });
  }

  key(row: RetentionDue): string { return `${row.kind}:${row.id}`; }

  /** Rows unticked on purpose, remembered while the page is open. */
  private readonly kept = new Set<string>();

  toggle(row: RetentionDue, on: boolean): void {
    const k = this.key(row);
    if (on) { this.chosen.add(k); this.kept.delete(k); } else { this.chosen.delete(k); this.kept.add(k); }
  }

  /** Start the notice from the default wording, to edit it rather than write it from nothing. */
  useDefault(): void {
    if (this.settings) this.noticeText = this.settings.noticeShown;
  }

  save(): void {
    this.error = null;
    if (this.periods.invalid) {
      this.periods.markAllAsTouched();
      goToFirstMistake();
      return;
    }
    this.saving = true;
    const sent = this.typedForm;
    this.api.saveSettings({ noticeText: this.noticeText.trim() || null, enquiryRetentionMonths: this.periods.value.months!, bookedRetentionYears: this.periods.value.years! }).subscribe({
      next: () => {
        this.saving = false;
        this.savedForm = sent;
        this.toast.success('Saved', 'Customers now see this notice; consents from now on record its version.');
        this.load();
        if (this.perm.has('customers.privacy')) this.loadDue();
      },
      error: (e: HttpErrorResponse) => {
        this.saving = false;
        this.error = apiErrorText(e, 'The settings were not saved.');
        this.cdr.markForCheck();
      },
    });
  }

  /** The most the API anonymises in one request. */
  static readonly batchSize = 500;

  clearChosen(): void {
    const rows = (this.due ?? []).filter(r => this.chosen.has(this.key(r)));
    if (!rows.length || this.clearing) return;
    Swal.fire({
      titleText: `Remove the details of ${rows.length} ${rows.length === 1 ? 'record' : 'records'}?`,
      text: 'Names, phone numbers, email addresses, notes and copies of messages go for good. Invoices and receipts keep what is printed on them while tax law requires.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Remove the details',
      cancelButtonText: 'Keep them',
      customClass: { confirmButton: 'ui-swal-danger' },
    }).then(choice => {
      if (!choice.isConfirmed) return;
      this.clearing = true;
      // The API takes 500 at a time; choosing more failed the whole removal (review A14), so they go in batches, one after another.
      const batches: RetentionDue[][] = [];
      for (let i = 0; i < rows.length; i += PrivacySettingsComponent.batchSize) batches.push(rows.slice(i, i + PrivacySettingsComponent.batchSize));
      let soFar = 0;
      from(batches).pipe(
        concatMap(batch => this.api.anonymiseDue(batch.filter(r => r.kind === 'customer').map(r => r.id), batch.filter(r => r.kind === 'booking').map(r => r.id))),
        tap(r => soFar += r.anonymised),
        reduce((all, r) => ({ anonymised: all.anonymised + r.anonymised, skipped: [...all.skipped, ...r.skipped] }), { anonymised: 0, skipped: [] as string[] }),
      ).subscribe({
        next: r => {
          this.clearing = false;
          this.toast.success('Details removed', `${r.anonymised} ${r.anonymised === 1 ? 'record' : 'records'} cleared.${r.skipped.length ? ' ' + r.skipped.length + ' skipped.' : ''}`);
          this.loadDue();
        },
        error: (e: HttpErrorResponse) => {
          this.clearing = false;
          Swal.fire({ icon: 'error', titleText: soFar ? `${soFar} removed, then it stopped` : 'Nothing removed', text: apiErrorText(e, 'Please try again.') });
          if (soFar) this.loadDue();
          this.cdr.markForCheck();
        },
      });
    });
  }
}
