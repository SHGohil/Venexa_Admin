import { NO_ERRORS_SCHEMA } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from 'src/environments/environment';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { EditeventComponent } from './editevent.component';

/**
 * Review N-UI-1 (12 Dec 2026): an enquiry saved without a date could never be saved again from this dialog. Its first day was
 * locked, Save sent '' and the API refused it, and Move booking needs a date to move from.
 */
describe('EditeventComponent with an enquiry that has no date yet', () => {
  const saveUrl = `${environment.backendAPIURL}/Events/31`;
  let component: EditeventComponent;
  let backend: HttpTestingController;

  const enquiry = (eventDate: string | null, eventStatusId = 0) => ({
    eventsId: 31, rowVersion: 'AAAA', personName: 'Asha', guestName: 'Ravi', phonenumber: '9811111111', eventDate, eventEndDate: eventDate,
    eventType: { eventTypeId: 1 }, eventStatusId, venueIds: '6', eventTimeIdslist: [{ eventTimeId: 2 }], comment: 'Wants a stage',
  });

  const open = (event: any) => {
    component = TestBed.createComponent(EditeventComponent).componentInstance;
    component.event = event;
    component.ngOnInit();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [EditeventComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ToastService, useValue: jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error']) },
        { provide: ModalService, useValue: jasmine.createSpyObj<ModalService>('ModalService', ['open', 'dismissAll']) },
        { provide: PermissionService, useValue: { has: () => false } }],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  it('lets the first day be chosen, and saves an Open enquiry still without one as null', () => {
    open(enquiry(null));
    expect(component.undated).toBeTrue();
    expect(component.form.controls.eventDate.enabled).toBeTrue();

    component.save();
    const sent = backend.expectOne(r => r.method === 'POST' && r.url === saveUrl);
    expect(sent.request.body).toEqual(jasmine.objectContaining({ eventDate: null, eventEndDate: null, comment: 'Wants a stage' }));
  });

  it('sends the day chosen, and asks for one before making the enquiry Tentative', () => {
    open(enquiry(null));
    component.form.controls.eventStatusId.setValue('1');
    component.save();
    backend.expectNone(r => r.method === 'POST' && r.url === saveUrl);
    expect(component.form.controls.eventDate.hasError('required')).toBeTrue();

    component.form.controls.eventDate.setValue('2027-02-14');
    component.save();
    const sent = backend.expectOne(r => r.method === 'POST' && r.url === saveUrl);
    expect(sent.request.body).toEqual(jasmine.objectContaining({ eventDate: '2027-02-14', eventEndDate: '2027-02-14', eventStatusId: 1 }));
  });

  // Review N-UI-4 (13 Dec 2026): extending the hold changed the booking, and the form's next save was refused as someone else's change.
  it('saves with the version the booking has after its hold was extended', () => {
    open(enquiry('2027-03-01T00:00:00', 1));
    component.onHoldExtended({ holdExpiresAt: '2027-02-20T00:00:00Z', rowVersion: 'BBBB' });

    component.save();
    const sent = backend.expectOne(r => r.method === 'POST' && r.url === saveUrl);
    expect(sent.request.body).toEqual(jasmine.objectContaining({ rowVersion: 'BBBB' }));
  });

  it('keeps the first day locked on a booking that already has one', () => {
    open(enquiry('2027-03-01T00:00:00'));
    expect(component.undated).toBeFalse();
    expect(component.form.controls.eventDate.disabled).toBeTrue();
  });
});
