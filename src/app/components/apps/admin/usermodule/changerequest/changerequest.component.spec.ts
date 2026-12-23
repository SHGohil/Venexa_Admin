import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import Swal, { SweetAlertResult } from 'sweetalert2';
import { ChangerequestService } from 'src/app/shared/services/changerequest.service';
import { LeadSourcesService } from 'src/app/shared/services/lead-sources.service';
import { LostReasonsService } from 'src/app/shared/services/lost-reasons.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ReportsService } from 'src/app/shared/services/reports.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { ChangerequestComponent } from './changerequest.component';

// GAP-07: the one who asked is told the answer. Declining asks why, and a decided request stays on the screen for 30 days.
describe('ChangerequestComponent (approvals)', () => {
  let service: jasmine.SpyObj<ChangerequestService>;
  let component: ChangerequestComponent;
  const request = { eventChangeRequestId: 7, eventsId: 3, kind: 'Edit', eventType: null };
  const answer = (isConfirmed: boolean, value?: string) => spyOn(Swal, 'fire').and.returnValue(Promise.resolve({ isConfirmed, value } as SweetAlertResult));
  const settle = () => new Promise(resolve => setTimeout(resolve));
  const sent = () => service.postChagereq.calls.mostRecent().args[1];

  beforeEach(() => {
    service = jasmine.createSpyObj<ChangerequestService>('ChangerequestService', ['getchangerequest', 'getRecentlyDecided', 'postChagereq']);
    service.getchangerequest.and.returnValue(of({ pending: [] }));
    service.getRecentlyDecided.and.returnValue(of({
      pending: [],
      approved: [{ eventChangeRequestId: 1, isApproved: true, eventChangeDateTimeStamp: '2026-12-20T09:00:00Z' },
                 { eventChangeRequestId: 3, isApproved: true, eventChangeDateTimeStamp: '2026-12-22T09:00:00Z' }],
      rejected: [{ eventChangeRequestId: 2, isApproved: false, declineReason: 'Hall booked', eventChangeDateTimeStamp: '2026-12-21T09:00:00Z' }],
    }));
    service.postChagereq.and.returnValue(of(null));
    TestBed.configureTestingModule({
      providers: [
        { provide: ChangerequestService, useValue: service },
        { provide: ModalService, useValue: { open: () => null, dismissAll: () => {} } },
        { provide: ReportsService, useValue: {} },
        { provide: ToastService, useValue: { success: () => {} } },
        { provide: PermissionService, useValue: { has: () => false } },
        { provide: LeadSourcesService, useValue: {} },
        { provide: LostReasonsService, useValue: {} },
      ],
    });
    TestBed.overrideComponent(ChangerequestComponent, { set: { template: '', styleUrls: [] } });
    component = TestBed.createComponent(ChangerequestComponent).componentInstance;
  });

  it('lists approvals and declines together, the newest decision first', () => {
    component.ngOnInit();
    expect(component.recentDecided.map(r => r.eventChangeRequestId)).toEqual([3, 2, 1]);
    expect(component.recentLoading).toBeFalse();
  });

  it('declining sends the reason typed, trimmed, and reloads both lists', async () => {
    answer(true, '  The hall is booked that day  ');
    component.decline(request);
    await settle();
    expect(service.postChagereq).toHaveBeenCalledOnceWith(7, jasmine.anything());
    expect(sent()).toEqual(jasmine.objectContaining({ isApproved: false, declineReason: 'The hall is booked that day' }));
    expect(service.getchangerequest).toHaveBeenCalled();
    expect(service.getRecentlyDecided).toHaveBeenCalled();
  });

  it('declining with the reason left blank sends none', async () => {
    answer(true, '   ');
    component.decline(request);
    await settle();
    expect(sent()).toEqual(jasmine.objectContaining({ isApproved: false, declineReason: null }));
  });

  it('cancelling the question leaves the request waiting', async () => {
    answer(false);
    component.decline(request);
    await settle();
    expect(service.postChagereq).not.toHaveBeenCalled();
  });

  // GAP-14: an emptied budget left the cell blank, which did not tell the approver that it goes.
  it('knows which details a request removes', () => {
    const removing = { ...request, budget: null, guestCount: null, cleared: ['budget'] };
    expect(component.removes(removing, 'budget')).toBeTrue();
    expect(component.removes(removing, 'guestCount')).toBeFalse();
    expect(component.removes(request, 'budget')).toBeFalse();
  });

  it('an approval never carries a decline reason', () => {
    component.post(1, request, 'left over');
    expect(sent()).toEqual(jasmine.objectContaining({ isApproved: true, declineReason: null }));
  });
});
