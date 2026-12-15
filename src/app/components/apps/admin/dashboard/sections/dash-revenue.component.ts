import { ChangeDetectionStrategy, Component, DOCUMENT, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SharedModule } from 'src/app/shared/shared.module';
import { VxChartComponent, VxChartConfig } from 'src/app/shared/components/vx-chart/vx-chart.component';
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
  imports: [CommonModule, SharedModule, VxChartComponent],
})
export class DashRevenueComponent {
  private readonly document = inject(DOCUMENT);

  readonly report = input.required<Load<InsightReport>>();
  readonly retry = output<void>();

  readonly ranges: Range[] = [3, 6, 12];
  readonly range = signal<Range>(6);
  readonly today = new Date();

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

  /**
   * The chart, rebuilt from the months on screen; the chart component morphs the one drawn already into it, so a range change
   * animates instead of redrawing. A theme change bumps `theme` so the colours are read again.
   */
  private readonly theme = signal(0);
  readonly chart = computed<VxChartConfig<'line'> | null>(() => { this.theme(); return this.report().state === 'ready' ? this.buildChart(this.months()) : null; });
  /** The tooltip for a month of the range on screen. */
  readonly tip = (index: number): string => this.tipFor(this.months()[index]);

  constructor() {
    // The chart's colours are read from the theme tokens when it is built: switching light / dark rebuilds it.
    const observer = new MutationObserver(() => this.theme.update(n => n + 1));
    observer.observe(this.document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    inject(DestroyRef).onDestroy(() => observer.disconnect());
  }

  fmt(v: number): string { return formatValue(v, 'inr-compact'); }
  inr(v: number): string { return formatValue(v, 'inr'); }

  setRange(r: Range): void {
    this.range.set(r);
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

  private buildChart(months: InsightMoney[]): VxChartConfig<'line'> {
    const teal = this.token('--chart-1', '#008F8A');
    const bronze = this.token('--chart-2', '#BD8230');
    const grid = this.token('--chart-grid', '#E7E5DE');
    const text = this.token('--chart-text', '#5E6966');
    const surface = this.token('--surface', '#FFFFFF');
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const min = this.niceMin(months), max = this.niceMax(months);
    return {
      type: 'line',
      height: 280,
      data: {
        labels: months.map(m => this.shortMonth(m)),
        datasets: [
          {
            label: 'Collected', data: months.map(m => Math.round(m.received)),
            borderColor: teal, borderWidth: 2.5, tension: 0.4, fill: 'origin',
            // the soft wash under the line, fading to nothing at the axis
            backgroundColor: (ctx) => {
              const area = ctx.chart.chartArea;
              if (!area) { return 'transparent'; }
              const g = ctx.chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
              g.addColorStop(0, this.alpha(teal, 0.3));
              g.addColorStop(0.95, this.alpha(teal, 0.02));
              return g;
            },
            pointRadius: 0, pointHoverRadius: 5, pointBorderWidth: 2, pointBorderColor: surface, pointBackgroundColor: teal,
          },
          {
            label: 'Billed', data: months.map(m => Math.round(m.billed)),
            borderColor: bronze, borderWidth: 2, borderDash: [5, 5], tension: 0.4, fill: false,
            pointRadius: 0, pointHoverRadius: 5, pointBorderWidth: 2, pointBorderColor: surface, pointBackgroundColor: bronze,
          },
        ],
      },
      options: {
        // draw-in on first render (--motion-data), a short morph when the range changes; none with reduced motion
        animation: reduce ? false : { duration: this.ms('--motion-data', 800) },
        transitions: { active: { animation: { duration: reduce ? 0 : this.ms('--dur-expand', 350) } } },
        interaction: { mode: 'index', intersect: false },
        layout: { padding: { left: 0, right: 8, top: 4 } },
        scales: {
          x: { grid: { display: false }, border: { display: false }, ticks: { color: text, maxRotation: 0, autoSkip: true } },
          y: {
            min, max,
            ticks: { color: text, stepSize: (max - min) / this.ticks(months), callback: v => formatValue(Number(v), 'inr-compact') },
            grid: { color: grid }, border: { display: false, dash: [3, 3] },
          },
        },
        plugins: { legend: { display: false } },
      },
    };
  }

  private tipFor(m: InsightMoney | undefined): string {
    if (!m) { return ''; }
    const teal = this.token('--chart-1', '#008F8A');
    const bronze = this.token('--chart-2', '#BD8230');
    const thisMonth = `${this.today.getFullYear()}-${String(this.today.getMonth() + 1).padStart(2, '0')}`;
    const rate = m.billed > 0 ? Math.round((m.received / m.billed) * 100) + '% of billed collected' : 'Nothing billed';
    return `<div class="ui-chart-tip"><div class="ui-chart-tip-h">${escapeHtml(m.label)}${m.month === thisMonth ? ' · to date' : ''}</div>`
      + `<div class="ui-chart-tip-r"><i style="background:${teal}"></i>Collected<b>${this.inr(m.received)}</b></div>`
      + `<div class="ui-chart-tip-r"><i class="ui-dash" style="border-color:${bronze}"></i>Billed<b>${this.inr(m.billed)}</b></div>`
      + `<div class="ui-chart-tip-f">${rate}</div></div>`;
  }

  /** A colour token with some transparency (tokens are hex or rgb()). */
  private alpha(color: string, a: number): string {
    const hex = color.replace('#', '');
    if (/^[0-9a-f]{6}$/i.test(hex)) {
      const n = parseInt(hex, 16);
      return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
    }
    return `color-mix(in srgb, ${color} ${Math.round(a * 100)}%, transparent)`;
  }
}

function escapeHtml(text: string | null | undefined): string {
  return String(text ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
