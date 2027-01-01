import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, ViewChild, inject } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { BillingService, InvoiceRow } from 'src/app/shared/services/billing.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { EventLedger, GatewayRefundStatus, PaymentKind, PaymentMode, PaymentRow, PaymentsService, TdsSection } from 'src/app/shared/services/payments.service';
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

const GATEWAY_REFUND_LABELS: Record<GatewayRefundStatus, string> = {
  Requested: 'waiting for the gateway',
  Pending: 'on its way back',
  Processed: 'back with the customer',
  Failed: 'not made',
};

/** Money for one event: what is owed, what came in, the instalment plan, and every entry with its receipt. */
import { ClientPage } from 'src/app/shared/components/pager/pager.component';
import { apiErrorText } from 'src/app/shared/utils/api-error';
import { rupees, sumRupees } from 'src/app/shared/utils/format';
import { pageError } from 'src/app/shared/utils/page-error';
import { CancelBookingComponent } from '../cancel-booking/cancel-booking.component';
import { isWrong, notBlank, notZero, onlyWhen, recheck } from 'src/app/shared/validators/related-fields';
import { goToFirstMistake } from 'src/app/shared/utils/first-mistake';
import { localDay } from 'src/app/shared/utils/local-day';
import { dueDayWarning, firstMoneyDay, receivedDay, receivedDayDoubt } from 'src/app/shared/utils/payment-day';
import { putCursor } from 'src/app/shared/utils/put-cursor';

/** TDS applies to a payment received with the box ticked. */
const takesTds = (v: { kind?: string | null; tds?: boolean | null }): boolean => v.kind === 'Payment' && !!v.tds;

@Component({
  selector: 'app-payment-ledger',
  templateUrl: './payment-ledger.component.html',
  styleUrls: ['./payment-ledger.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class PaymentLedgerComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private payments = inject(PaymentsService);
  private portal = inject(PortalService);
  private billing = inject(BillingService);
  private modal = inject(ModalService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);
  perm = inject(PermissionService);

  /** Page of the payments on screen (rows per page is chosen under the list). */
  pg = new ClientPage();
  ledger: EventLedger | null = null;
  modes: PaymentMode[] = [];
  invoices: InvoiceRow[] = [];
  loading = true;
  failed = '';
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
  readonly wrong = isWrong;
  private eventId = 0;

  /** Sections customers deduct TDS under (from the API), for the record dialog. */
  tdsSections: TdsSection[] = [];

  readonly form = this.fb.group({
    kind: ['Payment' as PaymentKind, Validators.required],
    // 0 is allowed only with TDS (a TDS-only entry)
    amount: [null as number | null, [Validators.required, Validators.min(0), onlyWhen(v => !takesTds(v), notZero)]],
    receivedOn: ['', receivedDay],
    paymentModeId: [null as number | null, Validators.required],
    invoiceId: [null as number | null],
    reference: ['', Validators.maxLength(100)],
    notes: ['', Validators.maxLength(500)],
    tds: [false],
    /** Index into tdsSections: 194C appears twice, with two rates. */
    tdsSection: [null as number | null, onlyWhen(takesTds, Validators.required)],
    tdsAmount: [null as number | null, onlyWhen(takesTds, Validators.required, Validators.min(0), notZero)],
    tdsTan: ['', Validators.pattern(/^$|^[A-Za-z]{4}\d{5}[A-Za-z]$/)],
    aboveDueReason: ['', onlyWhen(v => this.aboveDue(v), notBlank)],
  });

  /** The payment whose TDS certificate (Form 16A) is being entered. */
  certRow: PaymentRow | null = null;
  readonly certForm = this.fb.group({
    number: ['', [Validators.required, Validators.maxLength(40)]],
    date: ['', Validators.required],
    tan: ['', Validators.pattern(/^$|^[A-Za-z]{4}\d{5}[A-Za-z]$/)],
  });

  readonly steps = new FormArray<FormGroup>([]);

  /** Idempotency key of the record dialog (F8): made when it opens, sent with every Save, renewed after a success. */
  readonly recordRequest = new RequestId();

  /** The online payment being refunded through the gateway, and its dialog's form and key (one key per opening, as above). */
  refundRow: PaymentRow | null = null;
  readonly refundForm = this.fb.group({
    amount: [null as number | null, [Validators.required, Validators.min(0.01)]],
    notes: ['', Validators.maxLength(500)],
    aboveDueReason: ['', onlyWhen(v => this.onlineAboveDue(v.amount), notBlank)],
  });
  readonly refundRequest = new RequestId();

  ngOnInit(): void {
    this.eventId = Number(this.route.snapshot.paramMap.get('id'));
    recheck(this.form, ['kind', 'tds'], ['amount', 'tdsSection', 'tdsAmount']);
    recheck(this.form, ['kind', 'amount'], ['aboveDueReason']);
    recheck(this.refundForm, ['amount'], ['aboveDueReason']);
    this.loadAll();
  }

  /** Try again when the booking's money could not be opened: its links, invoices and payment modes failed with it. */
  retry(): void {
    this.loading = true;
    this.failed = '';
    this.loadAll();
  }

  private loadAll(): void {
    if (this.perm.has('payments.record')) {
      this.payments.modes().subscribe({ next: m => { this.modes = m; this.cdr.markForCheck(); } });
      this.payments.tdsSections().subscribe({ next: s => { this.tdsSections = s; this.cdr.markForCheck(); } });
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

  /** The Cancelled card: it says what is left of the refund, so it follows the entries beside it (CAN-01, CAN-02). */
  @ViewChild(CancelBookingComponent) private cancelCard?: CancelBookingComponent;

  // ---- refund of a cancelled booking (the answer to CAN-01, 1 Jan 2027: warn, then allow with a reason) ---------------------------

  /** A refund of more than is left of a cancelled booking's refund due. */
  aboveDue(v: { kind?: string | null; amount?: number | null }): boolean {
    const refund = this.ledger?.cancellationRefund;
    return !!refund && v.kind === 'Refund' && Number(v.amount) > refund.left;
  }

  onlineAboveDue(amount: number | null): boolean {
    return this.refundRow?.kind === 'Payment' && this.aboveDue({ kind: 'Refund', amount });
  }

  get refundSoFar(): string {
    const r = this.ledger!.cancellationRefund!;
    return `This booking was cancelled. Refund due ${rupees(r.due)}, already refunded ${rupees(r.refunded)}, left ${rupees(r.left)}.`;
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
      next: ledger => { this.ledger = ledger; this.failed = ''; this.loading = false; this.cancelCard?.refresh(); this.cdr.markForCheck(); },
      error: e => {
        this.loading = false;
        // A refresh after a save that failed once replaced the whole page with "could not be opened" (review N-FE-16 to N-FE-29):
        // the figures already on screen stay, with a word that they may be out of date.
        if (this.ledger) {
          this.toast.error('Not refreshed', 'The figures could not be loaded again and may be out of date. Reload the page to try again.');
        } else {
          this.failed = pageError(e, 'It may not exist, or it is not one you may see.');
        }
        this.cdr.markForCheck();
      },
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

  /** The days the date box offers: two years back, up to today. */
  get firstDay(): string { return firstMoneyDay(); }
  get today(): string { return localDay(); }

  /** The early day the person has said is right, so a Save that failed does not ask again. */
  private sureOf = '';

  openRecord(dialog, kind: PaymentKind = 'Payment'): void {
    this.recordRequest.renew();   // a new entry: a new key
    this.sureOf = '';
    this.typed = false;
    this.form.reset({
      kind, amount: kind === 'Payment' && this.owed > 0 ? this.owed : null,
      receivedOn: '', paymentModeId: null, invoiceId: null, reference: '', notes: '',
      tds: false, tdsSection: null, tdsAmount: null, tdsTan: '', aboveDueReason: '',
    });
    this.modal.open(dialog, { size: 'md', watchInputs: true });
  }

  // ---- TDS --------------------------------------------------------------------------------------

  get withTds(): boolean {
    return takesTds(this.form.value);
  }

  /** What the customer is credited with: what arrived plus the TDS it deducted. */
  get credited(): number {
    return (Number(this.form.value.amount) || 0) + (this.withTds ? Number(this.form.value.tdsAmount) || 0 : 0);
  }

  /** The person typed the amount. Until then it is what the page fills in: what is still owed, less the TDS. */
  private typed = false;

  private get owed(): number { return Math.max(this.ledger?.balance ?? 0, 0); }

  /** The part of a payment that is deducted: the rate on its value before GST (CBDT circular 23/2017); 0 when there is nothing to suggest. */
  private get tdsShare(): number {
    const rate = this.withTds ? this.tdsSections[this.form.value.tdsSection ?? -1]?.rate : 0;
    return ((rate ?? 0) / 100) * (this.ledger?.taxableShare ?? 1);
  }

  /** The amount that arrived was typed, so it stays; the TDS is worked back from it. Rounded to the rupee, as deductors do. */
  amountTyped(): void {
    this.typed = true;
    const net = Number(this.form.value.amount) || 0, share = this.tdsShare;
    if (share > 0 && net > 0) { this.form.patchValue({ tdsAmount: Math.round((share * net) / (1 - share)) }); }
  }

  /**
   * The TDS box was ticked or a section was chosen. The balance that was filled in is not what arrived: the money and the TDS together are
   * what is owed. The TDS came on top of it, and Save was refused as more than is owed (PAY-02). Staff can change both figures.
   */
  suggestTds(): void {
    if (this.owed > 0 && Number(this.form.value.amount) === this.owed) { this.typed = false; }   // the whole balance, typed by hand
    if (this.typed || !this.owed) { this.amountTyped(); return; }
    if (this.tdsShare > 0) { this.form.patchValue({ tdsAmount: Math.round(this.tdsShare * this.owed) }); }
    this.takeTdsOff();
  }

  /** While the page fills the amount in, it is the rest of what is owed: also when the TDS is changed, or unticked. */
  takeTdsOff(): void {
    if (this.typed || !this.owed || this.form.value.kind !== 'Payment') { return; }
    const tds = this.withTds ? Number(this.form.value.tdsAmount) || 0 : 0;
    this.form.patchValue({ amount: Math.max(Math.round((this.owed - tds) * 100) / 100, 0) });
  }

  /**
   * Another kind of entry. The balance belongs to a payment only: left in the box for a deposit, one press on Save took the whole balance as
   * a deposit, which does not count as paid (PAY-03). An amount the person typed stays.
   */
  kindChanged(): void {
    const amount = this.form.controls.amount;
    if (this.typed && amount.value !== null) { return; }
    this.typed = false;
    amount.reset(this.form.value.kind === 'Payment' && this.owed > 0 ? this.owed : null);   // no "Enter an amount." for a box just emptied
    if (this.withTds) { this.suggestTds(); }
  }

  /** What is owed, to say beside the amount why it is less than that; 0 when it was typed, or nothing is taken off. */
  get splitOf(): number { return this.withTds && !this.typed && Number(this.form.value.tdsAmount) > 0 ? this.owed : 0; }

  openCertificate(row: PaymentRow, dialog: any): void {
    this.certRow = row;
    this.certForm.reset({ number: row.tdsCertificateNumber ?? '', date: (row.tdsCertificateDate ?? '').slice(0, 10), tan: row.tdsDeductorTan ?? '' });
    this.modal.open(dialog, { size: 'md', watchInputs: true });
  }

  saveCertificate(clear = false): void {
    if (!this.certRow) { return; }
    if (!clear && this.certForm.invalid) {
      this.certForm.markAllAsTouched();
      goToFirstMistake();
      return;
    }
    const v = this.certForm.getRawValue();
    this.saving = true;
    this.payments.saveTdsCertificate(this.certRow.paymentId, clear
      ? { number: null, date: null, deductorTan: null }
      : { number: (v.number ?? '').trim(), date: v.date || null, deductorTan: (v.tan ?? '').trim().toUpperCase() || null }).subscribe({
      next: () => {
        this.saving = false;
        this.modal.dismissAll();
        this.toast.success('Saved', clear ? 'The certificate is pending again.' : 'TDS certificate recorded.');
        this.load();
      },
      error: error => { this.saving = false; this.showError(error); },
    });
  }

  saveRecord(): void {
    // A TDS field filled in wrongly and then hidden (TDS unticked, or not a payment) kept the form invalid, so Save did nothing with
    // nothing on screen to say why (review N-FE-30). What is hidden is not sent, so it is cleared.
    if (!this.withTds) {
      this.form.patchValue({ tdsAmount: null, tdsTan: '' });
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      goToFirstMistake();
      return;
    }
    // An early day is mostly a year typed wrongly, which cannot be edited afterwards (PAY-01).
    const day = this.form.value.receivedOn ?? '', doubt = receivedDayDoubt(day, this.ledger?.bookedOn);
    if (doubt && day !== this.sureOf) {
      let sure = false;
      Swal.fire({
        icon: 'question', title: 'Is this the right date?', text: `${doubt} A saved entry cannot be edited, only reversed.`,
        showCancelButton: true, confirmButtonText: 'Yes, save it', cancelButtonText: 'Change the date', returnFocus: false,
        // Saved only once the question has fully closed: a quick save closed the window under it first, and the page stayed hidden from
        // screen readers (as in unsaved-changes.guard).
        didClose: () => {
          if (!sure) { putCursor('#plDate'); return; }
          this.sureOf = day;
          this.sendRecord();
        },
      }).then(answer => { sure = answer.isConfirmed; });
      return;
    }
    this.sendRecord();
  }

  private sendRecord(): void {
    const v = this.form.getRawValue();
    const section = this.withTds ? this.tdsSections[v.tdsSection ?? -1] : undefined;
    const tds = this.withTds ? Number(v.tdsAmount) || 0 : 0;
    this.saving = true;
    this.payments.record({
      eventsId: this.eventId, kind: v.kind!, amount: Number(v.amount), paymentModeId: Number(v.paymentModeId),
      invoiceId: v.kind === 'Payment' && v.invoiceId ? Number(v.invoiceId) : null,
      receivedOn: v.receivedOn || null, reference: v.reference || null, notes: v.notes || null,
      requestId: this.recordRequest.value,   // the same on a retry of this form, so a lost answer never makes a second receipt
      tdsAmount: tds > 0 ? tds : null,
      tdsSection: section?.code ?? null,
      tdsRate: section?.rate ?? null,
      tdsDeductorTan: this.withTds ? (v.tdsTan ?? '').trim().toUpperCase() || null : null,
      aboveDueReason: this.aboveDue(v) ? (v.aboveDueReason ?? '').trim() : null,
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

  // ---- refund through the payment gateway --------------------------------------------------------

  gatewayRefundLabel(status: GatewayRefundStatus): string {
    return GATEWAY_REFUND_LABELS[status];
  }

  /** What can still go back through the gateway from one online row: what it brought in, less its gateway refunds that count. */
  gatewayLeft(row: PaymentRow): number {
    const back = (this.ledger?.payments ?? [])
      .filter(r => r.refundOfPaymentId === row.paymentId && r.status === 'Recorded')
      .reduce((sum, r) => sum + r.amount, 0);
    return Math.max(Math.round((row.amount - back) * 100) / 100, 0);
  }

  /** Money that went back through the gateway (or may have) stays in the books: only one still waiting can be reversed. */
  canReverse(row: PaymentRow): boolean {
    return row.status === 'Recorded' && row.gatewayRefundStatus !== 'Pending' && row.gatewayRefundStatus !== 'Processed';
  }

  openGatewayRefund(row: PaymentRow, dialog: any): void {
    this.refundRow = row;
    this.refundRequest.renew();
    this.refundForm.reset({ amount: this.gatewayLeft(row) || null, notes: '', aboveDueReason: '' });
    this.modal.open(dialog, { size: 'md', watchInputs: true });
  }

  saveGatewayRefund(): void {
    if (!this.refundRow) { return; }
    if (this.refundForm.invalid) {
      this.refundForm.markAllAsTouched();
      goToFirstMistake();
      return;
    }
    const v = this.refundForm.getRawValue();
    this.saving = true;
    this.payments.gatewayRefund(this.refundRow.paymentId, {
      amount: Number(v.amount), notes: (v.notes ?? '').trim() || null,
      aboveDueReason: this.onlineAboveDue(v.amount) ? (v.aboveDueReason ?? '').trim() : null,
      requestId: this.refundRequest.value,   // the same on a retry of this form, so a lost answer never sends the money twice
    }).subscribe({
      next: row => {
        this.refundRequest.renew();
        this.saving = false;
        // A repeat of a request the gateway refused answers with that refused row (review UI-1, 10 Dec 2026): it is not a success.
        if (row.status === 'Reversed' || row.gatewayRefundStatus === 'Failed') {
          Swal.fire({ icon: 'error', title: 'Refund not made', text: row.reverseReason || 'The payment gateway refused this refund. No money was sent.' });
          this.load();
          return;
        }
        this.modal.dismissAll();
        if (row.gatewayRefundStatus === 'Requested') {
          Swal.fire({
            icon: 'info',
            title: 'Waiting for the payment gateway',
            text: 'The gateway did not answer in time. The refund is recorded and counts; it updates on its own when the gateway reports. '
              + 'If it still says waiting tomorrow, look for it in the gateway\'s dashboard.',
          });
        } else {
          this.toast.success('Refund sent', row.gatewayRefundStatus === 'Processed'
            ? 'The money is back with the customer.'
            : 'The gateway accepted it. The customer\'s bank usually takes a few working days.');
        }
        this.load();
      },
      error: error => {
        this.saving = false;
        // A refusal (4xx) is an answer: the server kept that request as refused, so Send again must be a new request, or it would only
        // get the refused one back. A lost answer (no status) or a server fault keeps the key, so a retry can never send the money twice.
        if (error?.status >= 400 && error.status < 500) {
          this.refundRequest.renew();
        }
        Swal.fire({ icon: 'error', title: 'Refund not made', text: String(apiErrorText(error, 'Please check the amount.')) });
        this.load();   // a refusal is kept on record, reversed, with the gateway's reason
      },
    });
  }

  // ---- reverse ----------------------------------------------------------------------------------

  reverse(row: PaymentRow): void {
    Swal.fire({
      icon: 'warning',
      title: 'Reverse this entry?',
      text: `${this.kindLabel(row.kind)} of ${rupees(row.amount)}. It stays on record, marked reversed, and stops counting.`,
      input: 'text',
      inputLabel: 'Reason for reversing',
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

  newStep(label = '', amount: number | null = null, dueDate = '', paid = false): FormGroup {
    return this.fb.group({
      label: [label, [Validators.required, Validators.maxLength(100)]],
      amount: [amount, [Validators.required, Validators.min(0.01)]],
      dueDate: [dueDate, Validators.required],
      paid: [paid],   // covered by the money received when the window opened; not sent
    });
  }

  /** The yellow warning under a due date in the past or after the event (PAY-04). Not for a saved day of an instalment that is paid: every advance is one. */
  dueWarning(step: FormGroup): { year: string; text: string } | null {
    const due = step.get('dueDate')!;
    return step.value.paid && due.pristine ? null : dueDayWarning(due.value, this.ledger?.eventDate);
  }

  get plannedTotal(): number {
    return sumRupees(this.steps.controls.map(c => Number(c.value.amount) || 0));
  }

  openPlan(dialog): void {
    this.steps.clear();
    for (const step of this.ledger?.plan ?? []) {
      this.steps.push(this.newStep(step.label, step.amount, step.dueDate.slice(0, 10), step.state === 'Paid'));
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
      this.steps.markAllAsTouched();   // each field left wrong says why (the new plan opens with two blank rows, review N-FE-8)
      goToFirstMistake();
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
    const text = apiErrorText(error, 'Please check the details.');
    Swal.fire({ icon: 'error', title: 'Could not save', text: String(text) });
    this.cdr.markForCheck();
  }
}
