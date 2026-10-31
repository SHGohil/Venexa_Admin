import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { BillingService, InvoiceDetail } from 'src/app/shared/services/billing.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';

/** An issued invoice laid out as a document, for printing or saving as a PDF. Cancelling is the only change allowed. */
@Component({
  selector: 'app-invoice-view',
  templateUrl: './invoice-view.component.html',
  styleUrls: ['./invoice-view.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class InvoiceViewComponent implements OnInit {
  invoice: InvoiceDetail | null = null;
  loading = true;
  failed = false;
  working = false;

  constructor(
    private route: ActivatedRoute,
    private billing: BillingService,
    private toast: ToastService,
    private cdr: ChangeDetectorRef,
    public perm: PermissionService,
  ) {}

  ngOnInit(): void {
    this.load();
  }

  private load(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.billing.invoice(id).subscribe({
      next: invoice => { this.invoice = invoice; this.loading = false; this.cdr.markForCheck(); },
      error: () => { this.failed = true; this.loading = false; this.cdr.markForCheck(); },
    });
  }

  print(): void {
    window.print();
  }

  amount(index: number): number {
    const line = this.invoice!.lines[index];
    return line.taxable + line.cgst + line.sgst + line.igst;
  }

  cancel(): void {
    Swal.fire({
      icon: 'warning',
      title: `Cancel ${this.invoice!.number}?`,
      text: 'The number stays on record as cancelled. Tell us why, then issue a corrected invoice from the quote.',
      input: 'text',
      inputPlaceholder: 'Reason for cancelling',
      inputAttributes: { maxlength: '500' },
      showCancelButton: true,
      confirmButtonText: 'Cancel invoice',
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
