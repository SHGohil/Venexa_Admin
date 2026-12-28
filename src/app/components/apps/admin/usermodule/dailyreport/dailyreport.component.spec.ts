import { NO_ERRORS_SCHEMA } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Subject, of } from 'rxjs';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ReportsService } from 'src/app/shared/services/reports.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { DailyreportComponent } from './dailyreport.component';

/**
 * Review N-UI-3 (13 Dec 2026): a save on the History tab or in date-search results reloaded the upcoming list in their place, so
 * the row just edited vanished. The list on screen is loaded again instead.
 */
describe('DailyreportComponent after a save', () => {
  let page: DailyreportComponent;
  let reports: jasmine.SpyObj<ReportsService>;

  beforeEach(() => {
    reports = jasmine.createSpyObj<ReportsService>('ReportsService', ['getDailyquery']);
    reports.getDailyquery.and.returnValue(of([]) as any);
    TestBed.configureTestingModule({
      declarations: [DailyreportComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ReportsService, useValue: reports },
        { provide: ToastService, useValue: jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error']) },
        { provide: ModalService, useValue: jasmine.createSpyObj<ModalService>('ModalService', ['open', 'dismissAll']) },
        { provide: PermissionService, useValue: { has: () => false, canEditEvents: true } }],
    });
    TestBed.overrideTemplate(DailyreportComponent, '');
    page = TestBed.createComponent(DailyreportComponent).componentInstance;
  });

  it('stays on the History tab', () => {
    page.setActiveTab('history');
    reports.getDailyquery.calls.reset();

    page.onEventSaved();

    expect(reports.getDailyquery).toHaveBeenCalledOnceWith(0, { when: 'past' });
  });

  it('runs the date search again', () => {
    page.setActiveTab('confirmed');
    page.startDate = '2027-02-01';
    page.endDate = '2027-02-10';
    page.filterData();
    reports.getDailyquery.calls.reset();

    page.onEventSaved();

    expect(reports.getDailyquery).toHaveBeenCalledOnceWith(2, { from: '2027-02-01', to: '2027-02-10', when: undefined });
  });

  it('reloads an upcoming tab as before', () => {
    page.setActiveTab('tentative');
    reports.getDailyquery.calls.reset();

    page.onEventSaved();

    expect(reports.getDailyquery).toHaveBeenCalledOnceWith(1, { when: 'upcoming' });
  });
});

/** Review N-FE-16 to N-FE-29 (12 Dec 2026). */
describe('DailyreportComponent lists', () => {
  let page: DailyreportComponent;
  let reports: jasmine.SpyObj<ReportsService>;

  beforeEach(() => {
    reports = jasmine.createSpyObj<ReportsService>('ReportsService', ['getDailyquery']);
    TestBed.configureTestingModule({
      declarations: [DailyreportComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ReportsService, useValue: reports },
        { provide: ToastService, useValue: jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error']) },
        { provide: ModalService, useValue: jasmine.createSpyObj<ModalService>('ModalService', ['open', 'dismissAll']) },
        { provide: PermissionService, useValue: { has: () => false, canEditEvents: true } }],
    });
    TestBed.overrideTemplate(DailyreportComponent, '');
    page = TestBed.createComponent(DailyreportComponent).componentInstance;
  });

  it('keeps a booking of several days that began yesterday at the top of the upcoming list', () => {
    const at = (offset: number) => { const d = new Date(); d.setDate(d.getDate() + offset); return d.toISOString(); };
    page.reportdata = [
      { eventsId: 1, eventDate: at(5) },
      { eventsId: 2, eventDate: at(-1), eventEndDate: at(1) },
      { eventsId: 3, eventDate: at(-2), eventEndDate: at(-1) },
    ];
    page.dateFilter();
    expect(page.reportdata.map((r: any) => r.eventsId)).toEqual([2, 1]);
  });

  // GAP-12: an enquiry with no date yet is new work. Read as 1 Jan 1970 it dropped out of Enquiries and stayed in History.
  it('keeps an enquiry with no date yet in the upcoming list, at the top of Soonest first', () => {
    const at = (offset: number) => { const d = new Date(); d.setDate(d.getDate() + offset); return d.toISOString(); };
    page.activeTab = 'all';
    page.reportdata = [
      { eventsId: 1, eventDate: at(5) },
      { eventsId: 4, eventDate: null, eventEndDate: null },
      { eventsId: 2, eventDate: at(-1), eventEndDate: at(1) },
    ];
    page.dateFilter();
    expect(page.reportdata.map((r: any) => r.eventsId)).toEqual([2, 1, 4]);
    expect(page.filteredRows.map((r: any) => r.eventsId)).toEqual([4, 2, 1]);
    expect(page.hasUndated).toBeTrue();
  });

  it('leaves an enquiry with no date out of History', () => {
    reports.getDailyquery.and.returnValue(of([
      { eventsId: 7, eventDate: '2020-05-05T00:00:00' },
      { eventsId: 8, eventDate: null },
    ]) as any);
    page.fullhistory(0);
    expect(page.reportdata.map((r: any) => r.eventsId)).toEqual([7]);
    expect(page.hasUndated).toBeFalse();
  });

  it('shows only the answer for the tab chosen last', () => {
    const first = new Subject<any[]>(), second = new Subject<any[]>();
    reports.getDailyquery.and.returnValues(first as any, second as any);
    page.getreport(0);
    page.getreport(1);

    second.next([{ eventsId: 20, eventDate: new Date().toISOString() }]);
    first.next([{ eventsId: 10, eventDate: new Date().toISOString() }]);

    expect(page.reportdata.map((r: any) => r.eventsId)).toEqual([20]);
  });

  it('offers the last three years on the year strip', () => {
    expect(page.years).toContain(new Date().getFullYear() - 1);
  });
});

// Review, UI improvement 3 (14 Dec 2026): Back from a booking opened the Daily Report on Enquiries, page 1, with every filter cleared.
describe('DailyreportComponent address', () => {
  let reports: jasmine.SpyObj<ReportsService>;
  let navigate: jasmine.Spy;
  let shown: ComponentFixture<DailyreportComponent>;

  function open(query: Record<string, string>): DailyreportComponent {
    TestBed.configureTestingModule({
      declarations: [DailyreportComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } },
        { provide: ReportsService, useValue: reports },
        { provide: ToastService, useValue: jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error']) },
        { provide: ModalService, useValue: jasmine.createSpyObj<ModalService>('ModalService', ['open', 'dismissAll']) },
        { provide: PermissionService, useValue: { has: () => false, canEditEvents: true } }],
    });
    TestBed.overrideTemplate(DailyreportComponent, '');
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    shown = TestBed.createComponent(DailyreportComponent);
    shown.componentInstance.ngOnInit();
    return shown.componentInstance;
  }

  beforeEach(() => {
    reports = jasmine.createSpyObj<ReportsService>('ReportsService', ['getDailyquery']);
    reports.getDailyquery.and.returnValue(of(Array.from({ length: 60 }, (_, i) => ({ eventsId: i, eventDate: '2099-01-01', personName: 'Ravi' }))) as any);
  });

  it('opens on the tab, filters and page the address names', () => {
    const page = open({ tab: 'confirmed', q: 'asha', hall: '3', exec: 'Ravi', sort: 'created', page: '2' });
    expect(page.activeTab).toBe('confirmed');
    expect(reports.getDailyquery).toHaveBeenCalledWith(2, { when: 'upcoming' });
    expect([page.search, page.hallId, page.seleted_value, page.sort, page.pg.page]).toEqual(['asha', 3, 'Ravi', 'created', 2]);
  });

  it('runs the date search the address names, on its tab', () => {
    const page = open({ tab: 'history', from: '2026-01-01', to: '2026-03-31' });
    expect(reports.getDailyquery).toHaveBeenCalledWith(0, { from: '2026-01-01', to: '2026-03-31', when: 'past' });
    expect(page.searched).toBeTrue();
  });

  it('writes the tab, filters, range and page back to the address, leaving out the defaults', () => {
    const page = open({});
    page.setActiveTab('lost');
    page.search = ' Asha ';
    page.pg.page = 3;
    page.remember();
    expect(navigate.calls.mostRecent().args[1].queryParams).toEqual({ tab: 'lost', q: 'Asha', hall: null, exec: null, sort: null, from: null, to: null, page: '3' });
  });

  it('keeps the page where it is while someone searches, and goes to the top when the page is turned (UI-08)', () => {
    const page = open({});
    page.search = 'Asha';
    page.remember();
    expect(navigate.calls.mostRecent().args[1].scroll).toBe('manual');
    page.pg.page = 2;
    page.remember(true);
    expect(navigate.calls.mostRecent().args[1].scroll).toBe('after-transition');
  });

  // Review of the release branch (28 Dec 2026): "Search dates", then another page, and the answer brought the person back.
  it('does not bring the person back when a date search answers after they left', () => {
    const page = open({});
    const found = new Subject<any>();
    reports.getDailyquery.and.returnValue(found as any);
    page.startDate = '2027-02-01';
    page.endDate = '2027-02-10';
    page.filterData();
    navigate.calls.reset();
    shown.destroy();
    found.next([]);
    expect(navigate).not.toHaveBeenCalled();
  });
});
