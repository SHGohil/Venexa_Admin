import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { forkJoin } from 'rxjs';
import { BillingService, Letterhead } from 'src/app/shared/services/billing.service';
import { PaymentReceipt, PaymentsService } from 'src/app/shared/services/payments.service';
import { pageError } from 'src/app/shared/utils/page-error';

/** A receipt for money received, laid out for printing or saving as a PDF. */
@Component({
  selector: 'app-payment-receipt',
  templateUrl: './payment-receipt.component.html',
  styleUrls: ['./payment-receipt.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class PaymentReceiptComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private payments = inject(PaymentsService);
  private billing = inject(BillingService);
  private cdr = inject(ChangeDetectorRef);

  receipt: PaymentReceipt | null = null;
  business: Letterhead | null = null;
  loading = true;
  failed = '';

  ngOnInit(): void { this.load(); }

  /** Try again when the receipt could not be opened. */
  retry(): void {
    this.loading = true;
    this.failed = '';
    this.load();
  }

  private load(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    // The letterhead, not the business profile: that needs quotes.view, which someone who only sees payments lacks (review CON-8).
    forkJoin({ receipt: this.payments.receipt(id, true), business: this.billing.letterhead(true) }).subscribe({
      next: ({ receipt, business }) => { this.receipt = receipt; this.business = business; this.loading = false; this.cdr.markForCheck(); },
      error: e => { this.failed = pageError(e, 'It may have been deleted, or you may not be allowed to see it.'); this.loading = false; this.cdr.markForCheck(); },
    });
  }

  /** "City pincode, State" on one line, skipping whatever is blank, so a missing city leaves no stray comma. */
  get placeLine(): string {
    const place = [this.business?.city, this.business?.pincode].filter(part => !!part).join(' ');
    return [place, this.business?.stateName].filter(part => !!part).join(', ');
  }

  print(): void {
    window.print();
  }

  /** An advance GST was paid on is a receipt voucher (Rule 50); giving one back is a refund voucher (Rule 51). */
  get taxed(): boolean { return (this.receipt?.taxes?.length ?? 0) > 0; }
  get refund(): boolean { return this.receipt?.kind === 'Refund' || this.receipt?.kind === 'DepositRefund'; }
  /** Every rate's tax is IGST, or every rate's is CGST + SGST: one place of supply per payment. */
  get intraState(): boolean { return (this.receipt?.taxes ?? []).every(t => t.igst === 0); }

  get title(): string {
    if (this.taxed) return this.refund ? 'REFUND VOUCHER' : 'RECEIPT VOUCHER';
    // money given back without tax on it was headed "PAYMENT RECEIPT" (review N-FE-30 to N-FE-37)
    if (this.receipt?.kind === 'Refund') return 'REFUND RECEIPT';
    if (this.receipt?.kind === 'DepositRefund') return 'DEPOSIT REFUND';
    return this.receipt?.kind === 'Deposit' ? 'DEPOSIT RECEIPT' : 'PAYMENT RECEIPT';
  }
}
