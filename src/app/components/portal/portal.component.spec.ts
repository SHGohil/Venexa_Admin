import { ComponentFixture, TestBed, fakeAsync, tick, discardPeriodicTasks } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';
import { PortalComponent } from './portal.component';
import { PortalService } from 'src/app/shared/services/portal.service';

/**
 * Review P-4 (12 Dec 2026): when the bank had not confirmed a payment within about a minute, Pay now came back on, and a reload
 * forgot the payment altogether; both invited the customer to pay a second time. Pay now stays locked until the bank answers,
 * and a reload of the tab keeps checking the same payment.
 */
describe('PortalComponent payment lock', () => {
  const token = 'tok-p4';
  let status: string;
  let api: jasmine.SpyObj<PortalService>;

  const view = { money: { balance: 50000 }, suggestedAmount: 10000 } as any;

  function create(): ComponentFixture<PortalComponent> {
    const fixture = TestBed.createComponent(PortalComponent);
    fixture.componentInstance.ngOnInit();
    return fixture;
  }

  beforeEach(() => {
    sessionStorage.clear();
    status = 'Created';
    api = jasmine.createSpyObj<PortalService>('PortalService', ['view', 'privacy', 'pay', 'simulate', 'attempt']);
    api.view.and.returnValue(of(view));
    api.privacy.and.returnValue(of({ business: 'Venue', text: '', version: 1 }));
    api.pay.and.returnValue(of({ gateway: 'simulated', attemptId: 7 } as any));
    api.simulate.and.returnValue(of({} as any));
    api.attempt.and.callFake(() => of({ status, amount: 10000 }));

    TestBed.configureTestingModule({
      imports: [PortalComponent],
      providers: [
        { provide: PortalService, useValue: api },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ token }) } } },
      ],
    });
    TestBed.overrideComponent(PortalComponent, { set: { template: '', imports: [] } });
  });

  afterEach(() => sessionStorage.clear());

  it('keeps Pay now locked after the wait runs out without an answer from the bank', fakeAsync(() => {
    const page = create().componentInstance;
    expect(page.canStartPayment).toBeTrue();

    page.pay();
    tick(3000 * 21);

    expect(page.paying).toBeFalse();
    expect(page.awaitingBank).toBeTrue();
    expect(page.canStartPayment).toBeFalse();
    expect(page.payMessage).toContain('no need to pay again');
    expect(sessionStorage.getItem(`venexa.portal.attempt.${token}`)).toContain('"attemptId":7');
  }));

  it('checks the same payment again after a reload and unlocks once it is paid', fakeAsync(() => {
    sessionStorage.setItem(`venexa.portal.attempt.${token}`, JSON.stringify({ attemptId: 7, at: Date.now() }));
    const page = create().componentInstance;

    expect(page.awaitingBank).toBeTrue();
    expect(page.canStartPayment).toBeFalse();
    expect(api.attempt).toHaveBeenCalledWith(token, 7);

    status = 'Paid';
    tick(3000);

    expect(page.awaitingBank).toBeFalse();
    expect(page.lastPaid?.amount).toBe(10000);   // the receipt card (UI improvement 12) says it was received
    expect(sessionStorage.getItem(`venexa.portal.paid.${token}`)).toContain('10000');
    expect(sessionStorage.getItem(`venexa.portal.attempt.${token}`)).toBeNull();
    discardPeriodicTasks();
  }));

  it('forgets a remembered payment that is too old to be waiting on', fakeAsync(() => {
    sessionStorage.setItem(`venexa.portal.attempt.${token}`, JSON.stringify({ attemptId: 7, at: Date.now() - PortalComponent.AttemptMemoryMs - 1000 }));
    const page = create().componentInstance;

    expect(page.awaitingBank).toBeFalse();
    expect(api.attempt).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(`venexa.portal.attempt.${token}`)).toBeNull();
  }));

  // Review P-3 (13 Dec 2026): any failed first load (weak signal, busy server) said the link may have expired, with no way to try again.
  it('calls the link gone only when the server says so, and otherwise offers to try again', () => {
    api.view.and.returnValue(throwError(() => ({ status: 503 })));
    const page = create().componentInstance;
    expect(page.loadFailed).toBeTrue();
    expect(page.unavailable).toBeFalse();

    api.view.and.returnValue(of(view));
    page.retryLoad();
    expect(page.view).toBe(view);
    expect(page.loadFailed).toBeFalse();

    api.view.and.returnValue(throwError(() => ({ status: 404 })));
    const gone = create().componentInstance;
    expect(gone.unavailable).toBeTrue();
    expect(gone.loadFailed).toBeFalse();
  });

  // Review P-7 and P-8 (12 Dec 2026): a Lost booking showed a blue "open" badge, and a deposit refund read "DepositRefund" with no minus.
  it('shows a booking not going ahead as closed and money given back with a minus, in plain words', () => {
    const page = create().componentInstance;
    page.view = { ...view, event: { status: 'Not going ahead' } } as any;
    expect(page.statusTone).toBe('lost');
    page.view = { ...view, event: { status: 'Enquiry received' } } as any;
    expect(page.statusTone).toBe('open');

    expect(page.paymentLabel('DepositRefund')).toBe('Deposit returned');
    expect(page.paymentLabel('Deposit')).toBe('Security deposit');
    expect(page.isOutgoing('DepositRefund')).toBeTrue();
    expect(page.isOutgoing('Refund')).toBeTrue();
    expect(page.isOutgoing('Payment')).toBeFalse();
  });

  // Review GL-15 (12 Dec 2026): the pay step said nothing about what a cancellation keeps.
  it('puts the venue cancellation policy into plain words beside Pay now', () => {
    const page = create().componentInstance;
    page.view = { ...view, cancellation: [{ daysBefore: 7, chargePercent: 50 }, { daysBefore: 30, chargePercent: 10 }] } as any;
    expect(page.cancellationLines).toEqual([
      'Cancelled 30 or more days before: 10% of the booking value is kept',
      'Cancelled 7 or more days before: 50% of the booking value is kept',
      'Cancelled less than 7 days before: the full value is kept',
    ]);

    page.view = { ...view, cancellation: [{ daysBefore: 15, chargePercent: 0 }, { daysBefore: 0, chargePercent: 100 }] } as any;
    expect(page.cancellationLines).toEqual([
      'Cancelled 15 or more days before: nothing is kept',
      'Cancelled later than that, up to the event day: the full value is kept',
    ]);

    page.view = { ...view, cancellation: [] } as any;
    expect(page.cancellationLines).toEqual([]);   // the page asks the customer to check with the venue
  });
});

// Review P-11 (12 Dec 2026): a portal address cut short landed on the staff sign-in page.
describe('PortalComponent with no secret in the address', () => {
  it('says the page is not available without asking the server', () => {
    const api = jasmine.createSpyObj<PortalService>('PortalService', ['view', 'privacy']);
    api.privacy.and.returnValue(of({ business: 'Venue', text: '', version: 1 }));
    TestBed.configureTestingModule({
      imports: [PortalComponent],
      providers: [
        { provide: PortalService, useValue: api },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({}) } } },
      ],
    });
    TestBed.overrideComponent(PortalComponent, { set: { template: '', imports: [] } });
    const page = TestBed.createComponent(PortalComponent).componentInstance;
    page.ngOnInit();
    expect(page.unavailable).toBeTrue();
    expect(api.view).not.toHaveBeenCalled();
  });
});

// Review, UI improvement 12 (14 Dec 2026): amounts to tap, and a receipt card that is still there after a reload.
describe('PortalComponent pay choices and receipt', () => {
  const token = 'tok-ui12';
  function page(view: any): PortalComponent {
    const api = jasmine.createSpyObj<PortalService>('PortalService', ['view', 'privacy', 'attempt']);
    api.view.and.returnValue(of(view));
    api.privacy.and.returnValue(of({ business: 'Venue', text: '', version: 1 }));
    TestBed.configureTestingModule({
      imports: [PortalComponent],
      providers: [
        { provide: PortalService, useValue: api },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ token }) } } },
      ],
    });
    TestBed.overrideComponent(PortalComponent, { set: { template: '', imports: [] } });
    const c = TestBed.createComponent(PortalComponent).componentInstance;
    c.ngOnInit();
    return c;
  }
  afterEach(() => sessionStorage.clear());

  it('offers what is overdue, the next instalment and the whole balance, each once', () => {
    const c = page({ canPay: true, suggestedAmount: 20000, money: { balance: 90000, overdue: 10000, payments: [],
      plan: [{ label: 'Advance', amount: 30000, state: 'Paid', unpaid: 0 }, { label: 'Second part', amount: 30000, state: 'Overdue', unpaid: 10000 }, { label: 'Final', amount: 80000, state: 'Due', unpaid: 80000 }] } });
    expect(c.amountChoices.map(x => [x.key, x.value])).toEqual([['overdue', 10000], ['all', 90000]]);   // the instalment left is the overdue figure
  });

  it('keeps the receipt card after a reload, pointing at the payment of that amount', () => {
    sessionStorage.setItem(`venexa.portal.paid.${token}`, JSON.stringify({ amount: 25000, at: Date.now() }));
    const c = page({ canPay: true, suggestedAmount: 0, money: { balance: 0, overdue: 0, plan: [], payments: [
      { paymentId: 4, receivedOn: '2026-12-01', kind: 'Payment', amount: 25000, mode: 'Online', receiptNumber: 'R-3' },
      { paymentId: 9, receivedOn: '2026-12-14', kind: 'Payment', amount: 25000, mode: 'Online', receiptNumber: 'R-8' },
    ] } });
    expect(c.lastPaid?.amount).toBe(25000);
    expect(c.lastPaidRow?.receiptNumber).toBe('R-8');
    c.dismissPaid();
    expect(sessionStorage.getItem(`venexa.portal.paid.${token}`)).toBeNull();
  });

  // UI-20 (24 Dec 2026): the buttons were grey until everything was right and never said what was missing
  it('says what is wrong with the amount once Pay now is pressed, and is quiet again when it is right', () => {
    const c = page({ canPay: true, suggestedAmount: 20000, money: { balance: 90000.5, overdue: 0, plan: [], payments: [] } });
    c.amount = 0;
    expect(c.canStartPayment).withContext('the button stays on').toBeTrue();
    expect(c.wrong('pay')).withContext('not before it is pressed').toEqual({});
    c.pay();   // the service has no pay() here: a payment started would fail this test
    expect(c.paying).toBeFalse();
    const says = (amount: number | null) => { c.amount = amount; return c.wrong('pay').amount; };
    expect([says(null), says(0), says(0.5), says(-5)]).toEqual(['Enter the amount to pay.', ...Array(3).fill('Enter an amount of at least ₹1.')]);
    expect(says(90000.51)).toBe('That is more than the ₹90,000.50 still to pay.');
    expect(says(100.555)).toBe('Use at most 2 digits after the point, like 100.50.');
    expect([says(90000.5), says(1), says(1234.56)]).toEqual([undefined, undefined, undefined]);
  });

  it('names every missing part of an answer, and sends nothing', () => {
    const c = page({ quote: { quoteId: 1 }, agreement: { agreementId: 2, status: 'Sent' }, money: { balance: 0, overdue: 0, plan: [], payments: [] } });
    c.acceptName = ' A ';
    c.accept();
    expect(c.wrong('accept')).toEqual({ name: 'Type your full name.', agree: 'Tick the box to accept the quote.' });
    c.sign();
    expect(c.wrong('sign')).toEqual({ name: 'Type your full name.', agree: 'Tick the box to sign the agreement.' });
    c.openRespond('changes');
    c.respondName = '';
    expect(c.wrong('respond')).withContext('not before it is pressed').toEqual({});
    c.respond();
    expect(c.wrong('respond')).toEqual({ name: 'Type your full name.', message: 'Tell us what you would like changed.' });
    c.openRespond('decline');
    c.respondName = '';
    c.respond();
    expect(c.wrong('respond')).withContext('a reason for declining is optional').toEqual({ name: 'Type your full name.' });
    expect([c.accepting, c.signing, c.responding]).toEqual([false, false, false]);
  });

  // UI improvement 13: the share paid, for the bar under the next step
  it('works out the share of the booking paid, and none before anything is billed', () => {
    expect(page({ money: { billed: 80000, received: 30000, balance: 50000, overdue: 0, plan: [], payments: [] } }).paidShare).toBe(37);
  });
  it('has no bar before anything is billed', () => {
    expect(page({ money: { billed: 0, received: 0, balance: 0, overdue: 0, plan: [], payments: [] } }).paidShare).toBeNull();
  });

  // UI improvement 18: an expired link still knows the venue's name and contact
  it('keeps the venue contact from the public notice for the expired-link card', () => {
    const c = page({ money: { billed: 0, received: 0, balance: 0, overdue: 0, plan: [], payments: [] } });
    expect(c.venue?.business).toBe('Venue');
  });
});
