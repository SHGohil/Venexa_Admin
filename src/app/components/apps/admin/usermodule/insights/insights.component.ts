import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DOCUMENT, DestroyRef, OnInit, inject } from '@angular/core';
import { VxChartConfig } from 'src/app/shared/components/vx-chart/vx-chart.component';
import * as FileSaver from 'file-saver';
import { XlsxSheet, xlsxBlob } from 'src/app/shared/utils/xlsx-writer';
import { InsightFilters, InsightReport, InsightStat, InsightsService } from 'src/app/shared/services/insights.service';
import { formatValue } from 'src/app/shared/utils/format';
import { EMPTY, Observable, Subject, catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Change, change, pctText } from '../../dashboard/dashboard.models';
import { isRefused, pageError } from 'src/app/shared/utils/page-error';
import { ListAddress } from 'src/app/shared/utils/list-address';

type Tab = 'sources' | 'team' | 'types' | 'lost' | 'venues';
/** G-39: what the period is compared with. */
type Compare = 'previous' | 'lastYear' | 'none';
type Preset = 'week' | 'month' | 'lastMonth' | 'last30' | 'quarter' | 'year' | 'fy';
type SortKey = 'name' | 'enquiries' | 'confirmed' | 'lost' | 'conversionPercent' | 'revenue' | 'averageValue';

function iso(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${String(date.getFullYear()).padStart(4, '0')}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * The owner's one screen, in the three time frames the API works in:
 * - **Enquiries that arrived in the period**, and what became of them (status now, value of those confirmed);
 * - **Money in the period**, by the date of the invoice or the payment (invoiced net of credit notes; received net of refunds);
 * - **From today**: overdue now, confirmed bookings in the next 90 days, money expected by month.
 * Then breakdowns by source, executive, lost reason, venue and time slot. Every figure is the API's (`api/Insights`);
 * the page only arranges, sorts and draws them. Filter by dates, venue and executive; export to Excel or print.
 */
@Component({
  selector: 'app-insights',
  templateUrl: './insights.component.html',
  styleUrls: ['./insights.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class InsightsComponent implements OnInit {
  private api = inject(InsightsService);
  private cdr = inject(ChangeDetectorRef);

  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);

  readonly tabs: { id: Tab; label: string }[] = [
    { id: 'sources', label: 'Sources' }, { id: 'team', label: 'Team' }, { id: 'types', label: 'Event types' }, { id: 'lost', label: 'Lost reasons' }, { id: 'venues', label: 'Venues and time slots' },
  ];
  readonly presets: { id: Preset; label: string }[] = [
    { id: 'week', label: 'This week' }, { id: 'month', label: 'This month' }, { id: 'lastMonth', label: 'Last month' }, { id: 'last30', label: 'Last 30 days' },
    { id: 'quarter', label: 'This quarter' }, { id: 'year', label: 'This year' }, { id: 'fy', label: 'Financial year' },
  ];

  tab: Tab = 'sources';
  from = iso(new Date(new Date().getFullYear(), new Date().getMonth() - 2, 1));
  to = iso(new Date());
  venueId: number | null = null;
  executive = '';
  private readonly defaults = { from: this.from, to: this.to };
  /** What is shown stays in the address, for Back, a reload and a shared link (INS-02, 1 Jan 2027). */
  private readonly address = new ListAddress();

  filters: InsightFilters = { venues: [], executives: [] };
  report: InsightReport | null = null;
  loading = true;
  error: string | null = null;

  /** Sources or team rows in the chosen order; set when the report or the order changes, never rebuilt by a getter. */
  sorted: InsightStat[] = [];
  sortKey: SortKey = 'revenue';
  sortDir: 'asc' | 'desc' = 'desc';

  /** Money by month as a chart, or as the table behind it. */
  moneyView: 'chart' | 'table' = 'chart';
  moneyChart: VxChartConfig<'bar'> | null = null;

  readonly today = new Date();

  constructor() {
    // The chart takes its colours from the theme tokens when it is built: switching light / dark rebuilds it.
    const observer = new MutationObserver(() => { this.buildChart(); this.cdr.markForCheck(); });
    observer.observe(this.document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    this.destroyRef.onDestroy(() => observer.disconnect());
    this.applyLatestReport();
  }

  ngOnInit(): void {
    this.from = this.address.day('from') || this.from;
    this.to = this.address.day('to') || this.to;
    this.venueId = Number(this.address.text('venue')) || null;
    this.executive = this.address.text('executive');
    this.compare = this.compareChoices.find(c => c.id === this.address.text('compare'))?.id ?? this.compare;
    this.tab = this.tabs.find(t => t.id === this.address.text('tab'))?.id ?? this.tab;
    this.start();
  }

  /**
   * The halls and people to filter by, and the report. A hall or person named in the address waits for these lists: the report's
   * header needs the hall's name, and one that is not in them (no longer used, or not this person's to see) is left out.
   */
  private start(): void {
    const named = !!this.venueId || !!this.executive;
    this.api.filters().subscribe({
      next: f => {
        this.filters = f;
        if (named) {
          if (!f.venues.some(v => v.venueId === this.venueId)) { this.venueId = null; }
          if (!f.executives.includes(this.executive)) { this.executive = ''; }
          this.load();
        }
        this.cdr.markForCheck();
      },
      error: () => { if (named) { this.load(); } },
    });
    if (named) { this.loading = true; this.error = null; } else { this.load(); }
  }

  /** Everything that says which report this is; the usual choices stay out of the address. */
  private remember(): void {
    const usual = this.from === this.defaults.from && this.to === this.defaults.to;
    this.address.remember({
      from: usual ? null : this.from, to: usual ? null : this.to, venue: this.venueId, executive: this.executive,
      compare: this.compare === 'previous' ? null : this.compare, tab: this.tab === 'sources' ? null : this.tab,
    });
  }

  /** The dates were refused (one is missing, over 366 days): only other dates help, so there is no Try again. */
  refused = false;

  /** Try again after a failed load: the halls and people to filter by too, if they did not arrive either. */
  retry(): void {
    if (this.filters.venues.length) { this.load(); } else { this.start(); }
  }

  // ---- G-39: the same report for an earlier stretch, to compare with ---------------------------------------------------------
  compare: Compare = 'previous';
  before: InsightReport | null = null;
  readonly compareChoices: { id: Compare; label: string }[] = [
    { id: 'previous', label: 'The period before' }, { id: 'lastYear', label: 'Same period last year' }, { id: 'none', label: 'Nothing' },
  ];

  /** The earlier stretch: equally long and just before, or the same days a year earlier. */
  get comparePeriod(): { from: string; to: string } | null {
    const from = new Date(`${this.from}T00:00:00`), to = new Date(`${this.to}T00:00:00`);
    if (this.compare === 'none' || isNaN(from.getTime()) || isNaN(to.getTime())) { return null; }
    if (this.compare === 'lastYear') {
      return { from: iso(new Date(from.getFullYear() - 1, from.getMonth(), from.getDate())), to: iso(new Date(to.getFullYear() - 1, to.getMonth(), to.getDate())) };
    }
    const days = Math.round((to.getTime() - from.getTime()) / 86_400_000) + 1;
    return { from: iso(new Date(from.getFullYear(), from.getMonth(), from.getDate() - days)), to: iso(new Date(from.getFullYear(), from.getMonth(), from.getDate() - 1)) };
  }

  get compareLabel(): string { return this.compare === 'lastYear' ? 'vs same period last year' : 'vs the period before'; }

  /** The change of one figure against the earlier stretch, or null when not comparing. */
  delta(now: number, pick: (r: InsightReport) => number): Change | null {
    return this.before ? change(now, pick(this.before)) : null;
  }

  /** A change in words. The arrow beside it shows the direction, so there is no sign: "▼ -67.6 pts" read as a mistake (INS-05). */
  changeText(c: Change, points = false): string {
    return points && c.dir !== 'flat' ? `${Math.abs(c.diff).toLocaleString('en-IN', { maximumFractionDigits: 1 })} pts` : pctText(c);
  }

  /** Why these dates cannot be asked for, or null. A date box takes a year of five digits, which the API cannot read. */
  private get wrongDays(): string | null {
    if (!this.from || !this.to) { return 'Choose the first and last day.'; }
    return this.from.length > 10 || this.to.length > 10 ? 'Choose a period of up to 366 days that is not so far ahead.' : null;
  }

  load(): void {
    this.error = this.wrongDays;
    if (this.error) {
      // It asked all the same, and showed the framework's "The value '' is invalid." (INS-03, 1 Jan 2027). An answer on its way is
      // for the days before, not for these.
      this.reportRequests$.next(EMPTY);
      this.refused = true;
      this.loading = false;
      return;
    }
    this.loading = true;
    this.remember();
    const venue = this.venueId ? Number(this.venueId) : null;
    const earlier = this.comparePeriod;
    const labels = { venue: this.venueId ? this.venueName : 'All venues', executive: this.executive || 'Everyone' };
    this.reportRequests$.next(forkJoin({
      report: this.api.report(this.from, this.to, venue, this.executive),
      before: earlier ? this.api.report(earlier.from, earlier.to, venue, this.executive) : of(null),
    }).pipe(map(answer => ({ ...answer, labels }))));
  }

  /** Each filter reloads on change; only the newest request's answer is drawn, so a slow earlier one cannot land last. */
  private readonly reportRequests$ = new Subject<Observable<{ report: InsightReport; before: InsightReport | null; labels: { venue: string; executive: string } }>>();

  /**
   * The venue and executive the figures on screen were loaded for. The header and the export used the filters just chosen, so while
   * the new figures loaded (or after they failed) the old ones went out under the new names (review N-FE-16 to N-FE-29).
   */
  shown = { venue: 'All venues', executive: 'Everyone' };

  private applyLatestReport(): void {
    this.reportRequests$.pipe(
      switchMap(request => request.pipe(
        map(answer => ({ answer, error: null })),
        catchError(error => of({ answer: null, error })),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(({ answer, error }) => {
      this.loading = false;
      if (answer) {
        this.report = answer.report; this.before = answer.before; this.shown = answer.labels; this.resort(); this.buildChart();
      } else {
        this.error = pageError(error);
        this.refused = isRefused(error);
      }
      this.cdr.markForCheck();
    });
  }

  // ---- period ----------------------------------------------------------------------------------------------------------

  private rangeFor(kind: Preset): { from: string; to: string } {
    const now = new Date();
    const y = now.getFullYear(), m = now.getMonth();
    switch (kind) {
      case 'week': { const back = (now.getDay() + 6) % 7; return { from: iso(new Date(y, m, now.getDate() - back)), to: iso(now) }; }   // Monday to today
      case 'month': return { from: iso(new Date(y, m, 1)), to: iso(now) };
      case 'lastMonth': return { from: iso(new Date(y, m - 1, 1)), to: iso(new Date(y, m, 0)) };
      case 'last30': return { from: iso(new Date(y, m, now.getDate() - 29)), to: iso(now) };
      case 'quarter': return { from: iso(new Date(y, Math.floor(m / 3) * 3, 1)), to: iso(now) };
      case 'year': return { from: iso(new Date(y, 0, 1)), to: iso(now) };
      case 'fy': return { from: iso(new Date(m >= 3 ? y : y - 1, 3, 1)), to: iso(now) };   // April to today
    }
  }

  /** Quick periods for the date boxes. */
  range(kind: Preset): void {
    const r = this.rangeFor(kind);
    this.pressed = kind;
    this.from = r.from;
    this.to = r.to;
    this.load();
  }

  private pressed: Preset | null = null;

  /** The quick period the dates match, if any (shown pressed): the one pressed last where two are the same days, as in January. */
  get activePreset(): Preset | null {
    const fits = (kind: Preset) => { const r = this.rangeFor(kind); return r.from === this.from && r.to === this.to; };
    return this.pressed && fits(this.pressed) ? this.pressed : this.presets.find(p => fits(p.id))?.id ?? null;
  }

  get filtered(): boolean {
    return !!this.venueId || !!this.executive || this.compare !== 'previous' || this.from !== this.defaults.from || this.to !== this.defaults.to;
  }

  reset(): void {
    this.from = this.defaults.from;
    this.to = this.defaults.to;
    this.venueId = null;
    this.executive = '';
    this.compare = 'previous';
    this.load();
  }

  get venueName(): string { return this.filters.venues.find(v => v.venueId === Number(this.venueId))?.name ?? 'One venue'; }

  /** Days in the period of the figures on screen (else the one chosen), counting both ends. */
  get days(): number {
    const from = this.report?.from.slice(0, 10) ?? this.from, to = this.report?.to.slice(0, 10) ?? this.to;
    const a = new Date(from + 'T00:00:00'), b = new Date(to + 'T00:00:00');
    return Math.round((b.getTime() - a.getTime()) / 864e5) + 1;
  }

  // ---- enquiries ---------------------------------------------------------------------------------------------------------

  /** A status's share of the enquiries in the period (for the stacked bar and its legend). */
  share(n: number): number {
    const total = this.report?.funnel.enquiries ?? 0;
    return total > 0 ? (n * 100) / total : 0;
  }

  get funnelSteps(): { label: string; n: number; tone: string }[] {
    const f = this.report?.funnel;
    return f ? [
      { label: 'Open', n: f.open, tone: 'open' }, { label: 'Tentative', n: f.tentative, tone: 'tentative' },
      { label: 'Confirmed', n: f.confirmed, tone: 'confirmed' }, { label: 'Lost', n: f.lost, tone: 'lost' },
    ] : [];
  }

  // ---- sources and team table ----------------------------------------------------------------------------------------------

  sortBy(key: SortKey): void {
    if (this.sortKey === key) { this.sortDir = this.sortDir === 'asc' ? 'desc' : 'asc'; }
    else { this.sortKey = key; this.sortDir = key === 'name' ? 'asc' : 'desc'; }
    this.resort();
  }

  ariaSort(key: SortKey): string | null {
    return this.sortKey === key ? (this.sortDir === 'asc' ? 'ascending' : 'descending') : null;
  }

  selectTab(tab: Tab): void { this.tab = tab; this.resort(); this.remember(); }

  private resort(): void {
    const r = this.report;
    if (!r || (this.tab !== 'sources' && this.tab !== 'team' && this.tab !== 'types')) { this.sorted = []; return; }
    const rows = [...(this.tab === 'sources' ? r.bySource : this.tab === 'team' ? r.byExecutive : (r.byEventType ?? []))];
    const k = this.sortKey, dir = this.sortDir === 'asc' ? 1 : -1;
    rows.sort((a, b) => (k === 'name' ? a.name.localeCompare(b.name) : (a[k] as number) - (b[k] as number)) * dir);
    this.sorted = rows;
  }

  /** The largest value in the visible table's column, for the in-cell bars. */
  get maxRevenue(): number { return Math.max(0, ...this.sorted.map(s => s.revenue)); }

  // ---- bars ----------------------------------------------------------------------------------------------------------------

  /** A bar's width for a share of the biggest value in its list. */
  width(value: number, max: number): number {
    return max > 0 && value > 0 ? Math.max(2, Math.round(value * 100 / max)) : 0;
  }

  maxOf(values: number[]): number {
    return values.length ? Math.max(...values) : 0;
  }

  get lostTotal(): number { return (this.report?.lostReasons ?? []).reduce((n, l) => n + l.count, 0); }
  get maxExpected(): number { return this.maxOf((this.report?.expectedCollections ?? []).map(e => e.amount)); }

  get totalNextQuarterValue(): number {
    return (this.report?.nextQuarter ?? []).reduce((sum, q) => sum + q.value, 0);
  }

  get totalNextQuarterEvents(): number {
    return (this.report?.nextQuarter ?? []).reduce((sum, q) => sum + q.events, 0);
  }

  get totalExpected(): number {
    return (this.report?.expectedCollections ?? []).reduce((sum, e) => sum + e.amount, 0);
  }

  get moneyEmpty(): boolean { return (this.report?.months ?? []).every(m => !m.billed && !m.received); }

  inr(v: number): string { return formatValue(v, 'inr'); }
  /** To the paisa, for the month table: each row rounded to the rupee could miss the Total by ₹1 (review N-FE-54 to N-FE-62). */
  inrExact(v: number): string {
    return (v < 0 ? '−₹' : '₹') + Math.abs(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  compact(v: number): string { return formatValue(v, 'inr-compact'); }

  // ---- the money chart -----------------------------------------------------------------------------------------------------

  private token(name: string, fallback: string): string {
    return getComputedStyle(this.document.documentElement).getPropertyValue(name).trim() || fallback;
  }

  /** Invoiced and received side by side for each month of the period: one axis, the same unit (₹), a shared tooltip. */
  private buildChart(): void {
    const months = this.report?.months ?? [];
    if (!months.length) { this.moneyChart = null; return; }
    const one = this.token('--chart-series-1', '#008F8A');
    const two = this.token('--chart-series-2', '#BD8230');
    const grid = this.token('--chart-grid', '#E7E5DE');
    const text = this.token('--chart-text', '#5E6966');
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const many = months.length > 6;
    const bar = { borderRadius: { topLeft: 4, topRight: 4 }, borderSkipped: 'start' as const, categoryPercentage: many ? 0.62 : 0.46, barPercentage: 0.9 };
    this.moneyChart = {
      type: 'bar',
      height: 300,
      data: {
        labels: months.map(m => (m.label || m.month).split(' ')[0] + (many ? '' : ' ' + (m.label || '').split(' ')[1])),
        datasets: [
          { label: 'Invoiced', data: months.map(m => Math.round(m.billed)), backgroundColor: one, hoverBackgroundColor: one, ...bar },
          { label: 'Received', data: months.map(m => Math.round(m.received)), backgroundColor: two, hoverBackgroundColor: two, ...bar },
        ],
      },
      options: {
        animation: reduce ? false : { duration: 500 },
        interaction: { mode: 'index', intersect: false },
        layout: { padding: { left: 0, right: 8, top: 4 } },
        scales: {
          x: { grid: { display: false }, border: { display: false }, ticks: { color: text, maxRotation: 0, autoSkip: true } },
          y: { ticks: { color: text, maxTicksLimit: 5, callback: v => formatValue(Number(v), 'inr-compact') }, grid: { color: grid }, border: { display: false, dash: [3, 3] } },
        },
        plugins: { legend: { display: false } },   // the legend is HTML above the chart, with the totals
      },
    };
  }

  /** The tooltip for a month: invoiced and received, in the app's own tooltip markup. */
  readonly moneyTip = (index: number): string => {
    const m = (this.report?.months ?? [])[index];
    if (!m) { return ''; }
    const one = this.token('--chart-series-1', '#008F8A');
    const two = this.token('--chart-series-2', '#BD8230');
    const thisMonth = iso(this.today).slice(0, 7);
    const label = String(m.label ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
    return `<div class="ui-chart-tip"><div class="ui-chart-tip-h">${label}${m.month === thisMonth ? ' · to date' : ''}</div>`
      + `<div class="ui-chart-tip-r"><i style="background:${one}"></i>Invoiced<b>${this.inr(m.billed)}</b></div>`
      + `<div class="ui-chart-tip-r"><i style="background:${two}"></i>Received<b>${this.inr(m.received)}</b></div></div>`;
  };

  /** What the chart shows, in words, for screen readers. */
  get moneyChartLabel(): string {
    const r = this.report;
    return r ? `Invoiced and received by month, ${r.months[0]?.label ?? ''} to ${r.months[r.months.length - 1]?.label ?? ''}: ${this.inr(r.totalBilled)} invoiced, ${this.inr(r.totalReceived)} received in all. The table view lists every month.` : '';
  }

  // ---- print and export ----------------------------------------------------------------------------------------------------

  print(): void {
    window.print();
  }

  async exportExcel(): Promise<void> {
    const r = this.report;
    if (!r || this.loading || this.error) { return; }
    const stat = (s: any) => ({
      Name: s.name, Enquiries: s.enquiries, Open: s.open, Tentative: s.tentative, Confirmed: s.confirmed, Lost: s.lost,
      'Conversion %': s.conversionPercent, 'Value of confirmed (₹)': s.revenue, 'Average per booking (₹)': s.averageValue,
    });
    // Written by the app's own small .xlsx writer (F9: the `xlsx` package carried advisories); the same sheets as before.
    const book: XlsxSheet[] = [];
    const add = (name: string, rows: any[]) => book.push({ name, rows: rows.length ? rows : [{ Note: 'Nothing in this period' }] });

    add('Summary', [
      { Item: 'Period', Value: `${r.from.slice(0, 10)} to ${r.to.slice(0, 10)}` },
      { Item: 'Venue', Value: this.shown.venue },
      { Item: 'Executive', Value: this.shown.executive },
      { Item: 'Enquiries that arrived in the period', Value: r.funnel.enquiries }, { Item: 'Of them confirmed', Value: r.funnel.confirmed },
      { Item: 'Conversion %', Value: r.funnel.conversionPercent }, { Item: 'Of them lost', Value: r.funnel.lost },
      { Item: 'Value of those confirmed (₹)', Value: r.funnel.revenue },
      { Item: 'Invoiced in the period, less credit notes (₹)', Value: r.totalBilled },
      { Item: 'Received in the period, less refunds (₹)', Value: r.totalReceived },
      { Item: 'Overdue now (₹, as of the export date)', Value: r.overdueNow },
    ]);
    add('Sources', r.bySource.map(stat));
    add('Event types', (r.byEventType ?? []).map(stat));
    add('Team', r.byExecutive.map(stat));
    add('Lost reasons', r.lostReasons.map(l => ({ Reason: l.reason, Enquiries: l.count })));
    add('Venue use', r.venueUse.map(v => ({ Venue: v.name, 'Slots booked': v.used, 'Slots available': v.capacity, 'Use %': v.percent })));
    add('Slot use', r.slotUse.map(v => ({ 'Time slot': v.name, 'Booked': v.used, Available: v.capacity, 'Use %': v.percent })));
    add('Money by month', r.months.map(m => ({ Month: m.label, 'Invoiced, less credit notes (₹)': m.billed, 'Received, less refunds (₹)': m.received })));
    add('Next quarter', r.nextQuarter.map(q => ({ Month: q.label, 'Confirmed bookings': q.events, Guests: q.guests, 'Value (₹)': q.value })));
    add('Expected collections', r.expectedCollections.map(e => ({ Month: e.label, 'Expected (₹)': e.amount })));

    FileSaver.saveAs(xlsxBlob(book), `Business_Report_${this.from}_to_${this.to}.xlsx`);
  }
}
