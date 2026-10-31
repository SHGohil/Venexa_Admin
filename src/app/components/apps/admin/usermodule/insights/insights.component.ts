import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit } from '@angular/core';
import * as FileSaver from 'file-saver';
import * as XLSX from 'xlsx';
import { InsightFilters, InsightReport, InsightsService } from 'src/app/shared/services/insights.service';

type Tab = 'sources' | 'team' | 'lost' | 'venues' | 'money';

function iso(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * The owner's one screen: where enquiries come from and which turn into money, how the team and venues are doing,
 * why enquiries are lost, what is billed and collected, and what is booked and expected next. Filter by dates, venue
 * and executive; export to Excel or print.
 */
@Component({
  selector: 'app-insights',
  templateUrl: './insights.component.html',
  styleUrls: ['./insights.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class InsightsComponent implements OnInit {
  readonly tabs: { id: Tab; label: string }[] = [
    { id: 'sources', label: 'Sources' }, { id: 'team', label: 'Team' }, { id: 'lost', label: 'Lost reasons' },
    { id: 'venues', label: 'Venues' }, { id: 'money', label: 'Money and next quarter' },
  ];

  tab: Tab = 'sources';
  from = iso(new Date(new Date().getFullYear(), new Date().getMonth() - 2, 1));
  to = iso(new Date());
  venueId: number | null = null;
  executive = '';

  filters: InsightFilters = { venues: [], executives: [] };
  report: InsightReport | null = null;
  loading = true;
  error: string | null = null;

  constructor(private api: InsightsService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.api.filters().subscribe({ next: f => { this.filters = f; this.cdr.markForCheck(); }, error: () => {} });
    this.load();
  }

  load(): void {
    this.loading = true;
    this.error = null;
    this.api.report(this.from, this.to, this.venueId ? Number(this.venueId) : null, this.executive).subscribe({
      next: report => { this.report = report; this.loading = false; this.cdr.markForCheck(); },
      error: error => {
        this.loading = false;
        this.error = typeof error?.error === 'string' ? error.error : 'The report could not be loaded.';
        this.cdr.markForCheck();
      },
    });
  }

  /** Quick periods for the date boxes. */
  range(kind: 'month' | 'last30' | 'quarter' | 'year'): void {
    const now = new Date();
    if (kind === 'month') { this.from = iso(new Date(now.getFullYear(), now.getMonth(), 1)); }
    else if (kind === 'last30') { this.from = iso(new Date(now.getTime() - 29 * 864e5)); }
    else if (kind === 'quarter') { this.from = iso(new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1)); }
    else { this.from = iso(new Date(now.getFullYear(), 0, 1)); }
    this.to = iso(now);
    this.load();
  }

  /** A bar's width for a share of the biggest value in its list. */
  width(value: number, max: number): number {
    return max > 0 ? Math.max(2, Math.round(value * 100 / max)) : 0;
  }

  maxOf(values: number[]): number {
    return values.length ? Math.max(...values) : 0;
  }

  get totalNextQuarterValue(): number {
    return (this.report?.nextQuarter ?? []).reduce((sum, q) => sum + q.value, 0);
  }

  get totalExpected(): number {
    return (this.report?.expectedCollections ?? []).reduce((sum, e) => sum + e.amount, 0);
  }

  print(): void {
    window.print();
  }

  exportExcel(): void {
    const r = this.report;
    if (!r) { return; }
    const stat = (s: any) => ({
      Name: s.name, Enquiries: s.enquiries, Open: s.open, Tentative: s.tentative, Confirmed: s.confirmed, Lost: s.lost,
      'Conversion %': s.conversionPercent, 'Revenue (₹)': s.revenue, 'Average per booking (₹)': s.averageValue,
    });
    const book = XLSX.utils.book_new();
    const add = (name: string, rows: any[]) => XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows.length ? rows : [{ Note: 'Nothing in this period' }]), name);

    add('Summary', [
      { Item: 'Period', Value: `${r.from.slice(0, 10)} to ${r.to.slice(0, 10)}` },
      { Item: 'Enquiries', Value: r.funnel.enquiries }, { Item: 'Confirmed', Value: r.funnel.confirmed }, { Item: 'Conversion %', Value: r.funnel.conversionPercent },
      { Item: 'Lost', Value: r.funnel.lost }, { Item: 'Billed (₹)', Value: r.totalBilled }, { Item: 'Collected (₹)', Value: r.totalReceived },
      { Item: 'Overdue now (₹)', Value: r.overdueNow },
    ]);
    add('Sources', r.bySource.map(stat));
    add('Team', r.byExecutive.map(stat));
    add('Lost reasons', r.lostReasons.map(l => ({ Reason: l.reason, Enquiries: l.count })));
    add('Venue use', r.venueUse.map(v => ({ Venue: v.name, 'Slots booked': v.used, 'Slots available': v.capacity, 'Use %': v.percent })));
    add('Slot use', r.slotUse.map(v => ({ 'Time slot': v.name, 'Booked': v.used, Available: v.capacity, 'Use %': v.percent })));
    add('Money by month', r.months.map(m => ({ Month: m.label, 'Billed (₹)': m.billed, 'Collected (₹)': m.received })));
    add('Next quarter', r.nextQuarter.map(q => ({ Month: q.label, 'Confirmed bookings': q.events, Guests: q.guests, 'Value (₹)': q.value })));
    add('Expected collections', r.expectedCollections.map(e => ({ Month: e.label, 'Expected (₹)': e.amount })));

    const buffer: any = XLSX.write(book, { bookType: 'xlsx', type: 'array' });
    FileSaver.saveAs(new Blob([buffer], { type: 'application/octet-stream' }), `Business_Report_${this.from}_to_${this.to}.xlsx`);
  }
}
