import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnInit, Output, TemplateRef, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { BookingCancellation, CancellationPlan, CancellationsService } from 'src/app/shared/services/cancellations.service';
import { PaymentMode, PaymentsService } from 'src/app/shared/services/payments.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { apiErrorText, apiRefusalText } from 'src/app/shared/utils/api-error';
import { rupees } from 'src/app/shared/utils/format';
import { goToFirstMistake } from 'src/app/shared/utils/first-mistake';

/**
 * The cancellation card on a booking's payments page: the record if it was cancelled, otherwise (for events.cancel) a "Cancel
 * booking…" button. The dialog previews what the API will do (charge, refund, which document settles it), lets the person keep a
 * different share than the policy, and can record the refund at once (payments.refund): paid by a payment mode, or sent back
 * through the payment gateway from what the customer paid online. Everything else happens in the API.
 */
@Component({
  selector: 'app-cancel-booking',
  templateUrl: './cancel-booking.component.html',
  styleUrls: ['./cancel-booking.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class CancelBookingComponent implements OnInit {
  @Input({ required: true }) eventId!: number;

  /** The booking was cancelled: the page reloads its money. */
  @Output() cancelled = new EventEmitter<BookingCancellation>();

  perm = inject(PermissionService);
  private api = inject(CancellationsService);
  private payments = inject(PaymentsService);
  private modal = inject(ModalService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);

  record: BookingCancellation | null = null;
  plan: CancellationPlan | null = null;
  modes: PaymentMode[] = [];

  reason = '';
  /** The share kept; starts at the policy's figure. */
  percent: number | null = null;
  /** How the refund is given now: a payment mode, 'online' (back through the payment gateway), or null (later). */
  refundModeId: number | 'online' | null = null;
  previewing = false;
  /** Bumped by every preview request, so only the newest answer is shown (UI-4). */
  private previewSeq = 0;
  saving = false;
  error: string | null = null;

  ngOnInit(): void {
    this.loadRecord();
  }

  /** The booking's money changed on the page: what is left of the refund with it (CAN-01, CAN-02). */
  refresh(): void {
    if (this.record) { this.loadRecord(); }
  }

  private loadRecord(): void {
    this.api.record(this.eventId).subscribe({
      next: r => { this.record = r; this.cdr.markForCheck(); },
      error: () => this.cdr.markForCheck(),   // a card already on screen stays
    });
  }

  open(dialog: TemplateRef<unknown>): void {
    this.error = null;
    this.tried = false;
    this.reason = '';
    this.refundModeId = null;
    this.plan = null;
    this.previewing = true;
    const seq = ++this.previewSeq;
    if (this.perm.has('payments.refund') && !this.modes.length) {
      this.payments.modes().subscribe(m => { this.modes = m.filter(x => x.isActive); this.cdr.markForCheck(); });
    }
    this.api.preview(this.eventId).subscribe({
      next: p => {
        if (seq !== this.previewSeq) return;
        this.plan = p;
        this.percent = p.chargePercent;
        this.previewing = false;
        this.cdr.markForCheck();
      },
      error: (e: HttpErrorResponse) => { if (seq !== this.previewSeq) return; this.previewing = false; this.error = this.text(e); this.cdr.markForCheck(); },
    });
    this.modal.open(dialog, { size: 'lg', watchInputs: true });
  }

  /** The figures again for another share kept (the API works them out). */
  repreview(): void {
    if (this.percent == null || this.percent < 0 || this.percent > 100) return;
    const seq = ++this.previewSeq;
    this.previewing = true;
    this.error = null;
    this.api.preview(this.eventId, this.percent).subscribe({
      next: p => { if (seq !== this.previewSeq) return; this.plan = p; this.previewing = false; this.cdr.markForCheck(); },
      error: (e: HttpErrorResponse) => { if (seq !== this.previewSeq) return; this.previewing = false; this.error = this.text(e); this.cdr.markForCheck(); },
    });
  }

  /**
   * The share typed is not the one the figures on screen were worked out for. Confirming then cancelled with a refund nobody saw,
   * and an online refund cannot be taken back (review UI-4, 10 Dec 2026), so Cancel asks for the new figures first, and the old
   * ones are not shown meanwhile, nor for an empty box (CAN-04, 1 Jan 2027).
   */
  get stale(): boolean {
    return !!this.plan && (this.percent == null || Number(this.percent) !== Number(this.plan.chargePercent));
  }

  get overridden(): boolean {
    return this.plan?.policyPercent != null && this.percent != null && Number(this.percent) !== Number(this.plan.policyPercent);
  }

  /** The button was pressed: from then on a field left wrong says why. */
  tried = false;
  get reasonWrong(): boolean { return this.tried && !this.reason.trim(); }
  get percentWrong(): boolean { return this.percent == null ? this.tried : this.percent < 0 || this.percent > 100; }

  confirm(): void {
    this.error = null;
    this.tried = true;
    if (this.reasonWrong || this.percentWrong) { goToFirstMistake(); return; }
    if (this.previewing || this.stale) { this.error = 'The figures are being worked out again for that share. Check them, then cancel.'; this.repreview(); return; }
    this.saving = true;
    const online = this.refundModeId === 'online';
    this.api.cancel(this.eventId, {
      reason: this.reason.trim(), chargePercent: Number(this.percent),
      refundModeId: online ? null : this.refundModeId as number | null, refundOnline: online,
    }).subscribe({
      next: r => {
        this.saving = false;
        this.record = r;
        this.modal.dismissAll();
        if (online && r.refundedOnline) {
          this.toast.success('Booking cancelled', `${rupees(r.refundedOnline)} sent back through the payment gateway; ${rupees(r.chargeAmount)} kept.`);
        } else {
          this.toast.success('Booking cancelled', r.refundDue > 0
            ? `${rupees(r.refundDue)} ${r.refundLeft > 0 ? 'to refund' : 'refunded'}; ${rupees(r.chargeAmount)} kept.`
            : `${rupees(r.chargeAmount)} kept.`);
        }
        // The booking is cancelled either way; what the gateway did not send back is still to be refunded.
        if (r.onlineRefundProblem) {
          this.toast.warning('Refund not fully sent', r.onlineRefundProblem, 12000);
        }
        this.cancelled.emit(r);
      },
      error: (e: HttpErrorResponse) => { this.saving = false; this.error = this.text(e); this.cdr.markForCheck(); },
    });
  }

  private text(e: HttpErrorResponse): string {
    const said = apiRefusalText(e);
    if (said) return said;
    if (e.status === 404) return 'This booking cannot be found, or you cannot see it.';
    if (e.status === 403) return 'You are not allowed to cancel bookings.';
    return apiErrorText(e, 'The booking was not cancelled. Please try again.');
  }
}
