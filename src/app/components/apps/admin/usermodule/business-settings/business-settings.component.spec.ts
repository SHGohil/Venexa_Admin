import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { BillingService } from 'src/app/shared/services/billing.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { BusinessSettingsComponent, documentNumber, partlySavedText } from './business-settings.component';

// Review UI-10 (10 Dec 2026): after the business details were saved and a later part failed, the page said "Could not save".
describe('partlySavedText', () => {
  it('names the part saved and the part that failed', () => {
    expect(partlySavedText(['the business details'], 'e-invoicing', 'Enter the GSTIN first.'))
      .toBe('Saved: the business details. Not saved: e-invoicing. Enter the GSTIN first.');
  });

  it('lists several saved parts', () => {
    expect(partlySavedText(['e-invoicing switched off', 'the business details', 'GST on advances and the refund voucher prefix'], 'e-invoicing', 'x'))
      .toBe('Saved: e-invoicing switched off, the business details and GST on advances and the refund voucher prefix. Not saved: e-invoicing. x');
  });
});

// Review, UI improvement 15 (14 Dec 2026): the next document numbers, shown beside their prefixes as they are typed.
describe('documentNumber', () => {
  it('writes the number as the API does', () => {
    expect(documentNumber('qt', '2026-27', 42)).toBe('QT/2026-27/0042');
    expect(documentNumber('INV', '2026-27', 10000)).toBe('INV/26-27/10000');   // 17 characters in full: the short year
    expect(documentNumber('QT', '2026-27', 10000)).toBe('QT/2026-27/10000');   // 16: fits as it is
  });
});

// UI-05 (24 Dec 2026): unticking GST on advances hides the refund prefix; a wrong one then refused every Save with nothing red on the page.
describe('the refund voucher prefix of the business profile', () => {
  const setUp = () => {
    const saved = { stateCode: '36', quoteValidDays: 15, holdDays: 3, quotePrefix: 'QT', invoicePrefix: 'INV', receiptPrefix: 'RCPT', advanceGstFrom: '2026-04-01', refundVoucherPrefix: 'RFV' };
    TestBed.configureTestingModule({
      declarations: [BusinessSettingsComponent],
      providers: [
        { provide: BillingService, useValue: { states: () => of([]), business: () => of(saved), nextNumbers: () => of(null) } },
        { provide: ToastService, useValue: {} },
      ],
    }).overrideTemplate(BusinessSettingsComponent, '');
    const component = TestBed.createComponent(BusinessSettingsComponent).componentInstance;
    component.ngOnInit();
    return component.form;
  };

  it('goes back to the saved one when it is wrong and GST on advances is switched off', () => {
    const form = setUp();
    form.controls.refundVoucherPrefix.setValue('R V!');
    expect(form.valid).withContext('on screen, with its message').toBeFalse();
    form.controls.advanceGst.setValue(false);
    expect(form.value.refundVoucherPrefix).toBe('RFV');
    expect(form.valid).toBeTrue();
  });

  it('is kept as typed when it is right', () => {
    const form = setUp();
    form.controls.refundVoucherPrefix.setValue('RR');
    form.controls.advanceGst.setValue(false);
    expect(form.value.refundVoucherPrefix).toBe('RR');
  });
});
