import { ChangeDetectionStrategy, ChangeDetectorRef, Component, HostListener, OnInit, inject } from '@angular/core';
import { HasUnsavedChanges, warnOnUnload } from 'src/app/shared/guard/unsaved-changes.guard';
import { FormBuilder, Validators } from '@angular/forms';
import { AccountingMode, AccountingService, AccountingSettings } from 'src/app/shared/services/accounting.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';
import { apiErrorText } from 'src/app/shared/utils/api-error';
import { isWrong } from 'src/app/shared/validators/related-fields';

/** The names of the accounts in the accountant's books, which account each payment mode lands in, and the team calendar link. */
@Component({
  selector: 'app-accounting-settings',
  templateUrl: './accounting-settings.component.html',
  styleUrls: ['./accounting-settings.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class AccountingSettingsComponent implements OnInit, HasUnsavedChanges {
  private api = inject(AccountingService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);

  /** R-40 / G-24: leaving the page or closing the tab with unsaved changes asks first. */
  hasUnsavedChanges(): boolean { return this.form.dirty && !this.saving; }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void { warnOnUnload(event, this.hasUnsavedChanges()); }

  info: AccountingSettings | null = null;
  modes: (AccountingMode & { ledger: string })[] = [];
  loading = true;
  /** The settings could not be loaded: the form is not shown, so defaults cannot be saved over the real values. */
  failed = false;
  saving = false;
  feedUrl: string | null = null;
  feedBusy = false;

  private readonly fb = inject(FormBuilder);
  readonly wrong = isWrong;
  private readonly required = [Validators.required, Validators.maxLength(200)];
  readonly form = this.fb.group({
    tallyCompany: ['', Validators.maxLength(200)],
    tallySalesLedger: ['', this.required],
    tallyCgstLedger: ['', this.required],
    tallySgstLedger: ['', this.required],
    tallyIgstLedger: ['', this.required],
    tallyRoundOffLedger: ['', this.required],
    tallyDefaultReceiptLedger: ['', this.required],
    tallyDepositLedger: ['', this.required],
    tallyDebtorsGroup: ['', this.required],
    tallyTdsLedger: ['', this.required],
    tallyPurchaseLedger: ['', this.required],
    tallyInputCgstLedger: ['', this.required],
    tallyInputSgstLedger: ['', this.required],
    tallyInputIgstLedger: ['', this.required],
    tallyTdsPayableLedger: ['', this.required],
    tallyCreditorsGroup: ['', this.required],
  });

  ngOnInit(): void { this.load(); }

  /** `feedOnly`: after the calendar link changes only what is said about the link is refreshed, so account names typed and
   *  not saved yet stay (they were silently put back to the saved ones). */
  load(feedOnly = false): void {
    this.failed = false;
    this.api.settings(true).subscribe({
      next: s => {
        this.info = s;
        if (feedOnly) { this.cdr.markForCheck(); return; }
        this.form.reset({
          tallyCompany: s.tallyCompany ?? '', tallySalesLedger: s.tallySalesLedger, tallyCgstLedger: s.tallyCgstLedger, tallySgstLedger: s.tallySgstLedger,
          tallyIgstLedger: s.tallyIgstLedger, tallyRoundOffLedger: s.tallyRoundOffLedger, tallyDefaultReceiptLedger: s.tallyDefaultReceiptLedger,
          tallyDepositLedger: s.tallyDepositLedger, tallyDebtorsGroup: s.tallyDebtorsGroup, tallyTdsLedger: s.tallyTdsLedger,
          tallyPurchaseLedger: s.tallyPurchaseLedger, tallyInputCgstLedger: s.tallyInputCgstLedger, tallyInputSgstLedger: s.tallyInputSgstLedger,
          tallyInputIgstLedger: s.tallyInputIgstLedger, tallyTdsPayableLedger: s.tallyTdsPayableLedger, tallyCreditorsGroup: s.tallyCreditorsGroup,
        });
        this.modes = s.modes.map(m => ({ ...m, ledger: m.tallyLedger ?? '' }));
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => { this.loading = false; this.failed = !this.info; this.cdr.markForCheck(); },
    });
  }

  save(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.saving = true;
    const v = this.form.getRawValue();
    this.api.saveSettings({
      tallyCompany: v.tallyCompany ?? '', tallySalesLedger: v.tallySalesLedger!, tallyCgstLedger: v.tallyCgstLedger!, tallySgstLedger: v.tallySgstLedger!,
      tallyIgstLedger: v.tallyIgstLedger!, tallyRoundOffLedger: v.tallyRoundOffLedger!, tallyDefaultReceiptLedger: v.tallyDefaultReceiptLedger!,
      tallyDepositLedger: v.tallyDepositLedger!, tallyDebtorsGroup: v.tallyDebtorsGroup!, tallyTdsLedger: v.tallyTdsLedger!,
      tallyPurchaseLedger: v.tallyPurchaseLedger!, tallyInputCgstLedger: v.tallyInputCgstLedger!, tallyInputSgstLedger: v.tallyInputSgstLedger!,
      tallyInputIgstLedger: v.tallyInputIgstLedger!, tallyTdsPayableLedger: v.tallyTdsPayableLedger!, tallyCreditorsGroup: v.tallyCreditorsGroup!,
      modes: this.modes.map(m => ({ paymentModeId: m.paymentModeId, tallyLedger: m.ledger.trim() || null })),
    }).subscribe({
      next: () => { this.saving = false; this.form.markAsPristine(); this.toast.success('Saved', 'The next export uses these names.'); this.cdr.markForCheck(); },
      error: e => {
        this.saving = false;
        Swal.fire({ icon: 'error', title: 'Could not save', text: apiErrorText(e, 'Please check the names.') });
        this.cdr.markForCheck();
      },
    });
  }

  // ---- calendar link ----------------------------------------------------------------------------

  newFeed(): void {
    const make = () => {
      this.feedBusy = true;
      this.api.newCalendarFeed().subscribe({
        next: r => { this.feedBusy = false; this.feedUrl = this.api.feedUrl(r.token); this.load(true); },
        error: () => { this.feedBusy = false; this.cdr.markForCheck(); },
      });
    };
    if (!this.info?.calendarFeedOn) { make(); return; }
    Swal.fire({ title: 'Make a new link?', text: 'The old link stops working. Anyone subscribed to it has to subscribe again.', icon: 'warning', showCancelButton: true, confirmButtonText: 'Make a new link', cancelButtonText: 'Keep the old one', customClass: { confirmButton: 'ui-swal-danger' } })
      .then(r => { if (r.isConfirmed) { make(); } });
  }

  feedOff(): void {
    Swal.fire({ title: 'Switch the calendar link off?', text: 'Subscribed calendars stop updating.', icon: 'warning', showCancelButton: true, confirmButtonText: 'Switch off', cancelButtonText: 'Keep it on', customClass: { confirmButton: 'ui-swal-danger' } }).then(r => {
      if (!r.isConfirmed) { return; }
      this.api.calendarFeedOff().subscribe({ next: () => { this.feedUrl = null; this.toast.success('Done', 'The calendar link is off.'); this.load(true); }, error: () => this.cdr.markForCheck() });
    });
  }

  copyFeed(): void {
    if (this.feedUrl) { navigator.clipboard?.writeText(this.feedUrl).then(() => this.toast.success('Copied', 'Paste it into your calendar app.'), () => {}); }
  }
}
