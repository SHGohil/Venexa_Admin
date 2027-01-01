import { ChangeDetectorRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import Swal from 'sweetalert2';
import { BillingService } from 'src/app/shared/services/billing.service';
import { PaymentsService } from 'src/app/shared/services/payments.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { InvoiceViewComponent } from './invoice-view.component';

// INV-02 (1 Jan 2027): the question said to issue a corrected invoice from the quote, but an accepted quote cannot be corrected.
describe('InvoiceViewComponent (cancelling)', () => {
  const textFor = (invoice: object): string => {
    TestBed.configureTestingModule({
      providers: [
        { provide: BillingService, useValue: {} }, { provide: PaymentsService, useValue: {} }, { provide: ToastService, useValue: {} },
        { provide: PermissionService, useValue: { has: () => true } }, { provide: ActivatedRoute, useValue: {} }, { provide: ChangeDetectorRef, useValue: {} },
      ],
    });
    const page = TestBed.runInInjectionContext(() => new InvoiceViewComponent());
    page.invoice = { invoiceId: 1, number: 'INV/2026-27/0001', irn: null, ...invoice } as any;
    const fire = spyOn(Swal, 'fire').and.resolveTo({ isConfirmed: false } as any);
    page.cancel();
    return (fire.calls.mostRecent().args[0] as any).text;
  };

  it('says that wrong figures need a new quote', () => {
    const text = textFor({ quoteId: 5 });
    expect(text).toContain('make a new quote');
    expect(text).not.toContain('corrected invoice from the quote');
  });

  it('sends a final-count invoice, which has no quote, back to the count', () => {
    const text = textFor({ quoteId: null, irn: 'x' });
    expect(text).toContain('record the final guest count again');
    expect(text).not.toContain('new quote');
    expect(text).toContain('Cancel its IRN');
  });
});
