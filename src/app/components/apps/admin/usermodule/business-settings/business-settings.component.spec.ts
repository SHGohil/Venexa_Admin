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

// BUS-02 to BUS-05 (1 Jan 2027): rules between two fields were said in a pop-up only, or not at all.
describe('the rules of the business profile', () => {
  const saved = { legalName: 'Aranya', tradeName: '', addressLine1: 'Plot 12', city: 'Hyderabad', pincode: '500032', stateCode: '36', gstin: '36DEMOV0000D1Z0', pan: 'DEMOV0000D',
    quoteValidDays: 15, holdDays: 3, quotePrefix: 'QT', invoicePrefix: 'INV', receiptPrefix: 'RCPT', refundVoucherPrefix: 'RV', creditNotePrefix: 'CN' };
  let calls: string[];
  const setUp = (more = {}) => {
    calls = [];
    const note = (name: string) => (...args: unknown[]) => { calls.push([name, ...args.map(a => (typeof a === 'object' && a ? (a as any).gstin : a))].join(' ')); return of(undefined); };
    TestBed.configureTestingModule({
      declarations: [BusinessSettingsComponent],
      providers: [
        { provide: BillingService, useValue: { states: () => of([]), business: () => of({ ...saved, ...more }), nextNumbers: () => of(null),
          saveBusiness: note('business'), saveAdvanceGst: note('advance'), saveEInvoice: note('einvoice') } },
        { provide: ToastService, useValue: { success: () => {} } },
      ],
    }).overrideTemplate(BusinessSettingsComponent, '');
    const component = TestBed.createComponent(BusinessSettingsComponent).componentInstance;
    component.ngOnInit();
    return component;
  };
  const type = (c: BusinessSettingsComponent, name: string, value: unknown) => { const f = c.form.get(name)!; f.markAsDirty(); f.setValue(value); };
  const wrong = (c: BusinessSettingsComponent) => Object.entries(c.form.controls).filter(([, f]) => f.invalid).map(([name]) => name);

  it('takes what is saved as it is', () => { expect(wrong(setUp())).toEqual([]); });

  it('marks a PAN that is not in the GSTIN', () => {
    const c = setUp();
    type(c, 'pan', 'abcde1234f');
    expect(wrong(c)).toEqual(['pan']);
    type(c, 'gstin', '36ABCDE1234F1Z5');
    expect(wrong(c)).toEqual([]);
  });

  it('needs one of the two names', () => {
    const c = setUp();
    type(c, 'legalName', '  ');
    expect(wrong(c)).toEqual(['legalName']);
    type(c, 'tradeName', 'Aranya Gardens');
    expect(wrong(c)).toEqual([]);
  });

  it('marks the state or the GSTIN, whichever was changed', () => {
    let c = setUp();
    type(c, 'stateCode', '27');
    expect(wrong(c)).toEqual(['stateCode']);
    type(c, 'stateCode', '36');
    expect(wrong(c)).toEqual([]);
    TestBed.resetTestingModule();
    c = setUp();
    type(c, 'gstin', '27DEMOV0000D1Z0');
    expect(wrong(c)).toEqual(['gstin']);
  });

  it('marks the prefix just typed when another document has it', () => {
    const c = setUp();
    type(c, 'invoicePrefix', 'qt');
    expect(wrong(c)).toEqual(['invoicePrefix']);
    expect(c.prefixError('invoicePrefix')).toBe('This is the prefix of quotes. Choose another.');
    type(c, 'invoicePrefix', 'CN');
    expect(c.prefixError('invoicePrefix')).toBe('This is the prefix of credit notes. Choose another.');
    type(c, 'invoicePrefix', 'RV');
    expect(wrong(c)).toEqual(['invoicePrefix']);
    type(c, 'invoicePrefix', 'TAX');
    expect(wrong(c)).toEqual([]);
  });

  it('keeps the GST number while GST on advances is on, and switches that off before the number goes', () => {
    const c = setUp({ advanceGstFrom: '2026-04-01' });
    type(c, 'gstin', '');
    type(c, 'pan', '');
    expect(wrong(c)).toEqual(['gstin']);
    expect(c.gstinError).toBe('GST on advances needs the GST number. To remove it, switch that off below first.');
    c.save();
    expect(calls).toEqual([]);
    type(c, 'advanceGst', false);
    expect(wrong(c)).toEqual([]);
    c.save();
    expect(calls).toEqual(['advance  RV', 'business ', 'advance  RV']);
  });

  it('keeps what an e-invoice carries while e-invoicing is on', () => {
    const c = setUp({ tradeName: 'Aranya Gardens', eInvoiceFrom: '2026-04-01' });
    for (const name of ['legalName', 'addressLine1', 'city', 'pincode', 'gstin']) { type(c, name, ''); }
    type(c, 'invoicePrefix', 'INVC');
    expect(wrong(c)).toEqual(['legalName', 'addressLine1', 'city', 'pincode', 'gstin', 'invoicePrefix']);
    type(c, 'eInvoice', false);
    expect(wrong(c)).toEqual([]);
  });
});

// UI-05 (24 Dec 2026): unticking GST on advances hides the refund prefix; a wrong one then refused every Save with nothing red on the page.
describe('the refund voucher prefix of the business profile', () => {
  const setUp = () => {
    const saved = { legalName: 'Aranya', stateCode: '36', gstin: '36DEMOV0000D1Z0', quoteValidDays: 15, holdDays: 3, quotePrefix: 'QT', invoicePrefix: 'INV', receiptPrefix: 'RCPT', advanceGstFrom: '2026-04-01', refundVoucherPrefix: 'RFV' };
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
