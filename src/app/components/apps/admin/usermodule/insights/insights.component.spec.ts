import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { Subject, of } from 'rxjs';
import { InsightFilters, InsightReport, InsightsService } from 'src/app/shared/services/insights.service';
import { change } from '../../dashboard/dashboard.models';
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
    TestBed.configureTestingModule({
      providers: [
        { provide: InsightsService, useValue: api },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
        { provide: Router, useValue: jasmine.createSpyObj<Router>('Router', ['navigate']) },
      ],
    });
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

describe('InsightsComponent (address, dates and small texts)', () => {
  let api: jasmine.SpyObj<InsightsService>;
  let router: jasmine.SpyObj<Router>;
  let lists: Subject<InsightFilters>;
  const known: InsightFilters = { venues: [{ venueId: 3, name: 'Lawn' }], executives: ['priya.sales'] };
  const written = () => router.navigate.calls.mostRecent().args[1]!.queryParams;

  function open(address: Record<string, string> = {}): InsightsComponent {
    lists = new Subject<InsightFilters>();
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    api = jasmine.createSpyObj<InsightsService>('InsightsService', ['report', 'filters']);
    api.filters.and.returnValue(lists);
    api.report.and.callFake(() => of({ funnel: { enquiries: 1 } } as InsightReport));
    TestBed.configureTestingModule({
      providers: [
        { provide: InsightsService, useValue: api }, { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(address) } } },
      ],
    });
    TestBed.overrideComponent(InsightsComponent, { set: { template: '', styleUrls: [] } });
    const component = TestBed.createComponent(InsightsComponent).componentInstance;
    spyOn(component as any, 'buildChart');
    spyOn(component as any, 'resort');
    component.ngOnInit();
    return component;
  }

  // INS-02 (1 Jan 2027): Back and a reload went to Everyone, All venues and the usual period.
  it('opens the report its address names, with the names of the hall and the person', () => {
    const component = open({ from: '2026-10-01', to: '2026-10-31', venue: '3', executive: 'priya.sales', compare: 'none', tab: 'team' });
    expect(api.report).not.toHaveBeenCalled();   // the hall's name comes with the lists
    lists.next(known);
    expect(api.report.calls.allArgs()).toEqual([['2026-10-01', '2026-10-31', 3, 'priya.sales']]);
    expect([component.compare, component.tab, component.shown]).toEqual(['none', 'team', { venue: 'Lawn', executive: 'priya.sales' }]);
    expect(router.navigate).not.toHaveBeenCalled();   // the address says so already
  });

  it('leaves out what the address names but the lists do not have', () => {
    const component = open({ venue: '99', executive: 'someone.gone', compare: 'always', tab: 'nothing', from: 'yesterday' });
    lists.next(known);
    expect([component.venueId, component.executive, component.compare, component.tab]).toEqual([null, '', 'previous', 'sources']);
    expect(component.filtered).toBeFalse();
    expect(written()).toEqual({ from: null, to: null, venue: null, executive: null, compare: null, tab: null });
  });

  it('still shows the report when the lists do not arrive', () => {
    open({ executive: 'priya.sales' });
    lists.error({ status: 500 });
    expect(api.report.calls.mostRecent().args[3]).toBe('priya.sales');
  });

  it('keeps what was chosen in the address, and the usual report out of it', () => {
    const component = open();
    lists.next(known);
    expect(router.navigate).not.toHaveBeenCalled();
    Object.assign(component, { from: '2026-11-01', to: '2026-11-30', venueId: 3, executive: 'priya.sales', compare: 'lastYear' });
    component.load();
    component.selectTab('lost');
    expect(written()).toEqual({ from: '2026-11-01', to: '2026-11-30', venue: '3', executive: 'priya.sales', compare: 'lastYear', tab: 'lost' });
    component.reset();
    expect(written()).toEqual({ from: null, to: null, venue: null, executive: null, compare: null, tab: 'lost' });
  });

  // INS-03 (1 Jan 2027): a cleared date said "The value '' is invalid.", and so did a year of five digits, which a date box takes.
  for (const [from, to, why] of [
    ['', '2026-12-31', 'Choose the first and last day.'],
    ['2026-12-01', '', 'Choose the first and last day.'],
    ['12026-12-01', '12026-12-31', 'Choose a period of up to 366 days that is not so far ahead.'],
  ]) {
    it(`asks for other dates instead of sending "${from}" to "${to}"`, () => {
      const component = open();
      const late = new Subject<InsightReport>();
      api.report.and.returnValue(late);
      component.load();
      const asked = api.report.calls.count();
      Object.assign(component, { from, to });
      component.load();
      expect(api.report.calls.count()).toBe(asked);
      expect([component.error, component.refused, component.loading]).toEqual([why, true, false]);
      late.next({ funnel: { enquiries: 9 } } as InsightReport); late.complete();   // the answer for the days before is not for these
      expect(component.error).toBe(why);
      expect(component.report!.funnel.enquiries).toBe(1);
    });
  }

  // INS-04 (1 Jan 2027)
  it('offers Reset for "Compare with" alone, and puts it back', () => {
    const component = open();
    expect(component.filtered).toBeFalse();
    for (const choice of ['none', 'lastYear'] as const) {
      component.compare = choice;
      expect(component.filtered).withContext(choice).toBeTrue();
      component.reset();
      expect(component.compare).toBe('previous');
      expect(component.filtered).toBeFalse();
    }
  });

  // INS-05 (1 Jan 2027): "▼ -67.6 pts" beside "▼ 59%"
  it('writes a change in points without a sign, as it writes the others', () => {
    const component = open();
    expect(component.changeText(change(20, 87.6), true)).toBe('67.6 pts');
    expect(component.changeText(change(50, 20), true)).toBe('30 pts');
    expect(component.changeText(change(50, 50), true)).toBe('no change');
    expect(component.changeText(change(41, 100), false)).toBe('59%');
  });

  // In January "This month", "This quarter" and "This year" are the same days: "This year" lit "This month".
  it('shows the quick period that was pressed, also where two are the same days', () => {
    jasmine.clock().install();
    try {
      jasmine.clock().mockDate(new Date(2027, 0, 20));
      const component = open();
      for (const kind of ['year', 'quarter', 'month'] as const) {
        component.range(kind);
        expect(component.activePreset).toBe(kind);
      }
      component.range('year');
      component.from = '2026-12-01'; component.to = '2026-12-31';
      expect(component.activePreset).toBe('lastMonth');
    } finally { jasmine.clock().uninstall(); }
  });
});
