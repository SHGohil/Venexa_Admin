import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subject, catchError, forkJoin, map, of, startWith, switchMap } from 'rxjs';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { FollowUpRow, FollowUpSummary, FollowUpsService } from 'src/app/shared/services/follow-ups.service';
import { TodaysqueryService } from 'src/app/shared/services/todaysquery.service';
import { BillingService } from 'src/app/shared/services/billing.service';
import { PaymentsService } from 'src/app/shared/services/payments.service';
import { PrivacyService } from 'src/app/shared/services/privacy.service';
import { SetupService } from 'src/app/shared/services/setup.service';
import { InsightReport, InsightUse, InsightsService } from 'src/app/shared/services/insights.service';
import { ReportsService } from 'src/app/shared/services/reports.service';
import { formatValue, plural } from 'src/app/shared/utils/format';
import { pageError } from 'src/app/shared/utils/page-error';
import {
  Attention, Change, DAY, DashEvent, Kpi, LOADING, Load, Period, PeriodKey, addDays, change, resolvePeriod, startOfDay, ymd,
  pctText,
} from './dashboard.models';

/** GET Analytics: bookings whose event date falls in a year, by status (dashboard.view). */
interface YearCounts { open: number; tentative: number; confirmed: number; lost: number; total: number }

interface Dues { balance: number; overdue: number; events: number }
interface Bookings { upcoming: DashEvent[]; enquiries: DashEvent[]; tentative: DashEvent[] }

const PERIOD_KEY = 'vx-dash-period';

/**
 * What a card that could not be loaded says: `error` names the card (for the small ones, which have no heading of their own), or is the
 * API's own short sentence; `reason` is why, for a card whose heading already says what is missing.
 */
function notLoaded(err: any, fallback: string): { state: 'error'; error: string; reason: string } {
  const text = typeof err?.error === 'string' ? err.error.trim() : '';
  return { state: 'error', error: text && !text.startsWith('<') && text.length < 200 ? text : fallback, reason: pageError(err) };
}

/**
 * Loads everything the dashboard shows, once per visit, and keeps it as signals the sections read.
 *
 * Every figure is the API's: totals are sums of rows the API returned for this person (its own scoping applies, so a
 * sales executive with "own" access sees their own bookings and money). Nothing is estimated in the browser. Each
 * widget is loaded only if the person holds the permission its endpoint needs, so no call is refused.
 *
 * Provided by DashboardComponent, so it lives and dies with the page.
 */
@Injectable()
export class DashboardDataService {
  private readonly perm = inject(PermissionService);
  private readonly followUps = inject(FollowUpsService);
  private readonly todays = inject(TodaysqueryService);
  private readonly payments = inject(PaymentsService);
  private readonly billing = inject(BillingService);
  private readonly privacy = inject(PrivacyService);
  private readonly setup = inject(SetupService);
  private readonly insights = inject(InsightsService);
  private readonly reports = inject(ReportsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly today = new Date();

  /** What this person may see, read once: permissions do not change while the page is open. */
  readonly can = {
    reports: this.perm.has('reports.view'),
    payments: this.perm.has('payments.view'),
    events: this.perm.has('events.view'),
    followUps: this.perm.has('followups.view'),
    settings: this.perm.has('settings.manage'),
    audit: this.perm.has('audit.view'),
    quotes: this.perm.has('quotes.view'),
    create: this.perm.has('events.create'),
    calendar: this.perm.has('calendar.view'),
    edit: this.perm.canEditEvents,
  };

  // ---- the period (Insights, reports.view) ----------------------------------------------------------------
  readonly periodKey = signal<PeriodKey>(this.savedPeriod());
  readonly custom = signal<{ from: Date; to: Date }>({ from: addDays(startOfDay(this.today), -29), to: startOfDay(this.today) });
  readonly period = computed<Period>(() => resolvePeriod(this.periodKey(), this.today, this.custom()));
  /** The period's report and the comparison period's, always as a pair from the same moment. */
  readonly periodData = signal<Load<{ now: InsightReport; before: InsightReport }>>(LOADING);
  private readonly periodRequests = new Subject<Period>();

  // ---- the rest ---------------------------------------------------------------------------------------------
  /** Twelve months of money for the trend chart (Insights). */
  readonly trend = signal<Load<InsightReport>>(LOADING);
  /** Venue use over the next 30 days (Insights). */
  readonly venueUse = signal<Load<{ rows: InsightUse[]; overall: number; count: number }>>(LOADING);
  /** Money still owed, as of now (Payments/outstanding, payments.view). */
  readonly dues = signal<Load<Dues>>(LOADING);
  /** Upcoming bookings and enquiries in play (Events/{status}/status, events.view). */
  readonly bookings = signal<Load<Bookings>>(LOADING);
  readonly followUpSummary = signal<Load<FollowUpSummary>>(LOADING);
  /** The next open follow-up of each booking. */
  readonly nextFollowUp = signal<Load<Map<number, FollowUpRow>>>(LOADING);
  /** Only for people without reports.view: the year's bookings by status (Analytics, dashboard.view). */
  readonly yearCounts = signal<Load<YearCounts>>(LOADING);
  readonly todaysCount = signal<number | null>(null);
  /** Today's count could not be loaded: its figure shimmered for ever (review N-FE-54 to N-FE-62). */
  readonly todaysFailed = signal(false);
  readonly securityAlerts = signal<number>(0);
  readonly failingJobs = signal<string[]>([]);
  readonly setupLeft = signal<{ done: number; total: number } | null>(null);
  readonly quotesAwaiting = signal<number>(0);

  constructor() {
    this.periodRequests.pipe(
      switchMap(p => forkJoin({
        now: this.insights.report(ymd(p.from), ymd(p.to), null, ''),
        before: this.insights.report(ymd(p.prevFrom), ymd(p.prevTo), null, ''),
      }).pipe(
        map(data => ({ state: 'ready', data }) as Load<{ now: InsightReport; before: InsightReport }>),
        catchError(err => of(notLoaded(err, 'The figures for this period could not be loaded.'))),
        startWith(LOADING),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(s => this.periodData.set(s));
  }

  /** Starts every load this person may make. Called once by the page. */
  start(): void {
    if (this.can.reports) {
      this.periodRequests.next(this.period());
      this.loadTrend();
      this.loadVenueUse();
      this.loadToday();
    } else {
      this.loadYearCounts();
    }
    if (this.can.payments) { this.loadDues(); }
    if (this.can.events) { this.loadBookings(); }
    if (this.can.followUps) { this.loadFollowUps(); }
    if (this.can.settings) {
      this.once(this.setup.checklist(), c => this.setupLeft.set(c.requiredDone < c.requiredTotal ? { done: c.requiredDone, total: c.requiredTotal } : null));
    }
    if (this.can.audit) {
      this.once(this.privacy.alerts(7), a => this.securityAlerts.set(a.count));
      this.once(this.privacy.jobs(), jobs => this.failingJobs.set(jobs.filter(j => !j.healthy).map(j => j.title)));
    }
    if (this.can.quotes) {
      this.once(this.billing.quotes('Sent', '', 1, 1), r => this.quotesAwaiting.set(r.total));
    }
  }

  // =========================================================================================================
  // Period
  // =========================================================================================================

  setPeriod(key: PeriodKey, custom?: { from: Date; to: Date }): void {
    const before = this.period();
    this.periodKey.set(key);
    if (custom) { this.custom.set(custom); }
    if (key !== 'custom') { try { localStorage.setItem(PERIOD_KEY, key); } catch { /* storage blocked: not remembered */ } }
    const now = this.period();
    if (now.from.getTime() !== before.from.getTime() || now.to.getTime() !== before.to.getTime() || this.periodData().state === 'error') {
      this.periodRequests.next(now);
    }
  }

  retryPeriod(): void { this.periodRequests.next(this.period()); }

  private savedPeriod(): PeriodKey {
    try {
      const k = localStorage.getItem(PERIOD_KEY);
      return k === 'today' || k === 'week' || k === 'month' || k === 'quarter' || k === 'fy' ? k : 'month';
    } catch { return 'month'; }
  }

  // =========================================================================================================
  // Loads
  // =========================================================================================================

  /** Twelve months up to today, loaded once; the chart's 3 / 6 / 12 month switch only slices it. */
  loadTrend(): void {
    const from = new Date(this.today.getFullYear(), this.today.getMonth() - 11, 1);
    this.load(this.trend, this.insights.report(ymd(from), ymd(this.today), null, ''), r => r, 'Revenue could not be loaded just now.');
  }

  loadVenueUse(): void {
    const from = startOfDay(this.today);
    this.load(this.venueUse, this.insights.report(ymd(from), ymd(addDays(from, 29)), null, ''), r => {
      const all = r.venueUse ?? [];
      const used = all.reduce((s, v) => s + v.used, 0), capacity = all.reduce((s, v) => s + v.capacity, 0);
      return { rows: [...all].sort((a, b) => b.percent - a.percent).slice(0, 5), overall: capacity ? (used / capacity) * 100 : 0, count: all.length };
    }, 'Venue use could not be loaded just now.');
  }

  loadDues(): void {
    this.load(this.dues, this.payments.outstanding(), rows => ({
      balance: rows.reduce((s, r) => s + r.balance, 0),
      overdue: rows.reduce((s, r) => s + r.overdue, 0),
      events: rows.filter(r => r.balance > 0).length,
    }), 'Payments could not be loaded just now.');
  }

  loadYearCounts(): void {
    this.load(this.yearCounts, this.todays.getanalytics(this.today.getFullYear()) as Observable<YearCounts>, r => r, 'Figures could not be loaded just now.');
  }

  /** How many events take place today: the API lists every booking of the day, enquiries and lost ones too, and only confirmed ones count (DASH-01). */
  loadToday(): void {
    this.todays.getTodaysquerys().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (rows: any) => this.todaysCount.set(((rows || []) as any[]).filter(r => r.eventStatusId === 2).length),
      error: e => { pageError(e); this.todaysFailed.set(true); },
    });
  }

  /**
   * Confirmed bookings in the next 60 days, and the open and tentative ones from today on. All are asked for by `when`, which goes by
   * a booking's last day: `from` goes by its first, so one of several days left the list on its second day (DASH-03).
   */
  loadBookings(): void {
    const to60 = ymd(addDays(startOfDay(this.today), 60));
    const get = (status: number, to?: string) =>
      this.reports.getDailyquery(status, { when: 'upcoming', to }).pipe(map((rows: any) => ((rows || []) as any[]).map(r => this.toEvent(r))));
    this.load(this.bookings, forkJoin({ confirmed: get(2, to60), tentative: get(1), open: get(0) }),
      ({ confirmed, tentative, open }) => {
        const horizon = startOfDay(this.today).getTime() + 60 * DAY;
        const dated = (e: DashEvent) => !!e.date;
        return {
          tentative,
          upcoming: [...confirmed, ...tentative.filter(e => e.date && e.date.getTime() <= horizon)].filter(dated)
            .sort((a, b) => a.date!.getTime() - b.date!.getTime()).slice(0, 5),
          enquiries: [...open, ...tentative].sort((a, b) => (b.created?.getTime() ?? 0) - (a.created?.getTime() ?? 0)).slice(0, 7),
        };
      }, 'Bookings could not be loaded just now.');
  }

  loadFollowUps(): void {
    this.load(this.followUpSummary, this.followUps.summary(), s => s, 'Follow-ups could not be loaded just now.');
    const list = (view: 'overdue' | 'today' | 'upcoming') => this.followUps.list(view, 1, 100).pipe(map(r => r.items));
    this.load(this.nextFollowUp, forkJoin([list('overdue'), list('today'), list('upcoming')]), lists => {
      const next = new Map<number, FollowUpRow>();
      for (const row of lists.flat()) {
        const had = next.get(row.eventsId);
        if (!had || new Date(row.dueDate).getTime() < new Date(had.dueDate).getTime()) { next.set(row.eventsId, row); }
      }
      return next;
    }, 'Follow-ups could not be loaded just now.');
  }

  /** Sets the signal to loading, then to the shaped result or the error. Unsubscribes with the page. */
  private load<R, T>(target: { set(v: Load<T>): void }, source: Observable<R>, shape: (r: R) => T, fallback: string): void {
    target.set(LOADING);
    source.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => target.set({ state: 'ready', data: shape(r) }),
      error: err => target.set(notLoaded(err, fallback)),
    });
  }

  /** A secondary figure: shown when it arrives, silently left out if it does not. */
  private once<R>(source: Observable<R>, next: (r: R) => void): void {
    source.pipe(takeUntilDestroyed(this.destroyRef), catchError(() => of(null))).subscribe(r => { if (r !== null) { next(r); } });
  }

  private toEvent(r: any): DashEvent {
    const slots = (r.eventTimeIdslist ?? []).map((t: any) => t.eventTimeName).filter((n: string) => !!n);
    return {
      id: r.eventsId,
      date: r.eventDate ? new Date(r.eventDate) : null,
      endDate: r.eventEndDate ? new Date(r.eventEndDate) : null,
      title: r.eventType?.eventTypeName || 'Event',
      customer: r.guestName || r.personName || 'Guest',
      venue: (r.venuelist ?? []).map((v: any) => v.venueName).filter((n: string) => !!n).join(', '),
      slot: slots.length > 1 ? `${slots[0]} +${slots.length - 1}` : slots[0] ?? '',   // as the Calendar writes it (DASH-04)
      statusId: r.eventStatusId ?? 0,
      owner: r.ownerName || r.personName || '',
      created: r.createdDate ? new Date(r.createdDate) : null,
      holdExpires: r.holdExpiresAt ? new Date(r.holdExpiresAt) : null,
      raw: r,
    };
  }

  // =========================================================================================================
  // What the page shows
  // =========================================================================================================

  readonly kpis = computed<Kpi[]>(() => {
    const cards: Kpi[] = [];
    if (this.can.reports) {
      cards.push(...this.periodKpis());
    } else {
      cards.push(...this.yearKpis());
    }
    if (this.can.payments) { cards.push(this.duesKpi()); }
    return cards;
  });

  private periodKpis(): Kpi[] {
    const p = this.period();
    const d = this.periodData();
    const base = { state: d.state, error: d.state === 'error' ? d.error : undefined };
    if (d.state !== 'ready') {
      return [
        { ...base, key: 'enquiries', label: 'Enquiries received', icon: 'enquiries', aria: 'Enquiries received' },
        { ...base, key: 'confirmed', label: 'Confirmed bookings', icon: 'confirmed', aria: 'Confirmed bookings' },
        { ...base, key: 'revenue', label: 'Revenue billed', icon: 'revenue', feature: true, aria: 'Revenue billed' },
      ];
    }
    const { now, before } = d.data;
    const f = now.funnel;
    const mix = f.enquiries ? [
      { key: 'open', label: 'Open', value: f.open },
      { key: 'tentative', label: 'Tentative', value: f.tentative },
      { key: 'confirmed', label: 'Confirmed', value: f.confirmed },
      { key: 'lost', label: 'Lost', value: f.lost },
    ].map(s => ({ ...s, pct: (s.value / f.enquiries) * 100 })) : [];
    const billed = now.totalBilled, received = now.totalReceived;
    return [
      {
        state: 'ready', key: 'enquiries', label: 'Enquiries received', icon: 'enquiries', value: f.enquiries, format: 'int', link: '/daily-report',
        trend: this.trendOf(change(f.enquiries, before.funnel.enquiries), 'int', p.compareLabel),
        mix, foot: f.enquiries ? `${f.open} open · ${f.tentative} tentative · ${f.lost} lost` : 'None received in this period',
        aria: `Enquiries received: ${f.enquiries}`,
      },
      {
        state: 'ready', key: 'confirmed', label: 'Confirmed bookings', icon: 'confirmed', value: f.confirmed, format: 'int', link: '/confirmed-events',
        note: f.enquiries ? `${Math.round(f.conversionPercent)}% of these enquiries confirmed` : undefined,
        foot: 'From the enquiries received in this period',
        aria: `Confirmed bookings from this period's enquiries: ${f.confirmed}`,
      },
      {
        state: 'ready', key: 'revenue', label: 'Revenue billed', icon: 'revenue', value: billed, format: 'inr-compact', feature: true, link: '/insights',
        exact: formatValue(billed, 'inr'),
        trend: this.trendOf(change(billed, before.totalBilled), 'inr', p.compareLabel),
        foot: `${formatValue(received, 'inr-compact')} collected · invoices incl. GST, less credit notes`,
        aria: `Revenue billed: ${formatValue(billed, 'inr')}; collected: ${formatValue(received, 'inr')}`,
      },
    ];
  }

  /** For people without reports.view: the year's bookings by event date (the only counts their role can read). */
  private yearKpis(): Kpi[] {
    const y = this.yearCounts();
    const year = this.today.getFullYear();
    if (y.state !== 'ready') {
      const base = { state: y.state, error: y.state === 'error' ? y.error : undefined };
      return [
        { ...base, key: 'enquiries', label: `Bookings dated ${year}`, icon: 'enquiries', aria: `Bookings dated ${year}` },
        { ...base, key: 'confirmed', label: 'Confirmed bookings', icon: 'confirmed', aria: 'Confirmed bookings' },
      ];
    }
    const a = y.data;
    return [
      {
        state: 'ready', key: 'enquiries', label: `Bookings dated ${year}`, icon: 'enquiries', value: a.total, format: 'int',
        mix: a.total ? [
          { key: 'open', label: 'Open', value: a.open }, { key: 'tentative', label: 'Tentative', value: a.tentative },
          { key: 'confirmed', label: 'Confirmed', value: a.confirmed }, { key: 'lost', label: 'Lost', value: a.lost },
        ].map(s => ({ ...s, pct: (s.value / a.total) * 100 })) : [],
        foot: `${a.open} open · ${a.tentative} tentative · events in ${year}`, aria: `Bookings with an event date in ${year}: ${a.total}`,
      },
      {
        state: 'ready', key: 'confirmed', label: 'Confirmed bookings', icon: 'confirmed', value: a.confirmed, format: 'int',
        note: a.total ? `${Math.round((a.confirmed / a.total) * 100)}% of ${year}'s bookings` : undefined,
        foot: `${a.lost} lost · events in ${year}`, aria: `Confirmed bookings with an event date in ${year}: ${a.confirmed}`,
      },
    ];
  }

  private duesKpi(): Kpi {
    const d = this.dues();
    if (d.state !== 'ready') {
      return { state: d.state, error: d.state === 'error' ? d.error : undefined, key: 'dues', label: 'Pending payments', icon: 'dues', aria: 'Pending payments' };
    }
    const { balance, overdue, events } = d.data;
    return {
      state: 'ready', key: 'dues', label: 'Pending payments', icon: 'dues', value: balance, format: 'inr-compact', link: '/payments',
      exact: formatValue(balance, 'inr'),
      trend: overdue > 0
        ? { dir: 'flat', tone: 'warn', strong: formatValue(overdue, 'inr'), text: 'overdue now' }
        : { dir: 'flat', tone: 'up', strong: '', text: 'Nothing overdue' },
      foot: `Across ${plural(events, 'booking')} · as of today`,
      aria: `Pending payments: ${formatValue(balance, 'inr')} across ${plural(events, 'booking')}, ${formatValue(overdue, 'inr')} overdue`,
    };
  }

  private trendOf(c: Change, unit: 'int' | 'inr', label: string): Kpi['trend'] {
    if (c.dir === 'flat') { return { dir: 'flat', tone: 'flat', strong: 'No change', text: label }; }
    const strong = c.pct !== null
      ? pctText(c)
      : (c.diff > 0 ? '+' : '−') + formatValue(Math.abs(c.diff), unit === 'inr' ? 'inr-compact' : 'int');
    return { dir: c.dir, tone: c.dir, strong, text: label };
  }

  /** The three figures in the welcome ledger. */
  readonly ledger = computed(() => {
    const s = this.followUpSummary();
    return {
      events: this.todaysCount(),
      dueToday: s.state === 'ready' ? s.data.dueToday : null,
      overdue: s.state === 'ready' ? s.data.overdue : null,
      // a figure that failed shows a dash, not a shimmer that never ends
      eventsFailed: this.todaysFailed(),
      followUpsFailed: s.state === 'error',
    };
  });

  /** One sentence about today, from whatever this person may see. */
  readonly overview = computed(() => {
    const parts: string[] = [];
    const today = this.todaysCount();
    if (today !== null) { parts.push(today === 0 ? 'no events on the floor today' : `${plural(today, 'event')} on the floor today`); }
    const s = this.followUpSummary();
    if (s.state === 'ready') {
      const due = s.data.dueToday + s.data.overdue;
      parts.push(due === 0 ? 'every follow-up handled' : `${plural(due, 'follow-up')} to make`);
    }
    const d = this.dues();
    if (d.state === 'ready' && d.data.balance > 0) { parts.push(`${formatValue(d.data.balance, 'inr-compact')} still to collect`); }
    if (!parts.length) { return 'Here is how your venue is doing.'; }
    const sentence = parts.length === 1 ? parts[0] : parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1];
    return sentence.charAt(0).toUpperCase() + sentence.slice(1) + '.';
  });

  /**
   * Whether the checks behind "Needs attention" have answered: the panel said "All in order" while they were still loading and when
   * they had failed (review N-FE-14, 13 Dec 2026). Lists what could not be checked, for the person's own permissions only.
   */
  readonly attentionStatus = computed<{ loading: boolean; failed: string[] }>(() => {
    const checks: [boolean, Load<unknown>, string][] = [
      [this.can.followUps, this.followUpSummary(), 'follow-ups'],
      [this.can.payments, this.dues(), 'overdue payments'],
      [this.can.events, this.bookings(), 'lapsing holds'],
    ];
    const mine = checks.filter(([can]) => can);
    return {
      loading: mine.some(([, l]) => l.state === 'loading'),
      failed: mine.filter(([, l]) => l.state === 'error').map(([, , name]) => name),
    };
  });

  readonly attention = computed<Attention[]>(() => {
    const list: Attention[] = [];
    const jobs = this.failingJobs();
    if (jobs.length) {
      list.push({ key: 'jobs', tone: 'error', icon: 'activity', title: 'Background work is failing',
        text: `${jobs.join(', ')}: reminders and messages may not be going out. Tell your TithiBook support contact.` });
    }
    const alerts = this.securityAlerts();
    if (alerts) {
      list.push({ key: 'security', tone: 'error', icon: 'shield', title: `${plural(alerts, 'security alert')} this week`,
        text: 'Locked accounts or repeated refused access.', link: '/settings/audit' });
    }
    const s = this.followUpSummary();
    if (s.state === 'ready' && s.data.overdue) {
      list.push({ key: 'fu', tone: 'error', icon: 'phone', title: `${plural(s.data.overdue, 'overdue follow-up')}`,
        text: 'Customers waiting to hear back from the team.', link: '/follow-ups', query: { tab: 'overdue' } });
    }
    const d = this.dues();
    if (d.state === 'ready' && d.data.overdue) {
      list.push({ key: 'pay', tone: 'warning', icon: 'wallet', title: `${formatValue(d.data.overdue, 'inr')} overdue`,
        text: 'Instalments past their due date.', link: '/payments' });
    }
    const b = this.bookings();
    if (b.state === 'ready') {
      // 72 hours from now: from the start of today, a hold ending later on the third day was left out (DASH-02)
      const soon = Date.now() + 3 * DAY;
      const lapsing = b.data.tentative.filter(e => e.holdExpires && e.holdExpires.getTime() <= soon).length;
      if (lapsing) {
        list.push({ key: 'holds', tone: 'warning', icon: 'clock', title: `${plural(lapsing, 'tentative hold')} lapsing`,
          text: 'Within three days: confirm or extend them.', link: '/calendar' });
      }
    }
    const quotes = this.quotesAwaiting();
    if (quotes) {
      list.push({ key: 'quotes', tone: 'info', icon: 'file', title: `${plural(quotes, 'quote')} awaiting an answer`,
        text: 'Sent to customers and not yet accepted.', link: '/quotes' });
    }
    const setup = this.setupLeft();
    if (setup) {
      list.push({ key: 'setup', tone: 'info', icon: 'check-circle', title: `${setup.done} of ${setup.total} setup steps done`,
        text: 'Finish setting up before your first booking.', link: '/settings/setup' });
    }
    return list;
  });
}
