import { ChangeDetectionStrategy, ChangeDetectorRef, Component, HostListener, OnInit, inject } from '@angular/core';
import { HasUnsavedChanges, warnOnUnload } from 'src/app/shared/guard/unsaved-changes.guard';
import { FormBuilder, Validators } from '@angular/forms';
import { BillingService, NextNumbers, StateRow } from 'src/app/shared/services/billing.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';
import { of, switchMap, tap } from 'rxjs';
import { apiErrorText } from 'src/app/shared/utils/api-error';
import { pageError } from 'src/app/shared/utils/page-error';
import { isWrong, onlyWhen, recheck } from 'src/app/shared/validators/related-fields';

/** The venue's own details: printed on quotes and invoices, and its state decides CGST+SGST versus IGST. */
/**
 * A document number as Numbering.Format writes it: PREFIX/2026-27/0007, and from the 10,000th of a year the short year when the full
 * form would pass the 16 characters the IRP takes (review FIN-12). Shown beside each prefix as it is typed (UI improvement 15).
 */
export function documentNumber(prefix: string, financialYear: string, n: number): string {
  const p = (prefix || '').trim().toUpperCase();
  const full = `${p}/${financialYear}/${String(n).padStart(4, '0')}`;
  if (n < 10000 || full.length <= 16 || financialYear.length !== 7) { return full; }
  const shorter = `${p}/${financialYear.slice(2)}/${n}`;
  return shorter.length <= 16 ? shorter : full;
}

@Component({
  selector: 'app-business-settings',
  templateUrl: './business-settings.component.html',
  styleUrls: ['./business-settings.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class BusinessSettingsComponent implements OnInit, HasUnsavedChanges {
  private billing = inject(BillingService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);

  /** R-40 / G-24: leaving the page or closing the tab with unsaved changes asks first. */
  hasUnsavedChanges(): boolean { return this.form.dirty && !this.saving; }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void { warnOnUnload(event, this.hasUnsavedChanges()); }

  states: StateRow[] = [];
  loading = true;
  /** The settings could not be loaded: the form is not shown, so defaults cannot be saved over the real values. */
  failed = '';
  saving = false;

  /** The logo's address (with its version), or null when there is none. */
  logoUrl: string | null = null;
  logoBusy = false;
  logoError: string | null = null;

  private readonly fb = inject(FormBuilder);
  readonly wrong = isWrong;
  readonly form = this.fb.group({
    legalName: ['', Validators.maxLength(200)],
    tradeName: ['', Validators.maxLength(200)],
    addressLine1: ['', Validators.maxLength(200)],
    addressLine2: ['', Validators.maxLength(200)],
    city: ['', Validators.maxLength(100)],
    pincode: ['', Validators.maxLength(10)],
    stateCode: [''],
    gstin: ['', Validators.pattern(/^$|^\d{2}[A-Za-z]{5}\d{4}[A-Za-z][1-9A-Za-z]Z[0-9A-Za-z]$/)],
    pan: ['', Validators.pattern(/^$|^[A-Za-z]{5}\d{4}[A-Za-z]$/)],
    phone: ['', Validators.maxLength(40)],
    email: ['', [Validators.maxLength(200), Validators.email]],
    bankDetails: ['', Validators.maxLength(1000)],
    defaultTerms: ['', Validators.maxLength(4000)],
    quoteValidDays: [15, [Validators.required, Validators.min(1), Validators.max(365)]],
    holdDays: [3, [Validators.required, Validators.min(1), Validators.max(30)]],
    quotePrefix: ['QT', [Validators.required, Validators.pattern(/^[A-Za-z0-9]{1,10}$/)]],
    invoicePrefix: ['INV', [Validators.required, Validators.pattern(/^[A-Za-z0-9]{1,10}$/)]],
    receiptPrefix: ['RCPT', [Validators.required, Validators.pattern(/^[A-Za-z0-9]{1,10}$/)]],
    advanceGst: [false],
    advanceGstFrom: ['', onlyWhen(v => !!v.advanceGst, Validators.required)],   // GST on advances needs its start day once it is on
    refundVoucherPrefix: ['RV', [Validators.required, Validators.pattern(/^[A-Za-z0-9]{1,10}$/)]],
    eInvoice: [false],
    eInvoiceFrom: ['', onlyWhen(v => !!v.eInvoice, Validators.required)],   // so does e-invoicing (the API checks the address and prefixes)
  });

  /** The next number of each series, for "Next: QT/2026-27/0042" under its prefix; null until known (or if it cannot be read). */
  next: NextNumbers | null = null;
  readonly documentNumber = documentNumber;

  /** The refund voucher prefix as saved. */
  private savedRefundPrefix = 'RV';

  ngOnInit(): void {
    recheck(this.form, ['advanceGst'], ['advanceGstFrom']);
    // GST on advances off hides the refund prefix: a wrong one would refuse every Save with nothing red on the page (UI-05)
    const { advanceGst, refundVoucherPrefix } = this.form.controls;
    advanceGst.valueChanges.subscribe(on => { if (!on && refundVoucherPrefix.invalid) { refundVoucherPrefix.setValue(this.savedRefundPrefix); } });
    recheck(this.form, ['eInvoice'], ['eInvoiceFrom']);
    this.load();
    this.billing.nextNumbers().subscribe({ next: n => { this.next = n; this.cdr.markForCheck(); }, error: () => {} });
  }

  load(): void {
    this.loading = true;
    this.failed = '';
    this.billing.states().subscribe(states => { this.states = states; this.cdr.markForCheck(); });
    this.billing.business(true).subscribe({
      next: b => {
        this.form.patchValue({
          legalName: b.legalName ?? '', tradeName: b.tradeName ?? '', addressLine1: b.addressLine1 ?? '', addressLine2: b.addressLine2 ?? '',
          city: b.city ?? '', pincode: b.pincode ?? '', stateCode: b.stateCode ?? '', gstin: b.gstin ?? '', pan: b.pan ?? '',
          phone: b.phone ?? '', email: b.email ?? '', bankDetails: b.bankDetails ?? '', defaultTerms: b.defaultTerms ?? '',
          quoteValidDays: b.quoteValidDays, holdDays: b.holdDays, quotePrefix: b.quotePrefix, invoicePrefix: b.invoicePrefix, receiptPrefix: b.receiptPrefix,
          advanceGst: !!b.advanceGstFrom, advanceGstFrom: (b.advanceGstFrom ?? '').slice(0, 10), refundVoucherPrefix: b.refundVoucherPrefix || 'RV',
          eInvoice: !!b.eInvoiceFrom, eInvoiceFrom: (b.eInvoiceFrom ?? '').slice(0, 10),
        });
        this.savedRefundPrefix = b.refundVoucherPrefix || 'RV';
        this.eInvoiceWasOn = !!b.eInvoiceFrom;
        this.logoUrl = BillingService.logoUrl(b.logoVersion);
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: e => { this.loading = false; this.failed = pageError(e); this.cdr.markForCheck(); },
    });
  }

  /** A file was chosen: it is checked and saved by the API at once (PNG or JPEG, 512 KB at most). */
  onLogoChosen(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.logoError = null;
    if (file.size > 512 * 1024) {
      this.logoError = 'The logo can be at most 512 KB. Save it smaller and try again.';
      return;
    }
    this.logoBusy = true;
    this.billing.uploadLogo(file).subscribe({
      next: r => {
        this.logoBusy = false;
        this.logoUrl = BillingService.logoUrl(r.version);
        this.toast.success('Logo saved', 'It now appears on quotes, invoices, receipts and the customer pages.');
        this.cdr.markForCheck();
      },
      error: error => {
        this.logoBusy = false;
        this.logoError = apiErrorText(error, 'The logo could not be saved. Please try again.');
        this.cdr.markForCheck();
      },
    });
  }

  removeLogo(): void {
    Swal.fire({ title: 'Remove the logo?', text: 'Documents and customer pages will show the business name only.', icon: 'warning', showCancelButton: true, confirmButtonText: 'Remove', cancelButtonText: 'Keep it', customClass: { confirmButton: 'ui-swal-danger' } }).then(r => {
      if (!r.isConfirmed) return;
      this.logoBusy = true;
      this.billing.removeLogo().subscribe({
        next: () => { this.logoBusy = false; this.logoUrl = null; this.toast.success('Logo removed'); this.cdr.markForCheck(); },
        error: () => { this.logoBusy = false; this.cdr.markForCheck(); },
      });
    });
  }

  /** Whether e-invoicing was on when the page loaded: switching it off is saved before the profile, so a longer prefix can follow. */
  private eInvoiceWasOn = false;

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { advanceGst, advanceGstFrom, refundVoucherPrefix, eInvoice, eInvoiceFrom, ...value } = this.form.getRawValue();
    const eInvoiceDay = eInvoice ? eInvoiceFrom || null : null;
    this.saving = true;
    // The parts already saved when a later one fails: the page says which, instead of "Could not save" for all (review UI-10).
    const saved: string[] = [];
    let step = 'e-invoicing';
    // The profile first: GST on advances and e-invoicing can only be switched on once the details they need are saved.
    (this.eInvoiceWasOn && !eInvoiceDay ? this.billing.saveEInvoice(null) : of(undefined)).pipe(
      tap(() => { if (this.eInvoiceWasOn && !eInvoiceDay) { saved.push('e-invoicing switched off'); this.eInvoiceWasOn = false; } step = 'the business details'; }),
      switchMap(() => this.billing.saveBusiness({
        ...value,
        gstin: (value.gstin ?? '').toUpperCase(),
        pan: (value.pan ?? '').toUpperCase(),
        stateCode: value.stateCode || null,
      } as any)),
      tap(() => { saved.push('the business details'); step = 'GST on advances and the refund voucher prefix'; }),
      switchMap(() => this.billing.saveAdvanceGst(advanceGst ? advanceGstFrom || null : null, (refundVoucherPrefix ?? 'RV').toUpperCase())),
      tap(() => { saved.push('GST on advances and the refund voucher prefix'); step = 'e-invoicing'; }),
      switchMap(() => eInvoiceDay ? this.billing.saveEInvoice(eInvoiceDay) : of(undefined)),
    ).subscribe({
      next: () => {
        this.saving = false;
        this.eInvoiceWasOn = !!eInvoiceDay;
        this.savedRefundPrefix = refundVoucherPrefix || 'RV';
        this.form.markAsPristine();
        this.toast.success('Saved', 'Business profile updated.');
        this.cdr.markForCheck();
      },
      error: error => {
        this.saving = false;
        const reason = apiErrorText(error, 'Please check the details.');
        if (saved.length > 0) {
          // what was saved stays saved: only the rest needs another try
          Swal.fire({ icon: 'warning', title: 'Partly saved', text: partlySavedText(saved, step, reason) });
        } else {
          Swal.fire({ icon: 'error', title: 'Could not save', text: reason });
        }
        this.cdr.markForCheck();
      },
    });
  }
}

/** The message when some parts of the profile were saved before one failed (review UI-10). */
export function partlySavedText(saved: string[], failed: string, reason: string): string {
  const list = saved.length === 1 ? saved[0] : `${saved.slice(0, -1).join(', ')} and ${saved[saved.length - 1]}`;
  return `Saved: ${list}. Not saved: ${failed}. ${reason}`;
}
