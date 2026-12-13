import { NO_ERRORS_SCHEMA } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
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
