import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { EventDataService } from 'src/app/shared/services/event-data.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ReportsService } from 'src/app/shared/services/reports.service';
import { ConfirmedeventsComponent } from './confirmedevents.component';

// Review, UI improvement 5 (14 Dec 2026): Confirmed Events showed the furthest date first, with no way to find a booking.
describe('ConfirmedeventsComponent', () => {
  let page: ConfirmedeventsComponent;
  let reports: jasmine.SpyObj<ReportsService>;

  beforeEach(() => {
    reports = jasmine.createSpyObj<ReportsService>('ReportsService', ['getEventsPage', 'getEventdetails']);
    reports.getEventsPage.and.returnValue(of({ items: [], total: 0 }));
    TestBed.configureTestingModule({
      providers: [
        { provide: ReportsService, useValue: reports },
        { provide: EventDataService, useValue: { getvenue: () => of([{ venueId: 3, venueName: 'Ball Room' }, { venueId: 9, venueName: 'Old', isActive: false }]) } },
        { provide: ModalService, useValue: {} },
        { provide: PermissionService, useValue: { has: () => true } },
      ],
    });
    TestBed.overrideComponent(ConfirmedeventsComponent, { set: { template: '', styleUrls: [] } });
    page = TestBed.createComponent(ConfirmedeventsComponent).componentInstance;
  });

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
});
