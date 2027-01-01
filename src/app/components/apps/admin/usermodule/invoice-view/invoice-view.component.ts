import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { BillingService, InvoiceDetail } from 'src/app/shared/services/billing.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { EventLedger, PaymentsService } from 'src/app/shared/services/payments.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';
import { pageError } from 'src/app/shared/utils/page-error';

/** An issued invoice laid out as a document, for printing or saving as a PDF. Cancelling is the only change allowed. */
@Component({
  selector: 'app-invoice-view',
  templateUrl: './invoice-view.component.html',
  styleUrls: ['./invoice-view.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class InvoiceViewComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private billing = inject(BillingService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);
  perm = inject(PermissionService);

  invoice: InvoiceDetail | null = null;
  loading = true;
  failed = '';
  working = false;
  /**
   * The booking's money (Phase 08.1, review I11): the booking-level ledger, not a settlement of this invoice. Payments are
   * recorded against the booking (optionally naming an invoice), and a booking can have more than one invoice, so the page says so.
   */
  bookingLedger: EventLedger | null = null;
  bookingLedgerFailed = false;
  /** The IRP's signed QR code, printed on a registered invoice (Rule 48(4)). */
  qrUrl: string | null = null;

  private readonly payments = inject(PaymentsService);

  ngOnInit(): void {
    this.load();
  }

  ngOnDestroy(): void {
    if (this.qrUrl) { URL.revokeObjectURL(this.qrUrl); }
  }

  /** Try again when the invoice could not be opened. */
  retry(): void {
    this.loading = true;
    this.failed = '';
    this.load();
  }

  reload(): void {
    this.load();
  }

  private load(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.billing.invoice(id).subscribe({
      next: invoice => { this.invoice = invoice; this.loading = false; this.loadBookingLedger(); this.loadQr(); this.cdr.markForCheck(); },
      error: e => { this.failed = pageError(e, 'It may have been deleted, or you may not be allowed to see it.'); this.loading = false; this.cdr.markForCheck(); },
    });
  }

  private loadQr(): void {
    if (!this.invoice?.irn || this.qrUrl) { return; }
    this.billing.irnQr('Invoices', this.invoice.invoiceId).subscribe({
      next: blob => { this.qrUrl = URL.createObjectURL(blob); this.cdr.markForCheck(); },
      error: () => { this.qrUrl = null; },
    });
  }

  /** Only for people who may see payments (the endpoint's own permission). */
  private loadBookingLedger(): void {
    if (!this.invoice || !this.perm.has('payments.view')) { return; }
    this.bookingLedgerFailed = false;
    this.payments.ledger(this.invoice.eventsId, true).subscribe({
      next: l => { this.bookingLedger = l; this.cdr.markForCheck(); },
      error: () => { this.bookingLedger = null; this.bookingLedgerFailed = true; this.cdr.markForCheck(); },
    });
  }

  print(): void {
    window.print();
  }

  amount(index: number): number {
    const line = this.invoice!.lines[index];
    return line.taxable + line.cgst + line.sgst + line.igst;
  }

  /** What to do next, as it really works: an accepted quote is locked, so wrong figures need a new one (INV-02, 1 Jan 2027). */
  private get afterCancelling(): string {
    return this.invoice!.quoteId
      ? 'If the figures are wrong, make a new quote with the right ones, have it accepted and invoice that one: an accepted quote cannot be changed. '
        + 'If only the due date is wrong, issue the invoice again from the same quote.'
      : 'To bill the extra plates again, record the final guest count again on the booking.';
  }

  cancel(): void {
    Swal.fire({
      icon: 'warning',
      titleText: `Cancel ${this.invoice!.number}?`,
      text: 'The number stays on record as cancelled. ' + this.afterCancelling
        + (this.invoice!.irn ? ' Cancel its IRN on the IRP too: the IRP allows it only within 24 hours of registering.' : ''),
      input: 'text',
      inputLabel: 'Reason for cancelling',
      inputAttributes: { maxlength: '500' },
      showCancelButton: true,
      confirmButtonText: 'Cancel invoice',
      customClass: { confirmButton: 'ui-swal-danger' },   // destructive (Phase 08.1, I9)
      cancelButtonText: 'Keep it',
      inputValidator: value => (value && value.trim() ? null : 'A reason is required.'),
    }).then(answer => {
      if (!answer.isConfirmed) { return; }
      this.working = true;
      this.billing.cancelInvoice(this.invoice!.invoiceId, String(answer.value).trim()).subscribe({
        next: () => { this.working = false; this.toast.success('Cancelled', 'The invoice was cancelled.'); this.load(); },
        error: () => { this.working = false; this.cdr.markForCheck(); },
      });
    });
  }
}
