import { ChangeDetectionStrategy, Component, OnInit, TemplateRef, ViewChild, ViewEncapsulation, inject } from '@angular/core';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { ReportsService } from 'src/app/shared/services/reports.service';
import { formatValue } from 'src/app/shared/utils/format';
import { DashboardDataService } from './dashboard-data.service';
import { DashEvent, MAX_PERIOD_DAYS, PERIODS, PeriodKey, parseYmd, spanDays, startOfDay, ymd } from './dashboard.models';

const RANGE = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const DAY_MONTH = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });

/** "3 Dec 2026", "1–3 Dec 2026", "1 Nov – 3 Dec 2026", "1 Apr 2025 – 31 Mar 2026". */
function formatRange(from: Date, to: Date): string {
  if (from.getTime() === to.getTime()) { return RANGE.format(to); }
  if (from.getFullYear() === to.getFullYear()) {
    return from.getMonth() === to.getMonth()
      ? `${from.getDate()}–${RANGE.format(to)}`
      : `${DAY_MONTH.format(from)} – ${RANGE.format(to)}`;
  }
  return `${RANGE.format(from)} – ${RANGE.format(to)}`;
}

/**
 * The dashboard page: the welcome, the period the key figures cover, and the layout of the sections. The figures are
 * loaded by DashboardDataService; each section is its own component (./sections). Bookings open in the same dialog the
 * Calendar and Daily Report use, so nothing about editing a booking is decided here.
 *
 * Styles are not encapsulated: every selector is prefixed `db-`, and the section components share them.
 */
@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  encapsulation: ViewEncapsulation.None,
  providers: [DashboardDataService],
  standalone: false,
})
export class DashboardComponent implements OnInit {
  readonly data = inject(DashboardDataService);
  readonly perm = inject(PermissionService);
  private readonly modal = inject(ModalService);
  private readonly reports = inject(ReportsService);

  readonly today = this.data.today;
  readonly can = this.data.can;
  readonly periods = PERIODS;
  readonly maxDate = ymd(this.today);
  private readonly userName = this.readUserName();

  /** The custom range being typed (applied with Apply). */
  customFrom = ymd(this.data.custom().from);
  customTo = ymd(this.data.custom().to);
  customError = '';
  customOpen = this.data.periodKey() === 'custom';

  /** The booking open in the dialog. */
  editing: any = null;
  details: any = null;
  @ViewChild('booking') private bookingTpl?: TemplateRef<unknown>;

  ngOnInit(): void {
    this.data.start();
  }

  // ---- welcome ------------------------------------------------------------------------------------------

  get greeting(): string {
    const h = this.today.getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  }

  /** The first part of the signed-in name, if there is one (never a made-up name). */
  get firstName(): string {
    const first = (this.userName || '').trim().split(/[\s._-]+/)[0] ?? '';
    return first ? first.charAt(0).toUpperCase() + first.slice(1) : '';
  }

  /** Someone whose reports.view or events.view is "own" sees only their bookings' figures (the API scopes them). */
  get ownOnly(): boolean {
    return this.perm.scope('reports.view') === 'own' || this.perm.scope('events.view') === 'own';
  }

  /** ₹ in lakh / crore. */
  fmtCompact(v: number): string { return formatValue(v, 'inr-compact'); }

  // ---- period ---------------------------------------------------------------------------------------------

  get periodText(): string {
    const p = this.data.period();
    return formatRange(p.from, p.to);
  }

  get compareText(): string {
    const p = this.data.period();
    return formatRange(p.prevFrom, p.prevTo);
  }

  choose(key: PeriodKey): void {
    this.customError = '';
    if (key === 'custom') {
      this.customOpen = true;
      return;
    }
    this.customOpen = false;
    this.data.setPeriod(key);
  }

  applyCustom(): void {
    const from = parseYmd(this.customFrom), to = parseYmd(this.customTo);
    const today = startOfDay(this.today);
    if (!from || !to) { this.customError = 'Choose both dates.'; return; }
    if (to < from) { this.customError = 'The end date cannot be before the start date.'; return; }
    if (to > today) { this.customError = 'Choose dates up to today.'; return; }
    if (spanDays(from, to) > MAX_PERIOD_DAYS) { this.customError = `Choose a period of up to ${MAX_PERIOD_DAYS} days.`; return; }
    this.customError = '';
    this.data.setPeriod('custom', { from, to });
  }

  retryKpi(key: string): void {
    if (key === 'dues') { this.data.loadDues(); } else if (this.can.reports) { this.data.retryPeriod(); } else { this.data.loadYearCounts(); }
  }

  // ---- bookings ---------------------------------------------------------------------------------------------

  /** Opens a booking as the Daily Report does: the shared edit dialog for people who may edit, the read-only detail otherwise. */
  openBooking(e: DashEvent): void {
    if (!this.bookingTpl) { return; }
    this.editing = e.raw;
    this.details = null;
    if (!this.can.edit) {
      this.reports.getEventdetails(e.id).subscribe({ next: d => this.details = d, error: () => this.details = e.raw });
    }
    this.modal.open(this.bookingTpl, { size: 'lg' });
  }

  /** Saved (or sent for approval): close, and show the bookings, follow-ups and figures as they are now. */
  onBookingSaved(): void {
    this.modal.dismissAll();
    this.editing = null;
    this.data.loadBookings();
    if (this.can.followUps) { this.data.loadFollowUps(); }
    if (this.can.reports) { this.data.retryPeriod(); }
  }

  private readUserName(): string {
    try {
      return JSON.parse(localStorage.getItem('user') ?? 'null')?.userdata?.userName ?? '';
    } catch {
      return '';
    }
  }
}
