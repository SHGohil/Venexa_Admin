import { ChangeDetectionStrategy, Component, ElementRef, NgZone, OnDestroy, effect, inject, input, viewChild } from '@angular/core';
import {
  BarController, BarElement, CategoryScale, Chart, ChartConfiguration, ChartType, Filler, LineController, LineElement, LinearScale,
  PointElement, Tooltip, TooltipModel,
} from 'chart.js';

// Only what the app's charts use, so the rest of Chart.js stays out of the bundle.
Chart.register(LineController, BarController, LineElement, BarElement, PointElement, CategoryScale, LinearScale, Filler, Tooltip);
Chart.defaults.font.family = 'Inter, system-ui, sans-serif';
Chart.defaults.font.size = 12;

/** What a chart shows: Chart.js's own configuration, plus its height in pixels. */
export interface VxChartConfig<T extends ChartType = ChartType> {
  type: T;
  data: ChartConfiguration<T>['data'];
  options?: ChartConfiguration<T>['options'];
  height?: number;
}

/**
 * A chart, drawn with Chart.js (MIT). It replaced ApexCharts, whose licence needs a paid OEM licence for a product others use (review
 * GL-1, 15 Dec 2026). A new configuration of the same type morphs the chart drawn already; another type draws it again. `tip`
 * gives the HTML of the tooltip for a column (the app's own .ui-chart-tip markup), shown in a box that follows the pointer.
 */
@Component({
  selector: 'app-vx-chart',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="vx-chart" [style.height.px]="config().height ?? 280"><canvas #canvas></canvas><div #tipBox class="vx-chart-tip" aria-hidden="true"></div></div>`,
  styles: [`
    :host { display: block; }
    .vx-chart { position: relative; width: 100%; }
    .vx-chart-tip {
      position: absolute; top: 0; left: 0; pointer-events: none; opacity: 0; z-index: 2;
      transition: opacity var(--dur-fast, 120ms) ease, transform var(--dur-fast, 120ms) ease;
      background: var(--surface, #fff); color: var(--text, #1d2422); border: 1px solid var(--border, #e2e0d8);
      border-radius: var(--radius-md, 10px); box-shadow: var(--shadow-md, 0 6px 20px rgba(0, 0, 0, .12));
    }
    @media (prefers-reduced-motion: reduce) { .vx-chart-tip { transition: none; } }
  `],
})
export class VxChartComponent implements OnDestroy {
  readonly config = input.required<VxChartConfig>();
  readonly tip = input<((index: number) => string) | null>(null);

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly tipBox = viewChild.required<ElementRef<HTMLDivElement>>('tipBox');
  private readonly zone = inject(NgZone);
  private chart: Chart | null = null;

  constructor() {
    effect(() => {
      const config = this.config();
      this.zone.runOutsideAngular(() => this.draw(config));
    });
  }

  /** The chart as drawn, for tests and for a caller that needs it. */
  get instance(): Chart | null { return this.chart; }

  private draw(config: VxChartConfig): void {
    const options = this.withTooltip(config.options ?? {});
    if (this.chart && (this.chart.config as { type?: string }).type === config.type) {
      // Same kind of chart: change its labels, values and options, and let Chart.js animate between the two.
      this.chart.data.labels = config.data.labels;
      config.data.datasets.forEach((d, i) => {
        const now = this.chart!.data.datasets[i];
        if (now) { Object.assign(now, d); } else { this.chart!.data.datasets.push(d); }
      });
      this.chart.data.datasets.length = config.data.datasets.length;
      this.chart.options = options;
      this.chart.update();
      return;
    }
    this.chart?.destroy();
    this.chart = new Chart(this.canvas().nativeElement, {
      type: config.type,
      data: config.data,
      options: { responsive: true, maintainAspectRatio: false, ...options },
    } as ChartConfiguration);
  }

  /** The app's HTML tooltip in place of the canvas one, when `tip` is given. */
  private withTooltip(options: NonNullable<VxChartConfig['options']>): NonNullable<VxChartConfig['options']> {
    const tip = this.tip();
    if (!tip) { return options; }
    const plugins = (options as { plugins?: Record<string, unknown> }).plugins ?? {};
    return {
      responsive: true, maintainAspectRatio: false,
      ...options,
      plugins: { ...plugins, tooltip: { ...(plugins['tooltip'] as object ?? {}), enabled: false, external: (ctx: { chart: Chart; tooltip: TooltipModel<ChartType> }) => this.place(ctx, tip) } },
    } as NonNullable<VxChartConfig['options']>;
  }

  private place(ctx: { chart: Chart; tooltip: TooltipModel<ChartType> }, tip: (index: number) => string): void {
    const box = this.tipBox().nativeElement;
    const t = ctx.tooltip;
    const point = t.dataPoints?.[0];
    if (t.opacity === 0 || !point) { box.style.opacity = '0'; return; }
    const html = tip(point.dataIndex);
    if (!html) { box.style.opacity = '0'; return; }
    box.innerHTML = html;
    // beside the pointer, kept inside the chart: to the left of it in the right half
    const area = ctx.chart.chartArea;
    const width = box.offsetWidth, height = box.offsetHeight;
    const right = t.caretX > (area.left + area.right) / 2;
    const x = Math.max(0, right ? t.caretX - width - 14 : t.caretX + 14);
    const y = Math.max(0, Math.min(t.caretY - height / 2, ctx.chart.height - height));
    box.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    box.style.opacity = '1';
  }

  ngOnDestroy(): void {
    this.chart?.destroy();
    this.chart = null;
  }
}
