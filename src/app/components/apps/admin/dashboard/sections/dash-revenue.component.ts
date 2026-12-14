import { ChangeDetectionStrategy, Component, DOCUMENT, DestroyRef, ViewChild, computed, inject, input, output, signal, untracked } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NgApexchartsModule } from 'ng-apexcharts';
import { SharedModule } from 'src/app/shared/shared.module';
import { ChartComponent } from 'ng-apexcharts';
import { InsightMoney, InsightReport } from 'src/app/shared/services/insights.service';
import { formatValue } from 'src/app/shared/utils/format';
import { Load } from '../dashboard.models';

type Range = 3 | 6 | 12;

/**
 * Billed and collected, month by month (GET Insights, the same figures as Business Reports). Twelve months are loaded
 * once; the 3 / 6 / 12 month switch slices them and morphs the chart in place. The API reports money by month only, so
 * there is no weekly view.
 */
@Component({
  selector: 'app-dash-revenue',
  templateUrl: './dash-revenue.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, SharedModule, NgApexchartsModule],
})
export class DashRevenueComponent {
  private readonly document = inject(DOCUMENT);

  readonly report = input.required<Load<InsightReport>>();
  readonly retry = output<void>();

  readonly ranges: Range[] = [3, 6, 12];
  readonly range = signal<Range>(6);
  readonly today = new Date();

  /** The chart, once drawn: range changes morph it in place instead of destroying and redrawing it. */
  @ViewChild(ChartComponent) private chartRef?: ChartComponent;

  readonly months = computed<InsightMoney[]>(() => {
    const r = this.report();
    const all = r.state === 'ready' ? r.data.months ?? [] : [];
    return all.slice(Math.max(0, all.length - this.range()));
  });
  readonly billed = computed(() => this.months().reduce((s, m) => s + m.billed, 0));
  readonly collected = computed(() => this.months().reduce((s, m) => s + m.received, 0));
  /** Collected as a share of billed, capped at 100% (advances often arrive before the invoice). */
  readonly collectionRate = computed(() => this.billed() > 0 ? Math.min(100, (this.collected() / this.billed()) * 100) : null);
  readonly isEmpty = computed(() => this.months().every(m => !m.billed && !m.received));

  /** Built once, when the report first arrives; a range change then only updates the data (see setRange). */
  /** Bumped when a range change has no drawn chart to morph (the previous range was empty), so the options are rebuilt. */
  private readonly rebuild = signal(0);
  readonly chart = computed(() => { this.rebuild(); return this.report().state === 'ready' ? untracked(() => this.buildChart(this.months())) : null; });

  constructor() {
    // The chart's colours are read from the theme tokens when it is built: switching light / dark rebuilds it.
    const observer = new MutationObserver(() => this.rebuild.update(n => n + 1));
    observer.observe(this.document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    inject(DestroyRef).onDestroy(() => observer.disconnect());
  }

  fmt(v: number): string { return formatValue(v, 'inr-compact'); }
  inr(v: number): string { return formatValue(v, 'inr'); }

  setRange(r: Range): void {
    if (this.range() === r) { return; }
    const chart = this.chartRef;
    const before = this.chart();
    this.range.set(r);
    const months = this.months();
    if (!chart || !before) { this.rebuild.update(n => n + 1); return; }
    // Only the data, the month labels and the axis ceiling change; ng-apexcharts keeps the chart and ApexCharts animates
    // between the two states (dynamicAnimation).
    chart.updateOptions({
      series: this.seriesFor(months),
      xaxis: { ...before.xaxis, categories: months.map(m => this.shortMonth(m)) },
      yaxis: { ...before.yaxis, min: this.niceMin(months), max: this.niceMax(months), tickAmount: this.ticks(months) },
    }, false, true);
  }

  private seriesFor(months: InsightMoney[]) {
    return [
      { name: 'Collected', type: 'area', data: months.map(m => Math.round(m.received)) },
      { name: 'Billed', type: 'line', data: months.map(m => Math.round(m.billed)) },
    ];
  }

  /** A round ceiling a little above the largest month, in four even steps (₹3 L → ₹12 L…). */
  private niceMax(months: InsightMoney[]): number {
    const top = Math.max(0, ...months.map(m => Math.max(m.billed, m.received))) * 1.12;
    if (top <= 0) { return 100000; }
    const raw = top / 4;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map(k => k * mag).find(v => v >= raw) ?? 10 * mag;
    return step * 4;
  }

  /**
   * 0, or below it in the same steps when a month went negative (more refunded than received): the axis started at 0, so such a
   * month was drawn as nothing (review N-FE-54 to N-FE-62).
   */
  private niceMin(months: InsightMoney[]): number {
    const lowest = Math.min(0, ...months.map(m => Math.min(m.billed, m.received)));
    if (lowest >= 0) { return 0; }
    const step = this.niceMax(months) / 4;
    return -Math.ceil((-lowest * 1.12) / step) * step;
  }

  /** Four steps above 0, and as many below as a negative month needs, so the lines stay on round figures. */
  private ticks(months: InsightMoney[]): number {
    return 4 + Math.round(-this.niceMin(months) / (this.niceMax(months) / 4));
  }

  private shortMonth(m: InsightMoney): string { return (m.label || m.month).split(' ')[0]; }

  /** A design token's value, so the chart follows the theme and the motion system. */
  private token(name: string, fallback: string): string {
    return getComputedStyle(this.document.documentElement).getPropertyValue(name).trim() || fallback;
  }

  private ms(name: string, fallback: number): number {
    const raw = this.token(name, '');
    const v = raw.endsWith('ms') ? parseFloat(raw) : raw.endsWith('s') ? parseFloat(raw) * 1000 : NaN;
    return Number.isFinite(v) ? v : fallback;
  }

  private buildChart(months: InsightMoney[]) {
    const teal = this.token('--chart-1', '#008F8A');
    const bronze = this.token('--chart-2', '#BD8230');
    const grid = this.token('--chart-grid', '#E7E5DE');
    const surface = this.token('--surface', '#FFFFFF');
    const thisMonth = `${this.today.getFullYear()}-${String(this.today.getMonth() + 1).padStart(2, '0')}`;
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    return {
      series: this.seriesFor(months),
      chart: {
        type: 'line', height: 280, fontFamily: 'Inter, system-ui, sans-serif', toolbar: { show: false }, zoom: { enabled: false }, parentHeightOffset: 0,
        // draw-in on first render (--motion-data), a short morph when the range changes (--dur-expand); none with reduced motion
        animations: { enabled: !reduce, speed: this.ms('--motion-data', 800), animateGradually: { enabled: true, delay: 90 }, dynamicAnimation: { enabled: !reduce, speed: this.ms('--dur-expand', 350) } },
      },
      colors: [teal, bronze],
      stroke: { curve: 'smooth', width: [2.5, 2], dashArray: [0, 5] },
      fill: { type: ['gradient', 'solid'], gradient: { shadeIntensity: 0, opacityFrom: 0.3, opacityTo: 0.02, stops: [0, 95] } },
      markers: { size: 0, strokeWidth: 2, strokeColors: surface, hover: { size: 5 } },
      dataLabels: { enabled: false },
      legend: { show: false },
      grid: { borderColor: grid, strokeDashArray: 3, padding: { left: 6, right: 8, top: -8 }, xaxis: { lines: { show: false } } },
      xaxis: {
        categories: months.map(m => this.shortMonth(m)),
        axisBorder: { show: false }, axisTicks: { show: false },
        labels: { rotate: 0, hideOverlappingLabels: true, style: { fontSize: '12px' } },
        crosshairs: { stroke: { color: teal, width: 1, dashArray: 3 } },
        tooltip: { enabled: false },
      },
      yaxis: { labels: { formatter: (v: number) => formatValue(v, 'inr-compact'), style: { fontSize: '12px' } }, min: this.niceMin(months), max: this.niceMax(months), tickAmount: this.ticks(months) },
      tooltip: {
        shared: true, intersect: false,
        custom: ({ dataPointIndex }: { dataPointIndex: number }) => {
          const m = this.months()[dataPointIndex];   // the current range, also after an in-place update
          if (!m) { return ''; }
          const rate = m.billed > 0 ? Math.round((m.received / m.billed) * 100) + '% of billed collected' : 'Nothing billed';
          return `<div class="ui-chart-tip"><div class="ui-chart-tip-h">${m.label}${m.month === thisMonth ? ' · to date' : ''}</div>`
            + `<div class="ui-chart-tip-r"><i style="background:${teal}"></i>Collected<b>${this.inr(m.received)}</b></div>`
            + `<div class="ui-chart-tip-r"><i class="ui-dash" style="border-color:${bronze}"></i>Billed<b>${this.inr(m.billed)}</b></div>`
            + `<div class="ui-chart-tip-f">${rate}</div></div>`;
        },
      },
    };
  }
}
