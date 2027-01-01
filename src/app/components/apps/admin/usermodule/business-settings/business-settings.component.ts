import { ChangeDetectionStrategy, ChangeDetectorRef, Component, HostListener, OnInit, inject } from '@angular/core';
import { HasUnsavedChanges, warnOnUnload } from 'src/app/shared/guard/unsaved-changes.guard';
import { AbstractControl, FormBuilder, ValidatorFn, Validators } from '@angular/forms';
import { BillingService, NextNumbers, StateRow } from 'src/app/shared/services/billing.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';
import { of, switchMap, tap } from 'rxjs';
import { apiErrorText } from 'src/app/shared/utils/api-error';
import { pageError } from 'src/app/shared/utils/page-error';
import { pinCode, usableEmail, usablePhones } from 'src/app/shared/validators/contact-fields';
import { isWrong, notBlank, onlyWhen, recheck } from 'src/app/shared/validators/related-fields';

// The API's rules that need two fields, said at the field instead of in a pop-up (BUS-02 to BUS-05, 1 Jan 2027).
const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const upper = (c: AbstractControl | null | undefined): string => String(c?.value ?? '').trim().toUpperCase();

/** Characters 3 to 12 of a GSTIN are the PAN. */
const panOfGstin: ValidatorFn = c => {
  const gstin = upper(c.parent?.get('gstin')), pan = upper(c);
  return pan && GSTIN.test(gstin) && gstin.slice(2, 12) !== pan ? { panOfGstin: true } : null;
};

/** The first two digits of a GSTIN are the state's code. Of the two fields the one that was changed is marked; the GSTIN when it is not clear. */
const stateFitsGstin = (field: 'gstin' | 'stateCode'): ValidatorFn => c => {
  const gstin = c.parent?.get('gstin'), state = c.parent?.get('stateCode');
  if (!gstin || !state?.value || !GSTIN.test(upper(gstin)) || upper(gstin).startsWith(state.value)) { return null; }
  return (state.dirty && !gstin.dirty ? 'stateCode' : 'gstin') === field ? { stateOfGstin: upper(gstin).slice(0, 2) } : null;
};

const SERIES = { quotePrefix: 'quotes', invoicePrefix: 'invoices', receiptPrefix: 'receipts', refundVoucherPrefix: 'refund vouchers' };

/** Each kind of document has a prefix of its own; the one just typed is marked, not the one that had it already. */
const ownPrefix = (creditNotes: () => string): ValidatorFn => c => {
  const mine = upper(c);
  if (!c.parent || !mine) { return null; }
  if (mine === creditNotes().toUpperCase()) { return { taken: 'credit notes' }; }
  const other = Object.entries(SERIES).find(([name]) => {
    const o = c.parent!.get(name)!;
    return o !== c && upper(o) === mine && (c.dirty || !o.dirty);
  });
  return other ? { taken: other[1] } : null;
};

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
  /** Not changed on this page, but no other document may use it. */
  private creditNotePrefix = 'CN';
  readonly form = this.fb.group({
    legalName: ['', [Validators.maxLength(200), onlyWhen(v => !!v.eInvoice || !String(v.tradeName ?? '').trim(), notBlank)]],
    tradeName: ['', Validators.maxLength(200)],
    addressLine1: ['', [Validators.maxLength(200), onlyWhen(v => !!v.eInvoice, notBlank)]],
    addressLine2: ['', Validators.maxLength(200)],
    city: ['', [Validators.maxLength(100), onlyWhen(v => !!v.eInvoice, notBlank)]],
    pincode: ['', [pinCode, onlyWhen(v => !!v.eInvoice, notBlank)]],
    stateCode: ['', stateFitsGstin('stateCode')],
    gstin: ['', [Validators.pattern(/^$|^\d{2}[A-Za-z]{5}\d{4}[A-Za-z][1-9A-Za-z]Z[0-9A-Za-z]$/), onlyWhen(v => !!v.advanceGst || !!v.eInvoice, notBlank), stateFitsGstin('gstin')]],
    pan: ['', [Validators.pattern(/^$|^[A-Za-z]{5}\d{4}[A-Za-z]$/), panOfGstin]],
    phone: ['', [Validators.maxLength(40), usablePhones]],
    email: ['', [Validators.maxLength(200), usableEmail]],
    bankDetails: ['', Validators.maxLength(1000)],
    defaultTerms: ['', Validators.maxLength(4000)],
    quoteValidDays: [15, [Validators.required, Validators.min(1), Validators.max(365)]],
    holdDays: [3, [Validators.required, Validators.min(1), Validators.max(30)]],
    quotePrefix: ['QT', [Validators.required, Validators.pattern(/^[A-Za-z0-9]{1,10}$/), ownPrefix(() => this.creditNotePrefix)]],
    invoicePrefix: ['INV', [Validators.required, Validators.pattern(/^[A-Za-z0-9]{1,10}$/), ownPrefix(() => this.creditNotePrefix), onlyWhen(v => !!v.eInvoice, Validators.maxLength(3))]],
    receiptPrefix: ['RCPT', [Validators.required, Validators.pattern(/^[A-Za-z0-9]{1,10}$/), ownPrefix(() => this.creditNotePrefix)]],
    advanceGst: [false],
    advanceGstFrom: ['', onlyWhen(v => !!v.advanceGst, Validators.required)],   // GST on advances needs its start day once it is on
    refundVoucherPrefix: ['RV', [Validators.required, Validators.pattern(/^[A-Za-z0-9]{1,10}$/), onlyWhen(v => !!v.advanceGst, ownPrefix(() => this.creditNotePrefix))]],   // hidden while that is off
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
    recheck(this.form, ['eInvoice'], ['eInvoiceFrom', 'legalName', 'addressLine1', 'city', 'pincode', 'invoicePrefix', 'gstin']);
    recheck(this.form, ['advanceGst', 'stateCode'], ['gstin']);
    recheck(this.form, ['gstin'], ['pan', 'stateCode']);
    recheck(this.form, ['tradeName'], ['legalName']);
    const series = Object.keys(SERIES);
    for (const name of series) { recheck(this.form, [name], series.filter(other => other !== name)); }
    recheck(this.form, ['advanceGst'], series);
    this.load();
    this.billing.nextNumbers().subscribe({ next: n => { this.next = n; this.cdr.markForCheck(); }, error: () => {} });
  }

  load(): void {
    this.loading = true;
    this.failed = '';
    this.billing.states().subscribe(states => { this.states = states; this.cdr.markForCheck(); });
    this.billing.business(true).subscribe({
      next: b => {
        this.creditNotePrefix = b.creditNotePrefix || 'CN';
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
        this.advanceGstWasOn = !!b.advanceGstFrom;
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
  /** The same for GST on advances: only once it is off may the GST number go (BUS-05). */
  private advanceGstWasOn = false;

  /** What is wrong with a prefix, in words. */
  prefixError(name: keyof typeof SERIES): string {
    const errors = this.form.controls[name].errors ?? {};
    if (errors['required'] || errors['pattern']) { return 'Letters and digits only, up to 10.'; }
    return errors['taken'] ? `This is the prefix of ${errors['taken']}. Choose another.` : 'With e-invoicing on, at most 3 letters or digits.';
  }

  /** What is wrong with the GST number, in words. */
  get gstinError(): string {
    const c = this.form.controls.gstin;
    if (c.hasError('pattern')) { return '15 characters, like 36ABCDE1234F1Z5.'; }
    if (c.hasError('stateOfGstin')) { return `It starts with ${c.getError('stateOfGstin')}, which is not the code of the state chosen.`; }
    const on = [this.form.value.advanceGst ? 'GST on advances' : '', this.form.value.eInvoice ? 'E-invoicing' : ''].filter(Boolean);
    return `${on.join(' and ')} ${on.length > 1 ? 'need' : 'needs'} the GST number. To remove it, switch that off below first.`;
  }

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
    const advanceGstOff = this.advanceGstWasOn && !advanceGst;
    // The profile first: GST on advances and e-invoicing can only be switched on once the details they need are saved.
    (this.eInvoiceWasOn && !eInvoiceDay ? this.billing.saveEInvoice(null) : of(undefined)).pipe(
      tap(() => { if (this.eInvoiceWasOn && !eInvoiceDay) { saved.push('e-invoicing switched off'); this.eInvoiceWasOn = false; } step = 'GST on advances'; }),
      switchMap(() => advanceGstOff ? this.billing.saveAdvanceGst(null, this.savedRefundPrefix) : of(undefined)),
      tap(() => { if (advanceGstOff) { saved.push('GST on advances switched off'); this.advanceGstWasOn = false; } step = 'the business details'; }),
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
        this.advanceGstWasOn = !!advanceGst;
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
