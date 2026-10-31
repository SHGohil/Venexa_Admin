import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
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
export class BusinessSettingsComponent implements OnInit {
  states: StateRow[] = [];
  loading = true;
  saving = false;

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

  ngOnInit(): void {
    this.billing.states().subscribe(states => { this.states = states; this.cdr.markForCheck(); });
    this.billing.business().subscribe({
      next: b => {
        this.form.patchValue({
          legalName: b.legalName ?? '', tradeName: b.tradeName ?? '', addressLine1: b.addressLine1 ?? '', addressLine2: b.addressLine2 ?? '',
          city: b.city ?? '', pincode: b.pincode ?? '', stateCode: b.stateCode ?? '', gstin: b.gstin ?? '', pan: b.pan ?? '',
          phone: b.phone ?? '', email: b.email ?? '', bankDetails: b.bankDetails ?? '', defaultTerms: b.defaultTerms ?? '',
          quoteValidDays: b.quoteValidDays, holdDays: b.holdDays, quotePrefix: b.quotePrefix, invoicePrefix: b.invoicePrefix, receiptPrefix: b.receiptPrefix,
        });
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => { this.loading = false; this.cdr.markForCheck(); },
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
      next: () => { this.saving = false; this.toast.success('Saved', 'Business profile updated.'); this.cdr.markForCheck(); },
      error: error => {
        this.saving = false;
        Swal.fire({ icon: 'error', title: 'Could not save', text: typeof error?.error === 'string' ? error.error : 'Please check the details.' });
        this.cdr.markForCheck();
      },
    });
  }
}
