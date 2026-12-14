import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { PaymentReceiptComponent } from './payment-receipt.component';
import { PaymentsService } from 'src/app/shared/services/payments.service';
import { BillingService } from 'src/app/shared/services/billing.service';

/** Review N-FE-30 to N-FE-37 (12 Dec 2026): money given back without tax on it was printed under "PAYMENT RECEIPT". */
describe('PaymentReceiptComponent', () => {
  function create(): PaymentReceiptComponent {
    TestBed.configureTestingModule({
      declarations: [PaymentReceiptComponent],
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '1' }) } } },
        { provide: PaymentsService, useValue: {} },
        { provide: BillingService, useValue: {} },
      ],
    });
    TestBed.overrideComponent(PaymentReceiptComponent, { set: { template: '' } });
    return TestBed.createComponent(PaymentReceiptComponent).componentInstance;
  }

  it('heads each kind of entry by what it is', () => {
    const page = create();
    const as = (kind: string, taxes: unknown[] = []) => { page.receipt = { kind, taxes } as any; return page.title; };
    expect(as('Payment')).toBe('PAYMENT RECEIPT');
    expect(as('Refund')).toBe('REFUND RECEIPT');
    expect(as('Deposit')).toBe('DEPOSIT RECEIPT');
    expect(as('DepositRefund')).toBe('DEPOSIT REFUND');
    expect(as('Refund', [{ igst: 0 }])).toBe('REFUND VOUCHER');
    expect(as('Payment', [{ igst: 0 }])).toBe('RECEIPT VOUCHER');
  });
});
