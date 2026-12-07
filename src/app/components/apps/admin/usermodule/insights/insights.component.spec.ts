import { TestBed } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { InsightReport, InsightsService } from 'src/app/shared/services/insights.service';
import { InsightsComponent } from './insights.component';

// Each filter reloads on change: a slow answer for the filters chosen before must not replace the newer one.
describe('InsightsComponent (filters)', () => {
  let component: InsightsComponent;
  let answers: Subject<InsightReport>[];

  beforeEach(() => {
    answers = [];
    const api = jasmine.createSpyObj<InsightsService>('InsightsService', ['report', 'filters']);
    api.filters.and.returnValue(of({ venues: [], executives: [] }));
    api.report.and.callFake(() => { const s = new Subject<InsightReport>(); answers.push(s); return s.asObservable(); });
    TestBed.configureTestingModule({ providers: [{ provide: InsightsService, useValue: api }] });
    TestBed.overrideComponent(InsightsComponent, { set: { template: '', styleUrls: [] } });
    component = TestBed.createComponent(InsightsComponent).componentInstance;   // ngOnInit is not run
    component.compare = 'none';
    spyOn(component as any, 'buildChart');
    spyOn(component as any, 'resort');
  });

  const report = (enquiries: number) => ({ funnel: { enquiries } } as InsightReport);

  it('draws the newest filters only, even when an older answer arrives last', () => {
    component.venueId = 1;
    component.load();
    component.venueId = 2;
    component.load();
    answers[1].next(report(20)); answers[1].complete();
    answers[0].next(report(10)); answers[0].complete();
    expect(component.report!.funnel.enquiries).toBe(20);
    expect(component.loading).toBeFalse();
  });

  it('shows the API\'s refusal and still loads after it', () => {
    component.load();
    answers[0].error({ error: 'The period is too long.' });
    expect(component.error).toBe('The period is too long.');
    component.load();
    answers[1].next(report(5)); answers[1].complete();
    expect(component.report!.funnel.enquiries).toBe(5);
    expect(component.error).toBeNull();
  });
});
