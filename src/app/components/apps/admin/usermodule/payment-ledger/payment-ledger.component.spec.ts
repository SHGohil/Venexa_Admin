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
import { localDay } from 'src/app/shared/utils/local-day';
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

  // Review N-FE-8 (13 Dec 2026): the new plan opens with two blank rows, and Save then did nothing anyone could see.
  it('says what is missing in each instalment instead of saving the plan silently', () => {
    component.openPlan({});
    component.steps.at(0).patchValue({ amount: 20000, dueDate: '2027-01-10' });   // the Advance row is complete; Final payment is blank

    component.savePlan();

    backend.expectNone(r => r.method === 'POST' || r.method === 'PUT');
    const wrong = () => component.steps.controls.map(s => Object.keys(s.controls).filter(name => component.wrong(s.get(name))));
    expect(wrong()).toEqual([[], ['amount', 'dueDate']]);
    component.removeStep(1);
    expect(wrong()).toEqual([[]]);
  });

  // UI-13 (24 Dec 2026): the TDS boxes were checked in a pop-up that named neither, and an amount of 0 stayed refused once TDS was ticked.
  it('asks for the section and the TDS only while the TDS box is ticked, and then takes an amount of 0', () => {
    const c = component.form.controls;
    const wrong = () => Object.entries(c).filter(([, control]) => component.wrong(control)).map(([name]) => name);
    component.openRecord({});
    component.form.patchValue({ kind: 'Payment', amount: 0, paymentModeId: 1 });
    component.saveRecord();
    expect(wrong()).toEqual(['amount']);

    c.tds.setValue(true);
    component.saveRecord();
    expect(wrong()).toEqual(['tdsSection', 'tdsAmount']);

    c.tdsSection.setValue(0);
    c.tdsAmount.setValue(500);
    expect(component.form.valid).toBe(true);
    c.tds.setValue(false);
    expect(wrong()).toEqual(['amount']);
    backend.expectNone(r => r.method === 'POST');
  });

  // PAY-01 (1 Jan 2027): a payment dated 2002 was saved without a question, and a saved payment cannot be edited.
  it('refuses a day of long ago, and asks once about one that may be wrong', async () => {
    jasmine.clock().install().mockDate(new Date(2027, 0, 20, 12));
    try {
      const answers = [false, true];
      const closed: (() => void)[] = [];
      const asked = (Swal.fire as jasmine.Spy).and.callFake((o: any) => { if (o.didClose) { closed.push(o.didClose); } return Promise.resolve({ isConfirmed: answers.shift() }); });
      component.ledger = { balance: 5000, payments: [], plan: [], bookedOn: '2027-01-10T00:00:00' } as any;
      component.openRecord({});
      fill();
      component.form.patchValue({ receivedOn: '2002-12-26' });
      component.saveRecord();
      expect(component.wrong(component.form.controls.receivedOn)).toBeTrue();
      expect(asked).not.toHaveBeenCalled();

      component.form.patchValue({ receivedOn: '2027-01-09' });
      component.saveRecord();
      await Promise.resolve();
      closed.pop()!();
      expect(asked).toHaveBeenCalledTimes(1);
      backend.expectNone(r => r.method === 'POST');   // "Change the date"

      component.saveRecord();
      await Promise.resolve();
      backend.expectNone(r => r.method === 'POST');   // not before the question has closed
      closed.pop()!();
      const sent = backend.expectOne(r => r.method === 'POST');
      expect(sent.request.body.receivedOn).toBe('2027-01-09');
      sent.flush(null, { status: 0, statusText: 'Unknown Error' });
      asked.calls.reset();
      save().flush(null, { status: 0, statusText: 'Unknown Error' });   // the same day is not asked about twice
      expect(asked.calls.allArgs().map(([o]) => o.icon)).toEqual(['error']);

      component.form.patchValue({ receivedOn: '2027-01-10' });   // the day it was made
      save();
    } finally { jasmine.clock().uninstall(); }
  });

  // PAY-04 (1 Jan 2027): an instalment due in 2016 or in 2036 was saved without a word. It is only pointed out, never refused.
  it('warns about a due date in the past or after the event, and still saves it', () => {
    const day = (ahead: number) => { const d = new Date(); d.setDate(d.getDate() + ahead); return localDay(d); };
    component.ledger = { billed: 9000, payments: [], eventDate: `${day(60)}T00:00:00`, plan: [
      { label: 'Advance', amount: 5000, dueDate: `${day(-9)}T00:00:00`, state: 'Paid' }, { label: 'Second', amount: 1000, dueDate: `${day(-5)}T00:00:00`, state: 'Overdue' }] } as any;
    component.openPlan({});
    component.addStep();
    const [paid, late, last] = component.steps.controls;
    const said = (step: typeof paid) => component.dueWarning(step)?.text.slice(0, 20);
    expect([said(paid), said(late), said(last)]).toEqual([undefined, 'This day has passed,', undefined]);
    paid.get('dueDate')!.setValue('2016-01-05');
    paid.get('dueDate')!.markAsDirty();
    last.patchValue({ label: 'Final', amount: 1000, dueDate: '2099-01-05' });
    expect([component.dueWarning(paid)?.year, component.dueWarning(late)?.year, component.dueWarning(last)?.year]).toEqual(['2016', '', '2099']);

    component.savePlan();
    expect(backend.expectOne(r => r.method === 'PUT').request.body.instalments).toEqual([
      { label: 'Advance', amount: 5000, dueDate: '2016-01-05' }, { label: 'Second', amount: 1000, dueDate: day(-5) }, { label: 'Final', amount: 1000, dueDate: '2099-01-05' }]);
  });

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

  // CAN-01 (1 Jan 2027), the owner's answer: a refund above what is left of a cancelled booking's refund is warned about, then allowed.
  it('asks why more than the refund due is given back, by hand and online', () => {
    component.ledger = { balance: -200, payments: [], plan: [], cancellationRefund: { due: 18200, refunded: 18000, left: 200 } } as any;
    component.openRecord({}, 'Refund');
    component.form.patchValue({ amount: 200, paymentModeId: 1 });
    expect(component.form.valid).toBeTrue();
    component.form.patchValue({ amount: 1200 });
    component.saveRecord();
    backend.expectNone(r => r.method === 'POST');
    expect(component.wrong(component.form.controls.aboveDueReason)).toBeTrue();
    component.form.patchValue({ aboveDueReason: ' Goodwill ' });
    const sent = save();
    expect(sent.request.body.aboveDueReason).toBe('Goodwill');
    sent.flush('Stop here.', { status: 400, statusText: 'Bad Request' });

    component.form.patchValue({ kind: 'Payment' });   // only for a refund
    expect(component.form.controls.aboveDueReason.valid).toBeTrue();

    component.openGatewayRefund({ paymentId: 7, kind: 'Payment', amount: 20000, status: 'Recorded' } as any, {});
    component.refundForm.patchValue({ amount: 201 });
    expect(component.refundForm.valid).toBeFalse();
    component.refundForm.patchValue({ amount: 200 });
    expect(component.refundForm.valid).toBeTrue();
  });

  // PAY-03 (1 Jan 2027): the balance stayed in the box for a deposit, and one press on Save recorded it as one.
  it('fills the balance in for a payment only, and keeps an amount that was typed', () => {
    const c = component.form.controls;
    const as = (kind: 'Payment' | 'Deposit' | 'Refund' | 'DepositRefund') => { c.kind.setValue(kind); component.kindChanged(); return c.amount.value; };
    component.ledger = { balance: 118000, payments: [], plan: [] } as any;
    component.openRecord({});
    c.amount.markAsTouched();
    for (const kind of ['Deposit', 'Refund', 'DepositRefund'] as const) { expect(as(kind)).withContext(kind).toBeNull(); }
    expect(component.wrong(c.amount)).withContext('nothing is wrong yet').toBeFalse();
    expect(as('Payment')).toBe(118000);

    component.tdsSections = [{ code: '194C', label: '194C 2%', rate: 2 }];
    component.form.patchValue({ tds: true, tdsSection: 0 });
    component.suggestTds();
    expect(as('Deposit')).toBeNull();
    expect(as('Payment')).withContext('less the TDS that is still ticked').toBe(115640);

    c.amount.setValue(5000);
    component.amountTyped();
    expect([as('Deposit'), as('Payment')]).toEqual([5000, 5000]);
    c.amount.setValue(null);
    component.amountTyped();
    expect([as('Deposit'), as('Payment')]).withContext('emptied by hand').toEqual([null, 115640]);
  });

  // TDS: the customer deducts the rate on the value before GST and pays the rest, so the suggestion is worked back from what arrived.
  describe('with TDS deducted', () => {
    const sections = [{ code: '194C', label: '194C 2%', rate: 2 }, { code: 'Other', label: 'Other', rate: null }];

    beforeEach(() => {
      component.tdsSections = sections;
      component.ledger = { balance: 118000, payments: [], plan: [], taxableShare: 100000 / 118000 } as any;
      component.openRecord({});
    });

    it('suggests 2% of the value before GST from the amount that arrived', () => {
      // 1,18,000 billed (1,00,000 + GST): 2% of 1,00,000 is 2,000, so 1,16,000 arrives.
      component.form.patchValue({ amount: 116000, tds: true, tdsSection: 0, paymentModeId: 1 });
      component.suggestTds();
      expect(component.form.value.tdsAmount).toBe(2000);
      expect(component.credited).toBe(118000);

      const sent = save();
      expect(sent.request.body).toEqual(jasmine.objectContaining({ amount: 116000, tdsAmount: 2000, tdsSection: '194C', tdsRate: 2 }));
      sent.flush('Stop here.', { status: 400, statusText: 'Bad Request' });
    });

    // PAY-02 (1 Jan 2027): the TDS came on top of the filled-in balance, and Save was refused as more than is owed.
    it('takes the TDS out of the balance that was filled in, and leaves an amount that was typed', () => {
      const figures = () => [component.form.value.amount, component.form.value.tdsAmount, component.credited];
      component.tdsSections = [...sections, { code: '194I', label: '194I(b) 10%', rate: 10 }];
      expect(component.form.value.amount).toBe(118000);
      component.form.patchValue({ tds: true });
      component.suggestTds();
      component.form.patchValue({ tdsSection: 2 });
      component.suggestTds();
      expect(figures()).toEqual([108000, 10000, 118000]);
      expect(component.splitOf).toBe(118000);
      component.form.patchValue({ tdsSection: 0 });
      component.suggestTds();
      expect(figures()).toEqual([116000, 2000, 118000]);
      component.form.patchValue({ tdsAmount: 1999.5 });   // what the customer really deducted
      component.takeTdsOff();
      expect(figures()).toEqual([116000.5, 1999.5, 118000]);
      component.form.patchValue({ tds: false });
      component.suggestTds();
      expect(component.form.value.amount).toBe(118000);

      component.form.patchValue({ tds: true, amount: 58000 });
      component.amountTyped();
      expect(figures()).toEqual([58000, 1000, 59000]);
      component.form.patchValue({ tdsSection: 2 });
      component.suggestTds();
      expect(component.form.value.amount).withContext('typed: it stays').toBe(58000);
      component.form.patchValue({ tdsAmount: 5000 });
      component.takeTdsOff();
      expect(component.form.value.amount).toBe(58000);
      expect(component.splitOf).toBe(0);

      component.form.patchValue({ amount: 118000 });   // the whole balance typed by hand is still the whole balance
      component.amountTyped();
      component.suggestTds();
      expect(figures()).toEqual([108000, 10000, 118000]);
    });

    it('works the TDS back from what arrived when nothing is billed yet', () => {
      component.ledger = { balance: 0, payments: [], plan: [], taxableShare: null } as any;
      component.openRecord({});
      component.form.patchValue({ tds: true, tdsSection: 0 });
      component.suggestTds();
      expect([component.form.value.amount, component.form.value.tdsAmount]).toEqual([null, null]);
      component.form.patchValue({ amount: 9800 });
      component.amountTyped();
      expect(component.form.value.tdsAmount).toBe(200);
    });

    it('suggests nothing for a section with no usual rate, and will not save TDS without an amount', () => {
      component.form.patchValue({ amount: 5000, tds: true, tdsSection: 1, tdsAmount: null, paymentModeId: 1 });
      component.suggestTds();
      expect(component.form.value.tdsAmount).toBeNull();
      component.saveRecord();
      backend.expectNone(r => r.method === 'POST');
      expect(component.wrong(component.form.controls.tdsAmount)).toBe(true);
    });

    it('sends no TDS once the box is unticked', () => {
      component.form.patchValue({ amount: 5000, tds: false, tdsSection: 0, tdsAmount: 100, paymentModeId: 1 });
      const sent = save();
      expect(sent.request.body.tdsAmount).toBeNull();
      expect(sent.request.body.tdsSection).toBeNull();
      sent.flush('Stop here.', { status: 400, statusText: 'Bad Request' });
    });
  });

  // Refunds through the payment gateway: money really leaves, so a retry must never send it twice.
  describe('refunding through the payment gateway', () => {
    const online = { paymentId: 7, eventsId: 12, kind: 'Payment', amount: 20000, status: 'Recorded', reference: 'pay_X', gatewayRefundable: true } as any;
    const earlier = { paymentId: 8, kind: 'Refund', amount: 5000, status: 'Recorded', refundOfPaymentId: 7, gatewayRefundStatus: 'Processed' } as any;
    const failed = { paymentId: 9, kind: 'Refund', amount: 3000, status: 'Reversed', refundOfPaymentId: 7, gatewayRefundStatus: 'Failed' } as any;
    const send = () => { component.saveGatewayRefund(); return backend.expectOne(r => r.method === 'POST' && r.url === `${paymentsUrl}/7/gateway-refund`); };

    beforeEach(() => {
      component.ledger = { balance: 0, payments: [online, earlier, failed], plan: [] } as any;
    });

    it('offers what is left after the refunds that count, and keeps money that went back out of reach of Reverse', () => {
      expect(component.gatewayLeft(online)).toBe(15000);   // the failed one does not count
      component.openGatewayRefund(online, {});
      expect(component.refundForm.value.amount).toBe(15000);
      expect(component.canReverse(earlier)).toBeFalse();
      expect(component.canReverse({ ...earlier, gatewayRefundStatus: 'Requested' })).toBeTrue();
      expect(component.canReverse(online)).toBeTrue();
    });

    it('sends the same requestId when Send is pressed again after a lost answer, and says when the gateway has not answered', () => {
      component.openGatewayRefund(online, {});
      component.refundForm.patchValue({ amount: 1000 });

      const first = send();
      const key = first.request.body.requestId;
      expect(key).toMatch(GUID);
      expect(first.request.body.amount).toBe(1000);
      first.flush(null, { status: 0, statusText: 'Unknown Error' });
      backend.expectOne(`${paymentsUrl}/event/12`).flush({ balance: 0, payments: [online], plan: [] });

      const retry = send();
      expect(retry.request.body.requestId).toBe(key);
      retry.flush({ ...earlier, paymentId: 10, amount: 1000, gatewayRefundStatus: 'Requested' }, { status: 200, statusText: 'OK' });
      backend.expectOne(`${paymentsUrl}/event/12`).flush({ balance: 0, payments: [online], plan: [] });

      expect(modal.dismissAll).toHaveBeenCalled();
      expect(Swal.fire).toHaveBeenCalledWith(jasmine.objectContaining({ title: 'Waiting for the payment gateway' }));
      expect(component.refundRequest.value).not.toBe(key);   // renewed after the success
    });

    // Review UI-1 (10 Dec 2026): after the gateway refused, Send again reused the key, got the refused row back and said "Refund sent".
    it('sends a new requestId after a refusal, and never calls a refused row a success', () => {
      component.openGatewayRefund(online, {});
      component.refundForm.patchValue({ amount: 1000 });

      const first = send();
      const key = first.request.body.requestId;
      first.flush('The payment gateway refused the refund: try later', { status: 409, statusText: 'Conflict' });
      backend.expectOne(`${paymentsUrl}/event/12`).flush({ balance: 0, payments: [online], plan: [] });
      expect(Swal.fire).toHaveBeenCalledWith(jasmine.objectContaining({ title: 'Refund not made' }));
      expect(component.refundRequest.value).not.toBe(key);

      // An older API answers a repeat with the refused row: still a failure, and the dialog stays open.
      (Swal.fire as jasmine.Spy).calls.reset();
      const retry = send();
      expect(retry.request.body.requestId).not.toBe(key);
      retry.flush({ ...failed, paymentId: 11, amount: 1000, reverseReason: 'The payment gateway refused the refund: try later' }, { status: 200, statusText: 'OK' });
      backend.expectOne(`${paymentsUrl}/event/12`).flush({ balance: 0, payments: [online], plan: [] });
      expect(Swal.fire).toHaveBeenCalledWith(jasmine.objectContaining({ title: 'Refund not made', text: 'The payment gateway refused the refund: try later' }));
      expect(modal.dismissAll).not.toHaveBeenCalled();
    });
  });
});
