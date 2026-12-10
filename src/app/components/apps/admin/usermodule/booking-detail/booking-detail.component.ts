import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, TemplateRef, ViewChild, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Subscription, catchError, of } from 'rxjs';
import { CalenderService, EditRule } from 'src/app/shared/services/calender.service';
import { PaymentsService, EventLedger } from 'src/app/shared/services/payments.service';
import { BillingService, InvoiceRow } from 'src/app/shared/services/billing.service';
import { BookingHistoryRow, BookingHistoryService } from 'src/app/shared/services/booking-history.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { EventVendorCostsComponent } from '../event-vendor-costs/event-vendor-costs.component';
import { mayRecordFinalCount } from '../event-final-count/event-final-count.component';

/**
 * One booking on one page (Phase 07): what it is, where it stands, its money, follow-ups and history, and the actions the person
 * may take. Everything comes from existing endpoints, each asked only when the person holds its permission; nothing is worked out
 * here. Changes go through the existing pieces: the shared edit dialog, Move, Cancel, the hold panel and the follow-ups panel.
 */
@Component({
  selector: 'app-booking-detail',
  templateUrl: './booking-detail.component.html',
  styleUrls: ['./booking-detail.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class BookingDetailComponent implements OnInit, OnDestroy {
  readonly perm = inject(PermissionService);
  private readonly route = inject(ActivatedRoute);
  private readonly calendar = inject(CalenderService);
  private readonly payments = inject(PaymentsService);
  private readonly billing = inject(BillingService);
  private readonly history = inject(BookingHistoryService);
  private readonly modal = inject(ModalService);
  private readonly cdr = inject(ChangeDetectorRef);

  id = 0;
  event: any = null;
  loading = true;
  failed: 'missing' | 'error' | null = null;
  rule: EditRule | null = null;
  ledger: EventLedger | null = null;
  ledgerFailed = false;
  invoices: InvoiceRow[] | null = null;
  /** The margin there reads the booking's invoices, so a final count's extra invoice changes it. */
  @ViewChild(EventVendorCostsComponent) private vendorCosts?: EventVendorCostsComponent;
  activity: BookingHistoryRow[] | null = null;
  activityFailed = false;
  private sub?: Subscription;

  ngOnInit(): void {
    this.sub = this.route.paramMap.subscribe(p => {
      this.id = Number(p.get('id'));
      this.load();
    });
  }

  ngOnDestroy(): void { this.sub?.unsubscribe(); }

  load(): void {
    if (!Number.isInteger(this.id) || this.id <= 0) { this.loading = false; this.failed = 'missing'; return; }
    this.loading = true;
    this.failed = null;
    this.history.booking(this.id).subscribe({
      next: (e: any) => {
        this.event = e;
        this.venueIds = (e?.venuelist ?? []).map((v: any) => v.venueId);
        this.timeIds = (e?.eventTimeIdslist ?? []).map((t: any) => t.eventTimeId);
        this.day = String(e?.eventDate ?? '').slice(0, 10);
        this.loading = false;
        this.loadRest();
      },
      error: err => {
        this.loading = false;
        this.event = null;
        this.failed = err?.status === 404 || err?.status === 403 ? 'missing' : 'error';
      },
    });
  }

  private loadRest(): void {
    this.calendar.editRule(this.id).pipe(catchError(() => of(null))).subscribe(r => { this.rule = r; this.cdr.markForCheck(); });
    this.activityFailed = false;
    this.history.forEvent(this.id).subscribe({
      next: rows => { this.activity = rows; this.cdr.markForCheck(); },
      error: () => { this.activity = []; this.activityFailed = true; this.cdr.markForCheck(); },
    });
    if (this.perm.has('payments.view')) {
      this.ledgerFailed = false;
      this.payments.ledger(this.id, true).subscribe({
        next: l => { this.ledger = l; this.cdr.markForCheck(); },
        error: () => { this.ledger = null; this.ledgerFailed = true; this.cdr.markForCheck(); },
      });
    }
    if (this.perm.has('invoices.view')) {
      this.billing.invoicesForEvent(this.id).pipe(catchError(() => of(null))).subscribe(rows => { this.invoices = rows; this.cdr.markForCheck(); });
    }
  }

  /** A final count may have issued an extra invoice: the invoices and the money owed are read again. */
  countRecorded(): void {
    this.loadRest();
    this.vendorCosts?.load();
  }

  /** The shared booking dialog: the same one the Calendar and the Daily Report open. */
  edit(content: TemplateRef<unknown>): void {
    this.modal.open(content, { size: 'lg' });
  }

  onSaved(): void {
    this.modal.dismissAll();
    this.load();
  }

  // ---- view helpers (no business rules: the status and every figure are the API's)
  get canRecordFinalCount(): boolean { return mayRecordFinalCount(p => this.perm.has(p)); }
  get statusId(): number { return Number(this.event?.eventStatusId ?? 0); }
  get confirmed(): boolean { return this.statusId === 2; }
  /** Cancelled is Lost with the API's own reason "Booking cancelled" (BookingCancellations). */
  get cancelled(): boolean { return this.statusId === 3 && this.event?.lostReasonName === 'Booking cancelled'; }
  get lapsed(): boolean { return this.statusId === 1 && !!this.event?.holdExpiresAt && Date.parse(this.event.holdExpiresAt) < Date.now(); }
  get multiDay(): boolean { return !!this.event?.eventEndDate && String(this.event.eventEndDate).slice(0, 10) !== String(this.event.eventDate ?? '').slice(0, 10); }
  // Set once per load: the hold panel re-asks the server whenever these inputs change, so they must not be new arrays on every
  // change-detection pass (a getter here looped).
  venueIds: number[] = [];
  timeIds: number[] = [];
  day = '';
  names(list: any[] | null | undefined, key: string): string { return (list ?? []).map(x => x?.[key]).filter(Boolean).join(', '); }

  /** The money owed as the ledger states it: invoiced (less credit notes) when there are invoices, else the accepted quote. */
  get owed(): number | null { return this.ledger ? (this.ledger.billed || this.ledger.quoted || null) : null; }
}
