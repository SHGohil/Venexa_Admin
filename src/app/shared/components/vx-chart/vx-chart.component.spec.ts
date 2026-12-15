import { TestBed } from '@angular/core/testing';
import { VxChartComponent, VxChartConfig } from './vx-chart.component';

// Review GL-1 (15 Dec 2026): the charts moved from ApexCharts (paid OEM licence for a product others use) to Chart.js (MIT).
describe('VxChartComponent', () => {
  function line(values: number[]): VxChartConfig<'line'> {
    return {
      type: 'line', height: 200,
      data: { labels: values.map((_, i) => `M${i + 1}`), datasets: [{ label: 'Collected', data: values }] },
      options: { animation: false },
    };
  }

  it('draws the chart, morphs it in place for new figures, and draws it again for another type', () => {
    const fixture = TestBed.createComponent(VxChartComponent);
    fixture.componentRef.setInput('config', line([1, 2, 3]));
    fixture.detectChanges();
    const chart = fixture.componentInstance.instance!;
    expect(chart).toBeTruthy();
    expect(chart.data.labels).toEqual(['M1', 'M2', 'M3']);

    fixture.componentRef.setInput('config', line([4, 5, 6, 7, 8, 9]));
    fixture.detectChanges();
    expect(fixture.componentInstance.instance).toBe(chart);                 // the same chart, updated
    expect(chart.data.datasets[0].data).toEqual([4, 5, 6, 7, 8, 9]);

    fixture.componentRef.setInput('config', { ...line([1]), type: 'bar' } as VxChartConfig);
    fixture.detectChanges();
    expect(fixture.componentInstance.instance).not.toBe(chart);
    expect((fixture.componentInstance.instance!.config as { type?: string }).type).toBe('bar');

    fixture.destroy();
  });

  it('shows the app tooltip for the column under the pointer', () => {
    const fixture = TestBed.createComponent(VxChartComponent);
    fixture.componentRef.setInput('config', line([10, 20, 30]));
    fixture.componentRef.setInput('tip', (i: number) => `<div class="ui-chart-tip">Month ${i + 1}</div>`);
    fixture.detectChanges();
    const chart = fixture.componentInstance.instance!;
    chart.tooltip!.setActiveElements([{ datasetIndex: 0, index: 1 }], { x: 0, y: 0 });
    chart.update();
    const box = (fixture.nativeElement as HTMLElement).querySelector('.vx-chart-tip') as HTMLElement;
    expect(box.textContent).toContain('Month 2');
    expect(box.style.opacity).toBe('1');
    fixture.destroy();
  });
});
