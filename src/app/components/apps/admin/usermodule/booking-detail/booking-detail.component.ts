import { ChangeDetectionStrategy, ChangeDetectorRef, Component, HostListener, OnDestroy, OnInit, TemplateRef, ViewChild, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription, catchError, of } from 'rxjs';
import { CalenderService, EditRule } from 'src/app/shared/services/calender.service';
import { PaymentsService, EventLedger } from 'src/app/shared/services/payments.service';
import { BillingService, InvoiceRow, QuoteRow } from 'src/app/shared/services/billing.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { BookingHistoryRow, BookingHistoryService } from 'src/app/shared/services/booking-history.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { confirmedBookingHelp } from 'src/app/shared/utils/confirmed-booking-help';
import { EventVendorCostsComponent } from '../event-vendor-costs/event-vendor-costs.component';
import { EventFinalCountComponent, mayRecordFinalCount } from '../event-final-count/event-final-count.component';
import { HasUnsavedChanges, warnOnUnload } from 'src/app/shared/guard/unsaved-changes.guard';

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
export class BookingDetailComponent implements OnInit, OnDestroy, HasUnsavedChanges {
  readonly perm = inject(PermissionService);
  private readonly route = inject(ActivatedRoute);
  private readonly calendar = inject(CalenderService);
  private readonly payments = inject(PaymentsService);
  private readonly billing = inject(BillingService);
  private readonly history = inject(BookingHistoryService);
  private readonly modal = inject(ModalService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  id = 0;
  event: any = null;
  loading = true;
  failed: 'missing' | 'error' | null = null;
  rule: EditRule | null = null;

  /** Under a confirmed booking: what this person may do with it (GAP-03: it named Approvals to everyone; GAP-01: its details can be edited). */
  get confirmedHelp(): string { return confirmedBookingHelp(this.perm); }

  ledger: EventLedger | null = null;
  ledgerFailed = false;
  invoices: InvoiceRow[] | null = null;
  /** The margin there reads the booking's invoices, so a final count's extra invoice changes it. */
  @ViewChild(EventVendorCostsComponent) private vendorCosts?: EventVendorCostsComponent;
  /** The form filled in on the page itself; the others open in a window, which asks by itself. */
  @ViewChild(EventFinalCountComponent) private finalCount?: EventFinalCountComponent;
  /** This booking's quotes, newest first (quotes.view). Null while loading. */
  quotes: QuoteRow[] | null = null;
  quotesFailed = false;
  creatingQuote = false;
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

  /** A final count typed and not saved: leaving the page asks first (UI-07). */
  hasUnsavedChanges(): boolean { return !!this.finalCount?.hasUnsavedChanges(); }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void { warnOnUnload(event, this.hasUnsavedChanges()); }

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
    if (this.perm.has('quotes.view')) {
      this.quotesFailed = false;
      this.billing.quotesForEvent(this.id).subscribe({
        next: rows => { this.quotes = rows; this.cdr.markForCheck(); },
        error: () => { this.quotes = []; this.quotesFailed = true; this.cdr.markForCheck(); },
      });
    }
    if (this.perm.has('invoices.view')) {
      this.billing.invoicesForEvent(this.id).pipe(catchError(() => of(null))).subscribe(rows => { this.invoices = rows; this.cdr.markForCheck(); });
    }
  }

  /**
   * The quote to open from here: the newest one still in play (a draft, sent, or accepted). Review, UI improvement 1: a quote could
   * only be started or found from Quotes, by searching for the enquiry again.
   */
  get liveQuote(): QuoteRow | null {
    return this.quotes?.find(q => q.status === 'Draft' || q.status === 'Sent' || q.status === 'Accepted') ?? null;
  }

  /** A new quote: for someone who may manage quotes, on a booking still going ahead, once its quotes are known. */
  get canCreateQuote(): boolean {
    return this.perm.has('quotes.manage') && this.statusId !== 3 && this.quotes !== null && !this.quotesFailed;
  }

  /** Makes an empty draft for this booking and opens it in the quote editor. */
  createQuote(): void {
    if (this.creatingQuote) { return; }
    this.creatingQuote = true;
    this.billing.createQuote({ eventsId: this.id, lines: [] }).subscribe({
      next: detail => {
        this.creatingQuote = false;
        this.toast.success('Draft created', detail.number);
        this.router.navigate(['/quotes'], { queryParams: { open: detail.quoteId } });
      },
      error: () => { this.creatingQuote = false; this.cdr.markForCheck(); },   // the reason is shown by the global error dialog
    });
  }

  quoteBadge(status: string): string {
    return ({ Sent: 'ui-tentative', Accepted: 'ui-confirmed', Rejected: 'ui-lost', Expired: 'ui-lost' } as Record<string, string>)[status] ?? 'ui-neutral';
  }

  /** A final count may have issued an extra invoice: the invoices and the money owed are read again. */
  countRecorded(): void {
    this.loadRest();
    this.vendorCosts?.load();
  }

  /** The shared booking dialog: the same one the Calendar and the Daily Report open. Saving it starts this page afresh, so a count typed below is asked about first. */
  async edit(content: TemplateRef<unknown>): Promise<void> {
    if (this.hasUnsavedChanges() && !await this.finalCount!.close()) { return; }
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
