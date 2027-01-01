import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TemplateRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { environment } from 'src/environments/environment';
import { ModalService } from 'src/app/shared/services/modal.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { VendorAdvanceRow, VendorBillRow, VendorRow } from 'src/app/shared/services/vendors.service';
import { localDay } from 'src/app/shared/utils/local-day';
import { EventVendorCostsComponent } from './event-vendor-costs.component';

describe('EventVendorCostsComponent', () => {
  const api = environment.backendAPIURL;
  let component: EventVendorCostsComponent;
  let backend: HttpTestingController;
  /** Stands in for the dialogs' templates; the dialogs themselves are drawn in the second group below. */
  const dialog = {} as TemplateRef<unknown>;

  const bill: VendorBillRow = {
    vendorBillId: 4, vendorId: 2, vendorName: 'Shree Decorators', vendorGstin: '36AAACD1234E1Z5', vendorPan: 'AAACD1234E', eventsId: 12, guestName: 'Mehta wedding',
    eventDate: '2026-12-20', category: 'Decor', billNumber: 'DEC-101', billDate: '2026-12-09', description: null, taxable: 30000, gst: 5400, roundOff: 0,
    total: 35400, status: 'Recorded', cancelReason: null, paid: 0, tds: 0, due: 35400, payments: [],
  };

  beforeEach(() => {
    const modal = jasmine.createSpyObj<ModalService>('ModalService', ['open']);
    modal.open.and.callFake(() => {
      const closed = new Subject<unknown>();
      return { closed, close: () => closed.next(undefined) } as unknown as ReturnType<ModalService['open']>;
    });
    TestBed.configureTestingModule({
      imports: [EventVendorCostsComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error']) },
        { provide: ModalService, useValue: modal },
      ],
    });
    component = TestBed.createComponent(EventVendorCostsComponent).componentInstance;
    component.eventId = 12;
    component.canManage = true;
    component.sections = [
      { code: '194C', label: '194C: contractor, individual or HUF (1%)', rate: 1 },
      { code: '194C', label: '194C: contractor, company or firm (2%)', rate: 2 },
      { code: 'Other', label: 'Other section', rate: null },
    ];
    component.modes = [{ paymentModeId: 2, name: 'Bank transfer', isActive: true }];
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('suggests TDS on the value before GST, less what was already kept back, and pays the rest of the bill', () => {
    component.openPay(bill, dialog);
    expect(component.pay!.amount).toBe(35400);

    component.pay!.section = 1;                        // 2% of 30,000
    component.sectionChosen(bill);
    expect(component.pay!.tdsAmount).toBe(600);
    expect(component.pay!.amount).toBe(34800);

    const partPaid = { ...bill, paid: 20000, tds: 400, due: 15000 };
    component.openPay(partPaid, dialog);
    component.pay!.section = 1;
    component.sectionChosen(partPaid);
    expect(component.pay!.tdsAmount).toBe(200);        // 600 due on the bill, 400 already kept back
    expect(component.pay!.amount).toBe(14800);

    component.pay!.section = null;                     // no TDS after all
    component.sectionChosen(partPaid);
    expect(component.pay!.tdsAmount).toBe(0);
    expect(component.pay!.amount).toBe(15000);
  });

  it('sends the payment with its section and shows the API\'s reason when it is refused', () => {
    component.openPay(bill, dialog);
    component.pay!.section = 1;
    component.sectionChosen(bill);
    component.savePay();
    const req = backend.expectOne(`${api}/Vendors/bills/4/pay`);
    expect(req.request.body).toEqual(jasmine.objectContaining({ amount: 34800, tdsAmount: 600, tdsSection: '194C', tdsRate: 2, paymentModeId: 2 }));
    req.flush('That is more than the bill still needs (₹1,000.00).', { status: 400, statusText: 'Bad Request' });
    expect(component.error).toContain('more than the bill');
    expect(component.saving).toBeFalse();
  });

  it('refuses TDS with no section before asking the API', () => {
    component.openPay(bill, dialog);
    component.pay!.tdsAmount = 300;
    component.savePay();
    expect(component.wrong.section).toContain('section');
  });

  it('adds up the bill as typed and records it once per form', () => {
    component.vendors = [{ vendorId: 2, name: 'Shree Decorators', category: 'Decor', contactName: null, phone: null, email: null, address: null,
      gstin: null, pan: null, notes: null, isActive: true, bills: 0, billed: 0, owed: 0, advances: 0 }];
    component.openBill(dialog);
    component.bill!.vendorId = 2;
    component.vendorChosen();
    expect(component.bill!.category).toBe('Decor');
    expect(component.bill!.gst).toBe(0);               // no GSTIN, no GST to claim
    component.bill!.billNumber = ' DEC-7 ';
    component.bill!.taxable = 12000;
    component.bill!.roundOff = 0.4;
    expect(component.billTotal).toBe(12000.4);

    component.saveBill();
    const req = backend.expectOne(`${api}/Vendors/bills`);
    expect(req.request.body).toEqual(jasmine.objectContaining({ eventsId: 12, vendorId: 2, billNumber: 'DEC-7', taxable: 12000, gst: 0, roundOff: 0.4, category: 'Decor' }));
    expect(req.request.body.requestId).toBeTruthy();
    req.flush({});
    backend.expectOne(`${api}/Vendors/event/12`).flush({ eventsId: 12, revenue: 0, revenueBasis: 'Not priced', cost: 12000, margin: -12000, marginPercent: null, owed: 12000.4, bills: [], advancesHeld: 0, advances: [] });
    backend.expectOne(r => r.url === `${api}/Vendors`).flush([]);
    expect(component.bill).toBeNull();
  });

  // UI-12: the form gave one message at a time and marked no field
  it('names every field of the bill that is wrong, each until it is put right', () => {
    component.openBill(dialog);
    expect(component.wrong).toEqual({});               // nothing is said before Save
    component.bill!.billDate = '';
    component.bill!.roundOff = 2;
    component.saveBill();
    expect(component.wrong).toEqual({
      vendor: 'Choose the vendor.', billNumber: 'Give the bill number, or write "none" if it has none.', billDate: 'Give the date on the bill.',
      taxable: 'Give the value before GST.', roundOff: 'Less than one rupee, up or down.',
    });

    Object.assign(component.bill!, { vendorId: 2, billNumber: 'none', billDate: localDay(), taxable: 1000, gst: 400, roundOff: -0.5 });
    expect(component.wrong).toEqual({});
    component.bill!.gst = 400.01;
    expect(component.wrong).toEqual({ gst: 'More than 40% of the value before GST: check both amounts.' });
    component.bill!.gst = 18.005;
    expect(component.wrong).toEqual({ gst: 'Use at most two decimals.' });
    component.bill!.gst = 180;
    component.bill!.billDate = '2999-01-01';
    expect(component.wrong).toEqual({ billDate: 'The bill date cannot be in the future.' });
    component.bill!.billDate = '2001-01-01';
    expect(component.wrong).toEqual({ billDate: 'This is more than three years ago.' });
  });

  it('names every field of the advance that is wrong', () => {
    component.modes = [];
    component.openAdvance(dialog);
    component.saveAdvance();
    expect(component.wrong).toEqual({ vendor: 'Choose the vendor.', amount: 'Enter the total of the advance.', mode: 'Choose how it was paid.', section: undefined, paidOn: undefined, tds: undefined });
  });

  // VEN-11: the API's refusal came at the foot of the window and no box was marked
  it('says at the box that the day it was paid is wrong, for a bill and an advance', () => {
    component.openPay(bill, dialog);
    component.pay!.paidOn = '2999-01-01';
    component.savePay();
    expect(component.wrong.paidOn).toBe('The date paid cannot be in the future.');
    component.pay!.paidOn = '';
    expect(component.wrong.paidOn).toBe('Choose the day it was paid.');
    component.pay!.paidOn = '2001-01-01';
    expect(component.wrong.paidOn).toBe('This is more than three years ago.');
    component.openAdvance(dialog);
    component.advance!.paidOn = '2999-01-01';
    component.saveAdvance();
    expect(component.wrong.paidOn).toBe('The date paid cannot be in the future.');
  });

  const noPan = { vendorId: 7, name: 'No PAN Co', pan: null, gstin: null } as VendorRow;

  // VEN-04: 1% was filled in, and saved, for a vendor section 206AA asks 20% of
  it('fills in 20% for a vendor with no PAN or an inoperative one, or the section rate if that is higher', () => {
    component.sections = [...component.sections, { code: 'X', label: 'X (30%)', rate: 30 }];
    for (const b of [{ ...bill, vendorPan: null }, { ...bill, panInoperative: true }]) {
      component.openPay(b, dialog);
      component.pay!.section = 0;                      // 1%
      component.sectionChosen(b);
      expect(component.pay!.tdsAmount).toBe(6000);
      expect(component.pay!.amount).toBe(29400);
      component.pay!.section = 3;
      component.sectionChosen(b);
      expect(component.pay!.tdsAmount).toBe(9000);
      component.pay!.section = 0;
      component.sectionChosen(b);
      component.savePay();
      const sent = backend.expectOne(`${api}/Vendors/bills/4/pay`);
      expect(sent.request.body).toEqual(jasmine.objectContaining({ tdsAmount: 6000, tdsSection: '194C', tdsRate: 20 }));
      sent.flush('no', { status: 400, statusText: 'Bad Request' });
    }
  });

  // VEN-02: a section chosen before the amount kept back nothing, and the advance was saved with no TDS and no word about it
  it('works the TDS of an advance out again when the total or the vendor changes, and never drops a chosen section', () => {
    component.vendors = [noPan, { ...noPan, vendorId: 2, pan: 'AAACD1234E' }];
    component.openAdvance(dialog);
    component.advance!.vendorId = 2;
    component.advance!.section = 1;
    component.advanceTds();
    component.advance!.amount = 50000;
    component.advanceTds(true);
    expect([component.advance!.tdsAmount, component.advanceReceives]).toEqual([1000, 49000]);
    component.advance!.vendorId = 7;
    component.advanceTds();
    expect([component.advance!.tdsAmount, component.advanceReceives]).toEqual([10000, 40000]);

    component.advance!.tdsAmount = 0;
    component.saveAdvance();
    expect(component.wrong.tds).toBe('Enter the TDS kept back, or choose "No TDS".');
    component.advance!.tdsAmount = 60000;
    expect(component.wrong.tds).toBe('More than the advance itself.');
  });

  const advance: VendorAdvanceRow = {
    vendorId: 2, vendorName: 'Shree Decorators', vendorPan: 'AAACD1234E', eventsId: 12, guestName: 'Mehta wedding', eventDate: '2026-12-20',
    payment: { vendorPaymentId: 9, paidOn: '2026-12-01', amount: 9800, tdsAmount: 200, tdsSection: '194C', tdsRate: 2, mode: 'Bank transfer', reference: null, status: 'Recorded', reverseReason: null, wasAdvance: false },
  };

  it('works out TDS on the whole advance, since there is no bill yet, and records it for the booking', () => {
    component.openAdvance(dialog);
    component.advance!.vendorId = 2;
    component.advance!.amount = 10000;
    component.advance!.section = 1;                    // 2% of the whole 10,000
    component.advanceTds();
    expect(component.advance!.tdsAmount).toBe(200);
    expect(component.advanceReceives).toBe(9800);
    expect(component.advance!.amount).toBe(10000);     // the total stays as typed
    component.advance!.section = null;                 // no TDS after all: the whole advance is paid
    component.advanceTds();
    expect(component.advance!.tdsAmount).toBe(0);
    expect(component.advance!.amount).toBe(10000);

    component.saveAdvance();
    const req = backend.expectOne(`${api}/Vendors/advances`);
    expect(req.request.body).toEqual(jasmine.objectContaining({ eventsId: 12, vendorId: 2, amount: 10000, tdsAmount: 0, paymentModeId: 2 }));
    req.flush('Choose how the money was paid.', { status: 400, statusText: 'Bad Request' });
    expect(component.error).toBe('Choose how the money was paid.');
  });

  it('offers only bills from the same vendor with something owed, picks the only one, and counts the advance against it', () => {
    component.costs = {
      eventsId: 12, revenue: 0, revenueBasis: 'Not priced', cost: 30000, margin: -30000, marginPercent: null, owed: 35400, advancesHeld: 10000, advances: [advance],
      bills: [bill, { ...bill, vendorBillId: 5, vendorId: 3, vendorName: 'Other' }, { ...bill, vendorBillId: 6, due: 0 }],
    };
    expect(component.billsFor(2).map(b => b.vendorBillId)).toEqual([4]);
    component.openApply(advance);
    expect(component.applying!.billId).toBe(4);
    component.saveApply();
    backend.expectOne(`${api}/Vendors/payments/9/apply`).flush('The advance is more than this bill still needs.', { status: 409, statusText: 'Conflict' });
    expect(component.error).toContain('more than this bill');
    expect(component.applying).not.toBeNull();
  });
});

/**
 * UI-01 (23 Dec 2026): the bills table was wider than its card at every desktop and tablet size, so what is owed and the Pay button
 * were out of sight, and the payment form opened inside that table. The reason box of Cancel and Reverse opened below the screen.
 */
describe('EventVendorCostsComponent on screen', () => {
  const api = environment.backendAPIURL;
  let fixture: ComponentFixture<EventVendorCostsComponent>;
  let backend: HttpTestingController;

  const payment = { vendorPaymentId: 71, paidOn: '2026-12-21', amount: 20000, tdsAmount: 500, tdsSection: '194C', tdsRate: 1, mode: 'Cash', reference: null, status: 'Recorded', reverseReason: null, wasAdvance: false };
  const bills = [{
    vendorBillId: 4, vendorId: 2, vendorName: 'Spice Route Caterers', vendorGstin: null, vendorPan: null, eventsId: 12, guestName: 'Mehta wedding', eventDate: '2026-12-20', category: 'Catering',
    billNumber: 'B-2/2026-27', billDate: '2026-12-20', description: null, taxable: 80000, gst: 16000, roundOff: 0, total: 96000, status: 'Recorded', cancelReason: null, paid: 20000, tds: 500, due: 75500, payments: [payment],
  }, {
    vendorBillId: 5, vendorId: 3, vendorName: 'DJ Neel', vendorGstin: null, vendorPan: null, eventsId: 12, guestName: 'Mehta wedding', eventDate: '2026-12-20', category: 'Sound and DJ',
    billNumber: 'B-3/2026-27', billDate: '2026-12-19', description: null, taxable: 144000, gst: 0, roundOff: 0, total: 144000, status: 'Recorded', cancelReason: null, paid: 0, tds: 0, due: 144000, payments: [],
  }];
  const costs = { eventsId: 12, revenue: 0, revenueBasis: 'Not priced', cost: 224000, margin: -224000, marginPercent: null, owed: 219500, bills, advancesHeld: 0, advances: [] };

  const text = (el: Element | null | undefined) => ((el as HTMLElement | null)?.innerText ?? '').replace(/\s+/g, ' ').trim();
  const host = () => fixture.nativeElement as HTMLElement;
  const box = () => document.querySelector('.cdk-dialog-container');
  const press = (where: ParentNode, name: string) => {
    [...where.querySelectorAll('button')].find(b => text(b) === name)!.click();
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EventVendorCostsComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(),
        { provide: ToastService, useValue: jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error']) }],
    });
    fixture = TestBed.createComponent(EventVendorCostsComponent);
    fixture.componentRef.setInput('eventId', 12);
    fixture.componentRef.setInput('canManage', true);
    backend = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    backend.expectOne(`${api}/Vendors/event/12`).flush(costs);
    backend.expectOne(`${api}/Vendors/options`).flush({ categories: ['Catering'], tdsSections: [{ code: '194C', label: '194C (1%)', rate: 1 }] });
    backend.expectOne(r => r.url === `${api}/Vendors`).flush([]);
    backend.expectOne(r => r.url.startsWith(`${api}/PaymentModes`)).flush([{ paymentModeId: 1, name: 'Cash', isActive: true }]);
    fixture.detectChanges();
  });

  afterEach(() => TestBed.inject(ModalService).dismissAll());

  it('shows each bill in four columns, with the money paid and the TDS adding up to what is owed', () => {
    expect(host().querySelectorAll('.evc-table thead th').length).toBe(4);
    const cells = [...host().querySelectorAll('.evc-table tbody tr')[0].querySelectorAll('td')].map(text);
    expect(cells[0]).toBe('Spice Route Caterers Catering Bill B-2/2026-27 · 20 Dec 2026');
    expect(cells[1]).toBe('96,000.00 80,000.00 + GST 16,000.00');
    expect(cells[2]).toBe('75,500.00 paid 20,000.00 + TDS 500.00');   // 96,000 less both; it used to read "20,000.00 incl. TDS 500.00"
    const plain = [...host().querySelectorAll('.evc-table tbody tr')[2].querySelectorAll('td')].map(text);
    expect(plain[1]).toBe('144,000.00 no GST');
    expect(plain[2]).toBe('144,000.00');
  });

  it('opens the payment in a dialog, says what is wrong under the field, and closes after a save', async () => {
    press(host().querySelectorAll('.evc-table tbody tr')[0], 'Pay');
    expect(host().querySelector('form')).toBeNull();
    expect(text(box()?.querySelector('.ui-modal-title'))).toBe('Pay Spice Route Caterers');
    expect(text(box())).toContain('Bill B-2/2026-27 of 20 Dec 2026. Still owed: ₹75,500.00.');

    fixture.componentInstance.pay!.amount = 0;
    press(box()!, 'Record the payment');
    expect(text(box()?.querySelector('.ui-err'))).toBe('Enter the amount paid.');
    await new Promise(done => setTimeout(done));
    expect(document.activeElement?.id).toBe('evcAmount');

    fixture.componentInstance.pay!.amount = 75500;
    press(box()!, 'Record the payment');
    expect(box()?.querySelector('.ui-err')).toBeNull();
    const sent = backend.expectOne(`${api}/Vendors/bills/4/pay`);
    expect(sent.request.body).toEqual(jasmine.objectContaining({ amount: 75500, paymentModeId: 1 }));
    sent.flush({});
    expect(box()).toBeNull();
    expect(fixture.componentInstance.pay).toBeNull();
  });

  it('adds a bill in a dialog, with each message under its own field and the cursor in the first', async () => {
    press(host(), 'Add a vendor\'s bill');
    expect(host().querySelector('form')).toBeNull();
    expect([...box()!.querySelectorAll('label')].map(text).filter(l => l.endsWith('*'))).toEqual(['Vendor *', 'Bill date *', 'Bill number *', 'Value before GST (₹) *']);
    press(box()!, 'Record the bill');
    const said = [...box()!.querySelectorAll('.ui-field')].filter(f => f.querySelector('.ui-err')).map(f => f.querySelector('input, select')!.id);
    expect(said).toEqual(['evcVendor', 'evcNo', 'evcTaxable']);
    for (const id of said) {
      const field = document.getElementById(id)!;
      expect(field.getAttribute('aria-invalid')).withContext(id).toBe('true');
      expect(document.getElementById(field.getAttribute('aria-describedby')!)).withContext(id).not.toBeNull();
    }
    await new Promise(done => setTimeout(done));
    expect(document.activeElement?.id).toBe('evcVendor');
  });

  it('asks why in a dialog that names the payment, and keeps it open when the API refuses', () => {
    press(host().querySelectorAll('.evc-table tbody tr')[1], 'Reverse');
    expect(text(box())).toContain('₹20,500.00 to Spice Route Caterers on 21 Dec 2026, TDS included.');
    press(box()!, 'Reverse the payment');
    expect(text(box()?.querySelector('.ui-err'))).toBe('Give the reason.');

    fixture.componentInstance.undo!.reason = 'Typed twice';
    press(box()!, 'Reverse the payment');
    backend.expectOne(`${api}/Vendors/payments/71/reverse`).flush('This payment is already reversed.', { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(text(box()?.querySelector('[role="alert"]'))).toBe('This payment is already reversed.');

    press(box()!, 'Keep it');
    expect(box()).toBeNull();
    expect(fixture.componentInstance.undo).toBeNull();
  });
});
