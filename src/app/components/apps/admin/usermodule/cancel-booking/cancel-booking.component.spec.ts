import { ChangeDetectorRef } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from 'src/environments/environment';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { CancelBookingComponent } from './cancel-booking.component';

// Cancelling with the refund sent back through the payment gateway: the API is asked for that, not for a payment mode, and anything
// the gateway did not cover is said rather than hidden behind "Booking cancelled".
describe('CancelBookingComponent refunding through the payment gateway', () => {
  const url = `${environment.backendAPIURL}/Cancellations/event/12`;
  let component: CancelBookingComponent;
  let backend: HttpTestingController;
  let toast: jasmine.SpyObj<ToastService>;
  const record = { eventsId: 12, refundDue: 30000, chargeAmount: 0, refundPaymentId: 40, refundedOnline: 20000, onlineRefundProblem: 'Record the remaining ₹10,000.00 on the Payments screen.' };

  beforeEach(() => {
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'warning']);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        CancelBookingComponent,
        { provide: ModalService, useValue: jasmine.createSpyObj<ModalService>('ModalService', ['open', 'dismissAll']) },
        { provide: ToastService, useValue: toast },
        { provide: PermissionService, useValue: { has: () => true } },
        { provide: ChangeDetectorRef, useValue: { markForCheck: () => {} } },
      ],
    });
    component = TestBed.inject(CancelBookingComponent);
    backend = TestBed.inject(HttpTestingController);
    component.eventId = 12;
  });

  afterEach(() => backend.verify());

  it('asks for refundOnline without a payment mode, and warns about what was not sent back', () => {
    component.reason = 'Family emergency';
    component.percent = 0;
    component.refundModeId = 'online';
    component.confirm();

    const sent = backend.expectOne(r => r.method === 'POST' && r.url === url);
    expect(sent.request.body).toEqual(jasmine.objectContaining({ refundOnline: true, refundModeId: null, chargePercent: 0 }));
    sent.flush(record);

    expect(toast.success).toHaveBeenCalledWith('Booking cancelled', jasmine.stringMatching('20,000 sent back through the payment gateway'));
    expect(toast.warning).toHaveBeenCalledWith('Refund not fully sent', record.onlineRefundProblem, 12000);
  });

  it('sends a payment mode as before, with refundOnline off', () => {
    component.reason = 'Changed venue';
    component.percent = 10;
    component.refundModeId = 3;
    component.confirm();

    const sent = backend.expectOne(r => r.method === 'POST' && r.url === url);
    expect(sent.request.body).toEqual(jasmine.objectContaining({ refundOnline: false, refundModeId: 3 }));
    sent.flush({ ...record, refundedOnline: 0, onlineRefundProblem: null });
    expect(toast.warning).not.toHaveBeenCalled();
  });

  // Review UI-4 (10 Dec 2026): after the share kept was changed, Confirm still cancelled against the old refund figures, and an online
  // refund cannot be taken back.
  it('will not cancel while the figures on screen are for another share kept, and shows only the newest figures', () => {
    const plan = (chargePercent: number, refundEstimate: number) => ({ eventsId: 12, chargePercent, refundEstimate, policyPercent: 10, cannotCancel: null } as any);
    component.plan = plan(10, 27000);
    component.reason = 'Family emergency';
    component.refundModeId = 'online';
    component.percent = 50;
    expect(component.stale).toBeTrue();

    component.confirm();
    backend.expectNone(r => r.method === 'POST' && r.url === url);
    const first = backend.expectOne(r => r.method === 'GET' && r.url.startsWith(`${url}/preview`));
    component.percent = 60;
    component.repreview();
    const second = backend.expectOne(r => r.method === 'GET' && r.url.startsWith(`${url}/preview`));
    second.flush(plan(60, 12000));
    first.flush(plan(50, 15000));            // the older answer arrives last and is ignored
    expect(component.plan!.chargePercent).toBe(60);
    expect(component.stale).toBeFalse();

    component.confirm();
    backend.expectOne(r => r.method === 'POST' && r.url === url).flush({ ...record, refundedOnline: 12000, onlineRefundProblem: null });
  });

  it('names the reason and the share kept when they are wrong, once the button was pressed, and sends nothing', () => {
    component.percent = 120;
    expect([component.reasonWrong, component.percentWrong]).toEqual([false, true]);
    component.confirm();
    expect([component.reasonWrong, component.percentWrong]).toEqual([true, true]);
    backend.expectNone(r => r.method === 'POST');

    component.reason = 'Changed venue';
    component.percent = 10;
    expect([component.reasonWrong, component.percentWrong]).toEqual([false, false]);
  });
});
