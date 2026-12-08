import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { BillingService, InvoiceRow } from 'src/app/shared/services/billing.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { EventLedger, PaymentKind, PaymentMode, PaymentRow, PaymentsService } from 'src/app/shared/services/payments.service';
import { PortalLinkRow, PortalLinkSent, PortalLogRow, PortalService, portalActionText } from 'src/app/shared/services/portal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';
import { RequestId } from 'src/app/shared/utils/request-id';

const KIND_LABELS: Record<PaymentKind, string> = {
  Payment: 'Payment received',
  Deposit: 'Security deposit received',
  Refund: 'Refund given',
  DepositRefund: 'Security deposit returned',
};

/** Money for one event: what is owed, what came in, the instalment plan, and every entry with its receipt. */
import { ClientPage } from 'src/app/shared/components/pager/pager.component';
@Component({
  selector: 'app-payment-ledger',
  templateUrl: './payment-ledger.component.html',
  styleUrls: ['./payment-ledger.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class PaymentLedgerComponent implements OnInit {
  /** Page of the payments on screen (rows per page is chosen under the list). */
  pg = new ClientPage();
  ledger: EventLedger | null = null;
  modes: PaymentMode[] = [];
  invoices: InvoiceRow[] = [];
  loading = true;
  failed = false;
  saving = false;
  links: PortalLinkRow[] = [];
  linksFailed = false;

  /** The link whose activity is open in the dialog, what was done through it, and how loading it went. */
  activityLink: PortalLinkRow | null = null;
  activity: PortalLogRow[] = [];
  activityState: 'loading' | 'ready' | 'failed' = 'loading';
  apg = new ClientPage();
  readonly actionText = portalActionText;
  newLink: { url: string; expiresAt: string; sentBy?: string } | null = null;
  linkBusy = false;

  private readonly fb = inject(FormBuilder);
  private eventId = 0;

  readonly form = this.fb.group({
    kind: ['Payment' as PaymentKind, Validators.required],
    amount: [null as number | null, [Validators.required, Validators.min(0.01)]],
    receivedOn: [''],
    paymentModeId: [null as number | null, Validators.required],
    invoiceId: [null as number | null],
    reference: ['', Validators.maxLength(100)],
    notes: ['', Validators.maxLength(500)],
  });

  readonly steps = new FormArray<FormGroup>([]);

  /** Idempotency key of the record dialog (F8): made when it opens, sent with every Save, renewed after a success. */
  readonly recordRequest = new RequestId();

  constructor(
    private route: ActivatedRoute,
    private payments: PaymentsService,
    private portal: PortalService,
    private billing: BillingService,
    private modal: ModalService,
    private toast: ToastService,
    private cdr: ChangeDetectorRef,
    public perm: PermissionService,
  ) {}

  ngOnInit(): void {
    this.eventId = Number(this.route.snapshot.paramMap.get('id'));
    if (this.perm.has('payments.record')) {
      this.payments.modes().subscribe({ next: m => { this.modes = m; this.cdr.markForCheck(); } });
    }
    if (this.perm.has('invoices.view')) {
      this.billing.invoicesForEvent(this.eventId).subscribe({ next: i => { this.invoices = i.filter(x => x.status === 'Issued'); this.cdr.markForCheck(); } });
    }
    this.loadLinks();
    this.load();
  }

  // ---- customer link ----------------------------------------------------------------------------

  /** The booking was cancelled: its money and customer links changed, so show them as they are now. */
  onCancelled(): void {
    this.load();
    this.loadLinks();
  }

  private loadLinks(): void {
    if (!this.perm.has('portal.manage')) { return; }
    this.portal.links(this.eventId, true).subscribe({
      next: l => { this.links = l; this.linksFailed = false; this.cdr.markForCheck(); },
      // Said on the card (not the global pop-up, which also fired when the booking itself could not be opened: F8).
      error: () => { this.links = []; this.linksFailed = true; this.cdr.markForCheck(); },
    });
  }

  createLink(): void {
    this.linkBusy = true;
    this.portal.createLink(this.eventId, 30).subscribe({
      next: r => {
        this.linkBusy = false;
        // The secret is shown once; only its hash is kept on the server.
        this.newLink = { url: `${window.location.origin}${window.location.pathname}#/portal/${r.token}`, expiresAt: r.expiresAt };
        this.loadLinks();
        this.cdr.markForCheck();
      },
      error: error => { this.linkBusy = false; this.showError(error); },
    });
  }

  /** A link was sent to the customer: list it, and show its address once as for a new link. */
  onLinkSent(sent: PortalLinkSent): void {
    const by = sent.channel === 'whatsapp' ? `WhatsApp to ${sent.sentTo}` : `email to ${sent.sentTo}`;
    this.newLink = { url: sent.url, expiresAt: sent.expiresAt, sentBy: sent.status === 'Failed' ? undefined : by };
    this.loadLinks();
    this.cdr.markForCheck();
  }

  /** Opens what the customer did through one link: when they opened the page, accepted, downloaded, started a payment. */
  openActivity(link: PortalLinkRow, dialog: any): void {
    this.activityLink = link;
    this.activity = [];
    this.activityState = 'loading';
    this.apg.reset();
    this.modal.open(dialog, { size: 'lg' });
    this.portal.linkLog(link.portalLinkId).subscribe({
      next: rows => { this.activity = rows; this.activityState = 'ready'; this.cdr.markForCheck(); },
      error: () => { this.activityState = 'failed'; this.cdr.markForCheck(); },
    });
  }

  revokeLink(id: number): void {
    Swal.fire({ title: 'Switch this link off?', text: 'The customer will no longer be able to open it.', icon: 'warning', showCancelButton: true, confirmButtonText: 'Switch off', cancelButtonText: 'Keep it on', customClass: { confirmButton: 'ui-swal-danger' } }).then(r => {
      if (!r.isConfirmed) { return; }
      this.portal.revoke(id).subscribe({ next: () => { this.toast.success('Done', 'The link is switched off.'); this.loadLinks(); }, error: e => this.showError(e) });
    });
  }

  copyLink(): void {
    if (this.newLink) { navigator.clipboard?.writeText(this.newLink.url).then(() => this.toast.success('Copied', 'Send it to the customer.'), () => {}); }
  }

  private load(): void {
    this.payments.ledger(this.eventId, true).subscribe({
      next: ledger => { this.ledger = ledger; this.loading = false; this.cdr.markForCheck(); },
      error: () => { this.failed = true; this.loading = false; this.cdr.markForCheck(); },
    });
  }

  kindLabel(kind: PaymentKind): string {
    return KIND_LABELS[kind];
  }

  get kinds(): { value: PaymentKind; label: string }[] {
    const list: { value: PaymentKind; label: string }[] = [
      { value: 'Payment', label: KIND_LABELS.Payment }, { value: 'Deposit', label: KIND_LABELS.Deposit },
    ];
    if (this.perm.has('payments.refund')) {
      list.push({ value: 'Refund', label: KIND_LABELS.Refund }, { value: 'DepositRefund', label: KIND_LABELS.DepositRefund });
    }
    return list;
  }

  /** Money going out is shown with a minus sign. */
  signed(row: PaymentRow): number {
    return row.kind === 'Refund' || row.kind === 'DepositRefund' ? -row.amount : row.amount;
  }

  tagClass(status: string): string {
    return status === 'Overdue' ? 'pl-bad' : status === 'Paid' ? 'pl-good' : 'pl-mid';
  }

  // ---- record -----------------------------------------------------------------------------------

  openRecord(dialog, kind: PaymentKind = 'Payment'): void {
    this.recordRequest.renew();   // a new entry: a new key
    this.form.reset({
      kind, amount: kind === 'Payment' && this.ledger && this.ledger.balance > 0 ? this.ledger.balance : null,
      receivedOn: '', paymentModeId: null, invoiceId: null, reference: '', notes: '',
    });
    this.modal.open(dialog, { size: 'md', watchInputs: true });
  }

  saveRecord(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    this.saving = true;
    this.payments.record({
      eventsId: this.eventId, kind: v.kind!, amount: Number(v.amount), paymentModeId: Number(v.paymentModeId),
      invoiceId: v.kind === 'Payment' && v.invoiceId ? Number(v.invoiceId) : null,
      receivedOn: v.receivedOn || null, reference: v.reference || null, notes: v.notes || null,
      requestId: this.recordRequest.value,   // the same on a retry of this form, so a lost answer never makes a second receipt
    }).subscribe({
      next: row => {
        this.recordRequest.renew();
        this.saving = false;
        this.modal.dismissAll();
        this.toast.success('Recorded', row.receiptNumber ? `Receipt ${row.receiptNumber}` : 'Entry saved.');
        this.load();
      },
      error: error => { this.saving = false; this.showError(error); },
    });
  }

  // ---- reverse ----------------------------------------------------------------------------------

  reverse(row: PaymentRow): void {
    Swal.fire({
      icon: 'warning',
      title: 'Reverse this entry?',
      text: `${this.kindLabel(row.kind)} of ₹${row.amount.toFixed(2)}. It stays on record, marked reversed, and stops counting.`,
      input: 'text',
      inputPlaceholder: 'Reason',
      inputAttributes: { maxlength: '500' },
      showCancelButton: true,
      confirmButtonText: 'Reverse entry',
      customClass: { confirmButton: 'ui-swal-danger' },   // destructive (Phase 08.1, I9)
      inputValidator: value => (value && value.trim() ? null : 'A reason is required.'),
    }).then(answer => {
      if (!answer.isConfirmed) { return; }
      this.payments.reverse(row.paymentId, String(answer.value).trim()).subscribe({
        next: () => { this.toast.success('Reversed', 'The entry no longer counts.'); this.load(); },
        error: error => this.showError(error),
      });
    });
  }

  // ---- instalment plan --------------------------------------------------------------------------

  newStep(label = '', amount: number | null = null, dueDate = ''): FormGroup {
    return this.fb.group({
      label: [label, [Validators.required, Validators.maxLength(100)]],
      amount: [amount, [Validators.required, Validators.min(0.01)]],
      dueDate: [dueDate, Validators.required],
    });
  }

  get plannedTotal(): number {
    return this.steps.controls.reduce((sum, c) => sum + (Number(c.value.amount) || 0), 0);
  }

  openPlan(dialog): void {
    this.steps.clear();
    for (const step of this.ledger?.plan ?? []) {
      this.steps.push(this.newStep(step.label, step.amount, step.dueDate.slice(0, 10)));
    }
    if (!this.steps.length) {
      this.steps.push(this.newStep('Advance'));
      this.steps.push(this.newStep('Final payment'));
    }
    this.modal.open(dialog, { size: 'lg', watchInputs: true });
  }

  addStep(): void {
    this.steps.push(this.newStep());
  }

  removeStep(index: number): void {
    this.steps.removeAt(index);
  }

  savePlan(): void {
    if (this.steps.invalid) {
      this.steps.markAllAsTouched();
      return;
    }
    this.saving = true;
    this.payments.savePlan(this.eventId, this.steps.controls.map(c => ({
      label: String(c.value.label).trim(), amount: Number(c.value.amount), dueDate: c.value.dueDate,
    }))).subscribe({
      next: ledger => { this.saving = false; this.ledger = ledger; this.modal.dismissAll(); this.toast.success('Saved', 'Instalment plan updated.'); this.cdr.markForCheck(); },
      error: error => { this.saving = false; this.showError(error); },
    });
  }

  private showError(error: any): void {
    const text = typeof error?.error === 'string' ? error.error : error?.error?.errors ? Object.values(error.error.errors).flat().join(' ') : 'Please check the details.';
    Swal.fire({ icon: 'error', title: 'Could not save', text: String(text) });
    this.cdr.markForCheck();
  }
}
