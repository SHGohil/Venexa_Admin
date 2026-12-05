import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { forkJoin } from 'rxjs';
import { BillingService, BusinessProfile } from 'src/app/shared/services/billing.service';
import { PaymentReceipt, PaymentsService } from 'src/app/shared/services/payments.service';

/** A receipt for money received, laid out for printing or saving as a PDF. */
@Component({
  selector: 'app-payment-receipt',
  templateUrl: './payment-receipt.component.html',
  styleUrls: ['./payment-receipt.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class PaymentReceiptComponent implements OnInit {
  receipt: PaymentReceipt | null = null;
  business: BusinessProfile | null = null;
  loading = true;
  failed = false;

  constructor(private route: ActivatedRoute, private payments: PaymentsService, private billing: BillingService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    forkJoin({ receipt: this.payments.receipt(id, true), business: this.billing.business(true) }).subscribe({
      next: ({ receipt, business }) => { this.receipt = receipt; this.business = business; this.loading = false; this.cdr.markForCheck(); },
      error: () => { this.failed = true; this.loading = false; this.cdr.markForCheck(); },
    });
  }

  /** City and pincode on one line, skipping whichever is blank (template expressions cannot call Boolean). */
  get placeLine(): string {
    return [this.business?.city, this.business?.pincode].filter(part => !!part).join(' ');
  }

  print(): void {
    window.print();
  }

  get title(): string {
    return this.receipt?.kind === 'Deposit' ? 'DEPOSIT RECEIPT' : 'PAYMENT RECEIPT';
  }
}
