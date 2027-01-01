import { NO_ERRORS_SCHEMA } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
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
    ledgersNeeded: [], customers: 0, warnings: [], warningGroups: [], alreadyExported: [], creditNotes: 0, credited: 0, vendorBills: 0, purchased: 0,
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

  // UI-19 (24 Dec 2026): earlier downloads that failed to load read "Nothing downloaded yet", so the same days could be sent twice.
  it('says that the days or the earlier downloads could not be loaded, and loads each again', () => {
    const backend = TestBed.inject(HttpTestingController);
    const down = { status: 500, statusText: 'x' };
    component.ngOnInit();
    expect(component.historyLoaded).toBeFalse();
    backend.expectOne(r => r.url.endsWith('/history')).flush(null, down);
    backend.expectOne(r => r.url.endsWith('/preview')).flush(null, down);
    expect(component.failed).not.toBe('');
    expect(component.historyFailed).not.toBe('');
    expect(component.historyLoaded).toBeFalse();

    component.check();
    component.loadHistory();
    expect([component.failed, component.historyFailed]).toEqual(['', '']);
    backend.expectOne(r => r.url.endsWith('/preview')).flush(preview({}));
    backend.expectOne(r => r.url.endsWith('/history')).flush([]);
    expect(component.historyLoaded).toBeTrue();
  });

  it('keeps the earlier downloads on screen when only the refresh after a download fails', () => {
    const backend = TestBed.inject(HttpTestingController);
    component.loadHistory();
    backend.expectOne(r => r.url.endsWith('/history')).flush([{ accountingExportId: 1 }]);
    component.loadHistory();
    backend.expectOne(r => r.url.endsWith('/history')).flush(null, { status: 500, statusText: 'x' });
    expect(component.historyFailed).toBe('');
    expect(component.history.length).toBe(1);
  });

  it('gives the reason of days the API refused as something to correct, not to try again', () => {
    component.from = '2025-01-01'; component.to = '2026-12-01';
    component.check();
    TestBed.inject(HttpTestingController).expectOne(r => r.url.endsWith('/preview')).flush('Export at most 366 days at a time.', { status: 400, statusText: 'x' });
    expect(component.error).toBe('Export at most 366 days at a time.');
    expect(component.failed).toBe('');
  });

  // ACC-02 (1 Jan 2027): it said nothing, and a check on its way left its loading box on the page for ever.
  it('asks for both days when one is emptied, also while the days before are being checked', () => {
    for (const empty of ['from', 'to'] as const) {
      component.from = '2026-12-01'; component.to = '2026-12-31';
      component.check();
      expect(component.loading).toBeTrue();
      component[empty] = '';
      component.check();
      expect(component.error).toBe('Choose the first and last day.');
      expect(component.loading).withContext(empty).toBeFalse();
      expect(component.preview).toBeNull();
    }
    component.to = '2026-12-31'; component.from = '2026-12-01';
    component.check();
    expect(component.error).toBeNull();
  });

  // ACC-03 (1 Jan 2027): every late receipt had its own alert box, and a real problem was lost among them.
  it('keeps problems apart from what is only included', () => {
    const problem = { problem: true, title: '1 thing to check before you import', items: ['Invoice X does not add up'] };
    const late = { problem: false, title: '9 receipts of earlier days were entered in this period and are included', items: ['a'] };
    component.preview = preview({ warningGroups: [problem, late] });
    expect(component.problems).toEqual([problem]);
    expect(component.included).toEqual([late]);
  });

  it('does not call days in the wrong order a failed load', () => {
    component.from = '2026-12-20'; component.to = '2026-12-01';
    component.check();
    expect(component.error).toBe('The end date is before the start date.');
    expect(component.failed).toBe('');
  });
});
