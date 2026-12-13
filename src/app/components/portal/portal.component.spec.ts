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
    expect(page.payMessage).toContain('received');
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
});
