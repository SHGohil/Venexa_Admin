import { ChangeDetectorRef } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import Swal from 'sweetalert2';
import { environment } from 'src/environments/environment';
import { BillingService } from 'src/app/shared/services/billing.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { PortalService } from 'src/app/shared/services/portal.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { newRequestId } from 'src/app/shared/utils/request-id';
import { PaymentLedgerComponent } from './payment-ledger.component';

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('newRequestId', () => {
  it('makes a different version 4 GUID each time', () => {
    const a = newRequestId();
    const b = newRequestId();
    expect(a).toMatch(GUID);
    expect(b).toMatch(GUID);
    expect(a).not.toBe(b);
  });

  it('still makes one where crypto.randomUUID is missing (a page served over plain HTTP)', () => {
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true });
    try {
      expect(newRequestId()).toMatch(GUID);
    } finally {
      delete (crypto as any).randomUUID;   // the prototype's method shows through again
    }
    expect(typeof crypto.randomUUID).toBe('function');
  });
});

// F8: one idempotency key per opening of the record dialog, sent with every Save of it, so a retry after a lost answer
// cannot record the money twice.
describe('PaymentLedgerComponent recording a payment', () => {
  const paymentsUrl = `${environment.backendAPIURL}/Payments`;
  let component: PaymentLedgerComponent;
  let backend: HttpTestingController;
  let modal: jasmine.SpyObj<ModalService>;

  const row = { paymentId: 7, eventsId: 12, kind: 'Payment', amount: 5000, receiptNumber: 'RC-0007' };

  beforeEach(() => {
    modal = jasmine.createSpyObj<ModalService>('ModalService', ['open', 'dismissAll']);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        PaymentLedgerComponent,
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '12' }) } } },
        { provide: ModalService, useValue: modal },
        { provide: ToastService, useValue: jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error']) },
        { provide: PermissionService, useValue: { has: () => false } },
        { provide: PortalService, useValue: {} },
        { provide: BillingService, useValue: {} },
        { provide: ChangeDetectorRef, useValue: { markForCheck: () => {} } },
      ],
    });
    spyOn(Swal, 'fire');
    component = TestBed.inject(PaymentLedgerComponent);
    backend = TestBed.inject(HttpTestingController);
    component.ngOnInit();
    backend.expectOne(`${paymentsUrl}/event/12`).flush({ balance: 0, payments: [], plan: [] });
  });

  afterEach(() => backend.verify());

  const fill = () => component.form.patchValue({ kind: 'Payment', amount: 5000, paymentModeId: 1 });
  const save = () => { component.saveRecord(); return backend.expectOne(r => r.method === 'POST' && r.url === paymentsUrl); };

  it('sends the same requestId when Save is pressed again after a failed attempt', () => {
    component.openRecord({});
    fill();

    const first = save();
    const key = first.request.body.requestId;
    expect(key).toMatch(GUID);
    first.flush(null, { status: 0, statusText: 'Unknown Error' });   // the answer was lost: was it recorded or not?

    const retry = save();
    expect(retry.request.body.requestId).toBe(key);
    retry.flush(row, { status: 200, statusText: 'OK' });   // the API recognises the key and answers with the first payment
    backend.expectOne(`${paymentsUrl}/event/12`).flush({ balance: 0, payments: [row], plan: [] });

    expect(modal.dismissAll).toHaveBeenCalled();   // a 200 is a success like the 201
  });

  it('uses a new requestId after a success, and for each opening of the dialog', () => {
    component.openRecord({});
    const opened = component.recordRequest.value;
    fill();
    const first = save();
    expect(first.request.body.requestId).toBe(opened);
    first.flush(row, { status: 201, statusText: 'Created' });
    backend.expectOne(`${paymentsUrl}/event/12`).flush({ balance: 0, payments: [row], plan: [] });
    expect(component.recordRequest.value).not.toBe(opened);   // renewed after the success

    component.openRecord({}, 'Refund');
    const reopened = component.recordRequest.value;
    expect(reopened).not.toBe(opened);
    component.form.patchValue({ amount: 100, paymentModeId: 1 });
    const refund = save();
    expect(refund.request.body.kind).toBe('Refund');
    expect(refund.request.body.requestId).toBe(reopened);
    refund.flush('Refused for a reason.', { status: 400, statusText: 'Bad Request' });
  });
});
