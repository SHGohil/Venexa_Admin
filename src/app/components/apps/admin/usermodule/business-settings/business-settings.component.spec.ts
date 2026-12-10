import { partlySavedText } from './business-settings.component';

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
