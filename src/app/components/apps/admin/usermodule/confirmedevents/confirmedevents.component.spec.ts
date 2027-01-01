import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { Subject, of } from 'rxjs';
import { EventDataService } from 'src/app/shared/services/event-data.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ReportsService } from 'src/app/shared/services/reports.service';
import { ConfirmedeventsComponent } from './confirmedevents.component';

// Review, UI improvement 5 (14 Dec 2026): Confirmed Events showed the furthest date first, with no way to find a booking.
describe('ConfirmedeventsComponent', () => {
  let page: ConfirmedeventsComponent;
  let reports: jasmine.SpyObj<ReportsService>;
  let router: jasmine.SpyObj<Router>;

  function open(address: Record<string, string>): void {
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    reports = jasmine.createSpyObj<ReportsService>('ReportsService', ['getEventsPage', 'getEventdetails']);
    reports.getEventsPage.and.returnValue(of({ items: [], total: 0 }));
    TestBed.resetTestingModule().configureTestingModule({
      providers: [
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(address) } } },
        { provide: ReportsService, useValue: reports },
        { provide: EventDataService, useValue: { getvenue: () => of([{ venueId: 3, venueName: 'Ball Room' }, { venueId: 9, venueName: 'Old', isActive: false }]) } },
        { provide: ModalService, useValue: {} },
        { provide: PermissionService, useValue: { has: () => true } },
      ],
    });
    TestBed.overrideComponent(ConfirmedeventsComponent, { set: { template: '', styleUrls: [] } });
    page = TestBed.createComponent(ConfirmedeventsComponent).componentInstance;
  }

  beforeEach(() => open({}));

  it('opens on the upcoming bookings, soonest first, and offers only the halls in use', () => {
    page.ngOnInit();
    expect(reports.getEventsPage).toHaveBeenCalledWith(2, 1, page.pageSize, jasmine.objectContaining({ when: 'upcoming', order: 'soonest' }));
    expect(page.halls.map(h => h.venueId)).toEqual([3]);
  });

  it('sends the guest, hall and dates to the server, most recent first on Past, and clears them back to page 1', () => {
    page.search = ' asha ';
    page.hallId = 3;
    page.from = '2026-01-01';
    page.setWhen('past');
    expect(reports.getEventsPage).toHaveBeenCalledWith(2, 1, page.pageSize,
      { when: 'past', order: 'newest', search: 'asha', venueId: 3, from: '2026-01-01', to: '' });
    expect(page.narrowed).toBeTrue();
    page.clearFilters();
    expect(page.narrowed).toBeFalse();
    expect(reports.getEventsPage.calls.mostRecent().args[3]).toEqual({ when: 'past', order: 'newest', search: '', venueId: null, from: '', to: '' });
  });

  it('asks nothing while To is before From, and loads again once they are right (CONF-03)', () => {
    open({ from: '2027-01-10', to: '2027-01-01' });
    page.ngOnInit();
    expect(page.datesWrong).toBeTrue();
    expect(reports.getEventsPage).not.toHaveBeenCalled();
    page.to = '2027-01-10';   // one day is a range
    page.load(1);
    expect(page.datesWrong).toBeFalse();
    expect(reports.getEventsPage).toHaveBeenCalledTimes(1);
    expect(page.reportLoading).toBeFalse();
  });

  it('drops an answer on its way when the dates are then put the wrong way round (CONF-03)', () => {
    const late = new Subject<any>();
    page.ngOnInit();
    reports.getEventsPage.and.returnValue(late);
    page.from = '2027-01-10';
    page.load(1);
    page.to = '2027-01-01';
    page.load(1);
    late.next({ items: [{}], total: 1 });
    expect(page.reportdata).toEqual([]);
  });

  it('opens on what the address names, and writes every filter to it (UI-08)', () => {
    open({ tab: 'past', q: 'Asha', hall: '3', from: '2026-01-01', to: 'x', page: '2' });
    reports.getEventsPage.and.returnValue(of({ items: [{}], total: 60 } as any));
    page.ngOnInit();
    expect(reports.getEventsPage).toHaveBeenCalledOnceWith(2, 2, page.pageSize, { when: 'past', order: 'newest', search: 'Asha', venueId: 3, from: '2026-01-01', to: '' });
    page.setWhen('upcoming');
    expect(router.navigate.calls.mostRecent().args[1]!.queryParams).toEqual({ tab: null, q: 'Asha', hall: '3', from: '2026-01-01', to: null, page: null });
    page.clearFilters();
    expect(router.navigate.calls.mostRecent().args[1]!.queryParams).toEqual({ tab: null, q: null, hall: null, from: null, to: null, page: null });
  });
});
