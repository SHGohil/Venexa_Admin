import { documentNumber, partlySavedText } from './business-settings.component';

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
