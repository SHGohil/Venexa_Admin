import { ChangeDetectorRef } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { environment } from 'src/environments/environment';
import { CustomerDetail } from 'src/app/shared/services/customers.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { CustomersComponent } from './customers.component';

// GAP-06 (22 Dec 2026): a corrected number on the customer did not reach the bookings already logged with the old one. After a phone
// change the dialog lists the open and upcoming bookings still carrying another number and offers to update them in one click.
describe('CustomersComponent bookings with the old number', () => {
  const base = `${environment.backendAPIURL}/Customers`;
  let component: CustomersComponent;
  let backend: HttpTestingController;
  let toast: jasmine.SpyObj<ToastService>;
  let modal: jasmine.SpyObj<ModalService>;
  const markSaved = jasmine.createSpy('markSaved');
  const listed = {
    customerPhone: '9822222222',
    canUpdate: true,
    problem: null,
    bookings: [
      { eventsId: 11, eventDate: '2027-01-10T00:00:00', eventEndDate: null, eventStatusId: 0, eventStatusName: 'Open', venues: 'Main hall', phone: '9811111111' },
      { eventsId: 12, eventDate: '2027-02-10T00:00:00', eventEndDate: '2027-02-12T00:00:00', eventStatusId: 2, eventStatusName: 'Confirm', venues: 'Square', phone: '9811111111' },
    ],
  };

  function opened(phone: string): CustomerDetail {
    return { customerId: 7, name: 'Asha', phone, email: null, company: null, notes: null, createdDate: null, events: [], messageOptIn: false, anonymisedAt: null };
  }

  /** The dialog is open on customer 7 and its number has been typed over. */
  function editing(newPhone: string): void {
    component.detail = opened('9811111111');
    component.form.reset({ name: 'Asha', phone: newPhone, email: '', company: '', notes: '', messageOptIn: false });
    (component as any).dialogRef = { markSaved };
  }

  beforeEach(() => {
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'info', 'error']);
    modal = jasmine.createSpyObj<ModalService>('ModalService', ['open', 'dismissAll']);
    markSaved.calls.reset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        CustomersComponent,
        { provide: ModalService, useValue: modal },
        { provide: ToastService, useValue: toast },
        { provide: PermissionService, useValue: { has: () => true } },
        { provide: ChangeDetectorRef, useValue: { markForCheck: () => {} } },
      ],
    });
    component = TestBed.inject(CustomersComponent);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  /** Saving reloads the customer list behind the dialog; that answer does not matter here. */
  function answerListReload(): void {
    backend.match(r => r.method === 'GET' && r.url === base).forEach(r => r.flush([]));
  }

  it('keeps the dialog open after a phone change and lists the bookings still carrying another number', () => {
    editing('98222 22222');
    component.save();
    backend.expectOne(r => r.method === 'POST' && r.url === `${base}/7`).flush(null);
    backend.expectOne(`${base}/7/booking-phones`).flush(listed);
    answerListReload();

    expect(modal.dismissAll).not.toHaveBeenCalled();
    expect(component.oldNumbers?.bookings.length).toBe(2);
    expect(component.detail?.phone).toBe('9822222222');
    expect(markSaved).toHaveBeenCalled();
    expect(toast.info).toHaveBeenCalledWith('Saved', '2 bookings still have the old number.');
  });

  it('closes as before when no booking carries another number', () => {
    editing('9822222222');
    component.save();
    backend.expectOne(r => r.method === 'POST' && r.url === `${base}/7`).flush(null);
    backend.expectOne(`${base}/7/booking-phones`).flush({ ...listed, bookings: [] });
    answerListReload();

    expect(modal.dismissAll).toHaveBeenCalled();
    expect(component.oldNumbers).toBeNull();
    expect(toast.success).toHaveBeenCalledWith('Saved', 'Customer updated.');
  });

  it('does not ask about bookings when the number was not changed', () => {
    editing('98111 11111');
    component.save();
    backend.expectOne(r => r.method === 'POST' && r.url === `${base}/7`).flush(null);
    backend.expectNone(`${base}/7/booking-phones`);
    answerListReload();
    expect(modal.dismissAll).toHaveBeenCalled();
  });

  it('updates exactly the bookings listed, and says it beside the list when refused', () => {
    component.detail = opened('9822222222');
    component.oldNumbers = listed;

    component.updateOldNumbers();
    const sent = backend.expectOne(r => r.method === 'POST' && r.url === `${base}/7/booking-phones`);
    expect(sent.request.body).toEqual({ eventsIds: [11, 12] });
    sent.flush({ updated: 2 });
    expect(toast.success).toHaveBeenCalledWith('Bookings updated', '2 bookings now have 9822222222.');
    backend.expectOne(`${base}/7/booking-phones`).flush({ ...listed, bookings: [] });
    expect(component.oldNumbers).toBeNull();

    component.oldNumbers = listed;
    component.updateOldNumbers();
    backend.expectOne(r => r.method === 'POST' && r.url === `${base}/7/booking-phones`)
      .flush('One of these bookings was changed by someone else at the same moment. Reload and try again.', { status: 409, statusText: 'Conflict' });
    expect(component.oldNumbersError).toContain('changed by someone else');
    expect(component.oldNumbers).toBe(listed);
  });

  it('offers no update when the person may not change bookings directly', () => {
    component.detail = opened('9822222222');
    component.oldNumbers = { ...listed, canUpdate: false, problem: 'Your changes to bookings wait for approval.' };
    component.updateOldNumbers();
    backend.expectNone(`${base}/7/booking-phones`);
  });
});

// UI-08: Customers forgot its search after Back.
describe('CustomersComponent (search)', () => {
  it('opens on the search and page the address names, keeps them there, and shows the last page when that one is gone', () => {
    const router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ q: 'Asha', page: '4' }) } } },
        { provide: ModalService, useValue: {} }, { provide: ToastService, useValue: {} },
        { provide: PermissionService, useValue: { has: () => true } },
      ],
    });
    TestBed.overrideComponent(CustomersComponent, { set: { template: '', styleUrls: [] } });
    const page = TestBed.createComponent(CustomersComponent).componentInstance;
    const backend = TestBed.inject(HttpTestingController);
    const asked = () => backend.expectOne(r => r.url.endsWith('/Customers'));
    const answer = { headers: { 'X-Total-Count': '30' } };

    page.ngOnInit();
    const first = asked();
    expect(first.request.params.get('search')).toBe('Asha');
    expect(first.request.params.get('page')).toBe('4');
    expect(router.navigate).not.toHaveBeenCalled();
    first.flush([], answer);
    const second = asked();
    expect(second.request.params.get('page')).toBe('2');
    second.flush([{ customerId: 1 }], answer);
    expect(page.rows.length).toBe(1);
    expect(page.page).toBe(2);
    expect(router.navigate.calls.mostRecent().args[1]!.queryParams).toEqual({ q: 'Asha', page: '2' });
  });
});

describe('CustomersComponent window', () => {
  let component: CustomersComponent;
  let router: jasmine.SpyObj<Router>;
  let modal: jasmine.SpyObj<ModalService>;
  const person = (more: Partial<CustomerDetail> = {}): CustomerDetail =>
    ({ customerId: 7, name: 'Asha', phone: '9811111111', email: null, company: null, notes: null, createdDate: null, events: [], messageOptIn: false, anonymisedAt: null, ...more });

  beforeEach(() => {
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    modal = jasmine.createSpyObj<ModalService>('ModalService', ['open', 'dismissAll', 'dismissAllAsking']);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(), CustomersComponent,
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
        { provide: ModalService, useValue: modal }, { provide: ToastService, useValue: {} },
        { provide: PermissionService, useValue: { has: () => true } },
        { provide: ChangeDetectorRef, useValue: { markForCheck: () => {} } },
      ],
    });
    component = TestBed.inject(CustomersComponent);
    component.detail = person();
  });

  // CUST-03: a note typed in the window was lost without a question.
  it('stays when the person does not want to lose what was typed', async () => {
    modal.dismissAllAsking.and.resolveTo(false);
    await component.newEnquiry();
    await component.openBooking(12);
    expect(modal.dismissAllAsking).toHaveBeenCalledTimes(2);
    expect(modal.dismissAll).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('opens the new enquiry or the booking once the window is closed', async () => {
    modal.dismissAllAsking.and.resolveTo(true);
    await component.newEnquiry();
    expect(router.navigate).toHaveBeenCalledOnceWith(['/daily-query'], { queryParams: { name: 'Asha', phone: '9811111111' } });
    await component.openBooking(12);
    expect(router.navigate.calls.mostRecent().args).toEqual([['/bookings', 12]]);
  });

  // CUST-04: these were refused by the API in a pop-up, with no field marked.
  it('refuses a name of only spaces, and a phone number or e-mail the API would refuse', () => {
    const { name, phone, email } = component.form.controls;
    component.form.reset({ name: 'Asha', phone: '', email: '' });
    expect(component.form.valid).withContext('phone and e-mail may be empty').toBeTrue();
    name.setValue('   ');
    phone.setValue('55502');
    email.setValue('a@b');
    expect([name.valid, phone.valid, email.valid]).toEqual([false, false, false]);
    name.setValue(' Asha ');
    phone.setValue('+91 98111-11111');
    email.setValue('asha@example.com');
    expect([name.valid, phone.valid, email.valid]).toEqual([true, true, true]);
  });

  it('lets the rest of a customer be saved whose e-mail was stored before it was checked, as the API does', () => {
    component.detail = person({ email: 'asha@office' });
    component.form.reset({ name: 'Asha', phone: '', email: 'asha@office' });
    expect(component.form.controls.email.valid).toBeTrue();
    component.form.controls.email.setValue('asha@home');
    expect(component.form.controls.email.valid).toBeFalse();
  });
});
