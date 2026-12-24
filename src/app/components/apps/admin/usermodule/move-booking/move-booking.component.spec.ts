import { ChangeDetectorRef } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from 'src/environments/environment';
import { EventDataService } from 'src/app/shared/services/event-data.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { PostponePlan, moveWasRequested } from 'src/app/shared/services/postpone.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { MoveBookingComponent } from './move-booking.component';

// GAP-03 (22 Dec 2026): someone whose edits wait for approval could not move a confirmed booking at all: the Move button was hidden
// from them and the edit refuses a confirmed booking's new date. They now get "Request a move…": the same dialog, and the API files
// the move for approval (202) instead of making it.
describe('MoveBookingComponent asking for a move', () => {
  const url = `${environment.backendAPIURL}/Events/5/postpone`;
  let component: MoveBookingComponent;
  let backend: HttpTestingController;
  let toast: jasmine.SpyObj<ToastService>;
  let granted: string[];
  const close = jasmine.createSpy('close');

  /** The dialog is open with a free new date and a reason, as before pressing the button. */
  function ready(): void {
    component.eventId = 5;
    component.newDate = '2041-02-10';
    component.reason = 'The family asked for a later date';
    component.plan = { canMove: true } as PostponePlan;
    (component as any).ref = { close };
  }

  beforeEach(() => {
    granted = ['events.edit.request'];
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'info', 'error']);
    close.calls.reset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        MoveBookingComponent,
        { provide: ModalService, useValue: jasmine.createSpyObj<ModalService>('ModalService', ['open']) },
        { provide: ToastService, useValue: toast },
        { provide: EventDataService, useValue: {} },
        { provide: PermissionService, useValue: { has: (key: string) => granted.includes(key) } },
        { provide: ChangeDetectorRef, useValue: { markForCheck: () => {} } },
      ],
    });
    component = TestBed.inject(MoveBookingComponent);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('is offered to anyone who may change bookings, and worded as a request when their edits wait for approval', () => {
    expect(component.canMove).toBeTrue();
    expect(component.asksForApproval).toBeTrue();

    granted = ['events.edit.direct', 'events.edit.request'];
    expect(component.canMove).toBeTrue();
    expect(component.asksForApproval).toBeFalse();

    granted = ['events.view'];
    expect(component.canMove).toBeFalse();
  });

  it('says the move was sent for approval when the API files it, and does not say the booking moved', () => {
    ready();
    const moved = jasmine.createSpy('moved');
    const requested = jasmine.createSpy('requested');
    component.moved.subscribe(moved);
    component.requested.subscribe(requested);

    component.confirm();
    const sent = backend.expectOne(url);
    expect(sent.request.method).toBe('POST');
    expect(sent.request.body.newDate).toBe('2041-02-10');
    expect(sent.request.body.reason).toBe('The family asked for a later date');
    sent.flush({ pendingApproval: true, message: 'Your move was sent for approval.' }, { status: 202, statusText: 'Accepted' });

    expect(toast.success).toHaveBeenCalledWith('Sent for approval', 'Your move was sent for approval.');
    expect(requested).toHaveBeenCalled();
    expect(moved).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
    expect(component.saving).toBeFalse();
  });

  it('still reports a move made by someone who changes bookings directly', () => {
    granted = ['events.edit.direct'];
    ready();
    const moved = jasmine.createSpy('moved');
    const requested = jasmine.createSpy('requested');
    component.moved.subscribe(moved);
    component.requested.subscribe(requested);

    component.confirm();
    backend.expectOne(url).flush({ newDate: '2041-02-10T00:00:00', newEndDate: '2041-02-11T00:00:00', instalmentsMoved: 1, tasksMoved: 0, runOfShowMoved: 0, customerTold: false });

    expect(toast.success.calls.mostRecent().args[0]).toBe('Booking moved');
    expect(moved).toHaveBeenCalled();
    expect(requested).not.toHaveBeenCalled();
  });

  it('shows a refused request beside the buttons in the API\'s words', () => {
    ready();
    component.confirm();
    backend.expectOne(url).flush('A change to this booking is waiting for approval. It must be approved or rejected first, so it cannot undo the move.',
      { status: 409, statusText: 'Conflict' });
    expect(component.error).toContain('waiting for approval');
    expect(close).not.toHaveBeenCalled();
  });

  it('tells a request sent for approval from a move made', () => {
    expect(moveWasRequested({ pendingApproval: true, message: 'x' })).toBeTrue();
    expect(moveWasRequested({ newDate: 'a', newEndDate: 'b', instalmentsMoved: 0, tasksMoved: 0, runOfShowMoved: 0, customerTold: false })).toBeFalse();
    expect(moveWasRequested(null)).toBeFalse();
  });

  it('asks for the reason under its box and sends nothing without it', () => {
    ready();
    component.reason = '  ';
    expect(component.reasonWrong).toBeFalse();
    component.confirm();
    expect(component.reasonWrong).toBeTrue();
    backend.expectNone(url);
  });
});
