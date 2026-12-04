import { Directive, ElementRef, Input, NgZone, OnChanges, OnDestroy, inject } from '@angular/core';
import { CountFormat, formatValue } from 'src/app/shared/utils/format';

/**
 * The last value each KPI showed in this browser tab, by `vxKey`. A KPI counts up the first time it is seen and when
 * its value changes; coming back to a page whose figures have not changed shows them straight away, so the motion
 * carries information ("this changed") instead of replaying on every visit.
 */
const lastShown = new Map<string, number>();

/** Reads the duration token, so motion timing lives in one place (tokens.css --motion-count). */
function countDuration(el: HTMLElement): number {
  const raw = getComputedStyle(el).getPropertyValue('--motion-count').trim();
  const ms = raw.endsWith('ms') ? parseFloat(raw) : raw.endsWith('s') ? parseFloat(raw) * 1000 : NaN;
  return Number.isFinite(ms) ? ms : 900;
}

/**
 * Counts a KPI up to its value (ease-out cubic, --motion-count ≈ 900 ms), then leaves the exact formatted value.
 * Runs outside Angular's zone: the per-frame text writes never trigger change detection. With
 * prefers-reduced-motion the value is simply written.
 */
@Directive({ selector: '[appCountUp]', standalone: true })
export class CountUpDirective implements OnChanges, OnDestroy {
  @Input('appCountUp') value = 0;
  @Input() vxFormat: CountFormat = 'int';
  /** Identifies the figure across visits (e.g. "dash.enquiries"); without it the figure counts every time. */
  @Input() vxKey?: string;

  private el = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
  private zone = inject(NgZone);
  private shown = 0;
  private frame = 0;

  ngOnChanges(): void {
    cancelAnimationFrame(this.frame);
    const target = Number(this.value) || 0;
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const previous = this.vxKey !== undefined ? lastShown.get(this.vxKey) : undefined;
    if (this.vxKey !== undefined) { lastShown.set(this.vxKey, target); }
    if (reduce || previous === target) {
      this.write(target);
      return;
    }
    const from = previous ?? this.shown;
    const duration = countDuration(this.el);
    const start = performance.now();
    this.zone.runOutsideAngular(() => {
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        this.write(t === 1 ? target : from + (target - from) * eased);
        if (t < 1) { this.frame = requestAnimationFrame(step); }
      };
      this.frame = requestAnimationFrame(step);
    });
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.frame);
  }

  private write(v: number) {
    this.shown = v;
    this.el.textContent = formatValue(v, this.vxFormat);
  }
}
