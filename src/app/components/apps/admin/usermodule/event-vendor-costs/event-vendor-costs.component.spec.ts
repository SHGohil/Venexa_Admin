import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from 'src/environments/environment';
import { ToastService } from 'src/app/shared/services/toast.service';
import { VendorAdvanceRow, VendorBillRow } from 'src/app/shared/services/vendors.service';
import { EventVendorCostsComponent } from './event-vendor-costs.component';

describe('EventVendorCostsComponent', () => {
  const api = environment.backendAPIURL;
  let component: EventVendorCostsComponent;
  let backend: HttpTestingController;

  const bill: VendorBillRow = {
    vendorBillId: 4, vendorId: 2, vendorName: 'Shree Decorators', vendorGstin: '36AAACD1234E1Z5', vendorPan: 'AAACD1234E', eventsId: 12, guestName: 'Mehta wedding',
    eventDate: '2026-12-20', category: 'Decor', billNumber: 'DEC-101', billDate: '2026-12-09', description: null, taxable: 30000, gst: 5400, roundOff: 0,
    total: 35400, status: 'Recorded', cancelReason: null, paid: 0, tds: 0, due: 35400, payments: [],
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EventVendorCostsComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error']) },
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
    component.openPay(bill);
    expect(component.pay!.amount).toBe(35400);

    component.pay!.section = 1;                        // 2% of 30,000
    component.sectionChosen(bill);
    expect(component.pay!.tdsAmount).toBe(600);
    expect(component.pay!.amount).toBe(34800);

    const partPaid = { ...bill, paid: 20000, tds: 400, due: 15000 };
    component.openPay(partPaid);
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
    component.openPay(bill);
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
    component.openPay(bill);
    component.pay!.tdsAmount = 300;
    component.savePay();
    expect(component.error).toContain('section');
  });

  it('adds up the bill as typed and records it once per form', () => {
    component.vendors = [{ vendorId: 2, name: 'Shree Decorators', category: 'Decor', contactName: null, phone: null, email: null, address: null,
      gstin: null, pan: null, notes: null, isActive: true, bills: 0, billed: 0, owed: 0, advances: 0 }];
    component.openBill();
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

  const advance: VendorAdvanceRow = {
    vendorId: 2, vendorName: 'Shree Decorators', vendorPan: 'AAACD1234E', eventsId: 12, guestName: 'Mehta wedding', eventDate: '2026-12-20',
    payment: { vendorPaymentId: 9, paidOn: '2026-12-01', amount: 9800, tdsAmount: 200, tdsSection: '194C', tdsRate: 2, mode: 'Bank transfer', reference: null, status: 'Recorded', reverseReason: null, wasAdvance: false },
  };

  it('works out TDS on the whole advance, since there is no bill yet, and records it for the booking', () => {
    component.openAdvance();
    component.advance!.vendorId = 2;
    component.advance!.amount = 10000;
    component.advance!.section = 1;                    // 2% of the whole 10,000
    component.advanceSectionChosen();
    expect(component.advance!.tdsAmount).toBe(200);
    expect(component.advance!.amount).toBe(9800);
    component.advance!.section = null;                 // no TDS after all: the whole advance is paid
    component.advanceSectionChosen();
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
