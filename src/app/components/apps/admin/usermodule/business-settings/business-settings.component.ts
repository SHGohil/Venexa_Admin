import { ChangeDetectionStrategy, ChangeDetectorRef, Component, HostListener, OnInit, inject } from '@angular/core';
import { HasUnsavedChanges, warnOnUnload } from 'src/app/shared/guard/unsaved-changes.guard';
import { FormBuilder, Validators } from '@angular/forms';
import { BillingService, StateRow } from 'src/app/shared/services/billing.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';

/** The venue's own details: printed on quotes and invoices, and its state decides CGST+SGST versus IGST. */
@Component({
  selector: 'app-business-settings',
  templateUrl: './business-settings.component.html',
  styleUrls: ['./business-settings.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class BusinessSettingsComponent implements OnInit, HasUnsavedChanges {
  /** R-40 / G-24: leaving the page or closing the tab with unsaved changes asks first. */
  hasUnsavedChanges(): boolean { return this.form.dirty && !this.saving; }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void { warnOnUnload(event, this.hasUnsavedChanges()); }

  states: StateRow[] = [];
  loading = true;
  /** The settings could not be loaded: the form is not shown, so defaults cannot be saved over the real values. */
  failed = false;
  saving = false;

  /** The logo's address (with its version), or null when there is none. */
  logoUrl: string | null = null;
  logoBusy = false;
  logoError: string | null = null;

  private readonly fb = inject(FormBuilder);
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
  });

  constructor(private billing: BillingService, private toast: ToastService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading = true;
    this.failed = false;
    this.billing.states().subscribe(states => { this.states = states; this.cdr.markForCheck(); });
    this.billing.business(true).subscribe({
      next: b => {
        this.form.patchValue({
          legalName: b.legalName ?? '', tradeName: b.tradeName ?? '', addressLine1: b.addressLine1 ?? '', addressLine2: b.addressLine2 ?? '',
          city: b.city ?? '', pincode: b.pincode ?? '', stateCode: b.stateCode ?? '', gstin: b.gstin ?? '', pan: b.pan ?? '',
          phone: b.phone ?? '', email: b.email ?? '', bankDetails: b.bankDetails ?? '', defaultTerms: b.defaultTerms ?? '',
          quoteValidDays: b.quoteValidDays, holdDays: b.holdDays, quotePrefix: b.quotePrefix, invoicePrefix: b.invoicePrefix, receiptPrefix: b.receiptPrefix,
        });
        this.logoUrl = BillingService.logoUrl(b.logoVersion);
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => { this.loading = false; this.failed = true; this.cdr.markForCheck(); },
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
        this.logoError = typeof error?.error === 'string' && error.error ? error.error : 'The logo could not be saved. Please try again.';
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

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    this.saving = true;
    this.billing.saveBusiness({
      ...value,
      gstin: (value.gstin ?? '').toUpperCase(),
      pan: (value.pan ?? '').toUpperCase(),
      stateCode: value.stateCode || null,
    } as any).subscribe({
      next: () => { this.saving = false; this.form.markAsPristine(); this.toast.success('Saved', 'Business profile updated.'); this.cdr.markForCheck(); },
      error: error => {
        this.saving = false;
        Swal.fire({ icon: 'error', title: 'Could not save', text: typeof error?.error === 'string' ? error.error : 'Please check the details.' });
        this.cdr.markForCheck();
      },
    });
  }
}
