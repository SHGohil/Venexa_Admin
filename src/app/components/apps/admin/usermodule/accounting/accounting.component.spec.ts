import { NO_ERRORS_SCHEMA } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AccountingPreview } from 'src/app/shared/services/accounting.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { AccountingComponent } from './accounting.component';

/** Review N-FE-1 (12 Dec 2026): a month with only a credit note or vendor entries said "Nothing to export" and hid the download. */
describe('AccountingComponent deciding there is nothing to export', () => {
  let component: AccountingComponent;
  const preview = (counts: Partial<AccountingPreview>): AccountingPreview => ({
    from: '2026-11-01', to: '2026-11-30', invoices: 0, cancelledInvoices: 0, receipts: 0, payouts: 0, invoiced: 0, received: 0, paidOut: 0,
    ledgersNeeded: [], customers: 0, warnings: [], alreadyExported: [], creditNotes: 0, credited: 0, vendorBills: 0, purchased: 0,
    vendorPayments: 0, paidToVendors: 0, vendors: 0, ...counts,
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [AccountingComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [provideHttpClient(), provideHttpClientTesting(),
        { provide: ToastService, useValue: jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error']) },
        { provide: PermissionService, useValue: { has: () => true } }],
    });
    component = TestBed.createComponent(AccountingComponent).componentInstance;
  });

  it('is empty only when there is no voucher of any kind', () => {
    component.preview = preview({});
    expect(component.empty).toBeTrue();
    for (const kind of ['creditNotes', 'vendorBills', 'vendorPayments', 'invoices'] as const) {
      component.preview = preview({ [kind]: 1 });
      expect(component.empty).withContext(kind).toBeFalse();
    }
  });
});
