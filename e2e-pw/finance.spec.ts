import { test, expect } from '@playwright/test';
import { api, iso, signInQuick, watch, bookFree } from './helpers';

// Phase 08.1: the corrections from the Phase 08 final review (VENEXA_PHASE_08_FINAL_REVIEW.md).
// I2 quote totals never stale; I3/I4/I5/I22/I23 money captions; I9 danger confirmations; I11 the booking's money on the invoice page.
// Every figure is still the API's: these tests read what the screens say about the API's numbers.

const a = api();
let counter = 0;
const unique = (): number => (Date.now() % 100000) * 10 + (counter++ % 10);
const BUSINESS = { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' };
const HALL = { description: 'Hall rent', quantity: 1, unitPrice: 100000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' };

async function booking(guest: string, day: number): Promise<number> {
  const e = await bookFree(a, {
    eventDate: `${iso(day)}T00:00:00`, eventEndDate: `${iso(day)}T00:00:00`, personName: 'E2E Exec', guestName: guest,
    phonenumber: `91${String(unique()).padStart(8, '0')}`, venueIds: '1', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 60,
  }, { keepDay: true });
  return e.eventsId;
}

async function acceptedQuote(eventsId: number): Promise<number> {
  await a.post('/Settings/business', BUSINESS);
  const q = await a.post('/Quotes', { eventsId, lines: [HALL] });
  await a.post(`/Quotes/${q.quoteId}/send`);
  await a.post(`/Quotes/${q.quoteId}/accept`);
  return q.quoteId;
}

async function mode(): Promise<number> {
  const modes: { paymentModeId: number; isActive: boolean }[] = await a.get('/PaymentModes');
  return modes.find(m => m.isActive)!.paymentModeId;
}

test.describe('quote totals (I2)', () => {
  test('are shown only when the server worked them out for the lines on screen: failure, retry, changed lines, incomplete lines', async ({ page }) => {
    const id = await booking(`E2E Totals ${unique()}`, 300);
    await a.post('/Settings/business', BUSINESS);
    const q = await a.post('/Quotes', { eventsId: id, lines: [HALL] });   // a draft

    await signInQuick(page);
    await page.goto('/#/quotes');
    await page.getByLabel('Search quotes').fill(q.number);
    await page.locator('.qt-row', { hasText: q.number }).first().click();

    // success: the server's totals for 1 × 1,00,000 at 18%
    const totals = page.locator('dl.qt-totals');
    await expect(totals).toContainText('1,18,000.00', { timeout: 15_000 });

    // the server refuses the next working-out: no old totals, a message and Try again
    await page.route('**/api/Quotes/preview', route => route.fulfill({ status: 500, contentType: 'text/plain', body: 'boom' }));
    await page.getByLabel('Quantity').first().fill('2');
    await expect(page.locator('.qt-preview-failed')).toBeVisible({ timeout: 10_000 });
    await expect(totals, 'the old totals are not shown for changed lines').toHaveCount(0);

    // retry once the server answers again: the totals for 2 × 1,00,000
    await page.unroute('**/api/Quotes/preview');
    await page.locator('.qt-preview-failed').getByRole('button', { name: 'Try again' }).click();
    await expect(totals).toContainText('2,36,000.00', { timeout: 10_000 });
    await expect(page.locator('.qt-preview-failed')).toHaveCount(0);

    // an incomplete line: no totals until it can be priced
    await page.getByRole('button', { name: '+ Custom line' }).click();
    await expect(page.getByText('Totals appear once every line has a description')).toBeVisible({ timeout: 10_000 });
    await expect(totals).toHaveCount(0);
  });
});

test.describe('the booking ledger says what its figures mean', () => {
  test('overdue instalments, refunds, deposits (I3, I4, I22)', async ({ page }) => {
    const id = await booking(`E2E Captions ${unique()}`, 301);
    await acceptedQuote(id);
    const m = await mode();
    await a.put(`/Payments/event/${id}/plan`, { instalments: [{ label: 'Advance', amount: 59000, dueDate: iso(-3) }, { label: 'Balance', amount: 59000, dueDate: iso(30) }] });
    await a.post('/Payments', { eventsId: id, paymentModeId: m, kind: 'Payment', amount: 20000 });
    await a.post('/Payments', { eventsId: id, paymentModeId: m, kind: 'Refund', amount: 5000 });
    await a.post('/Payments', { eventsId: id, paymentModeId: m, kind: 'Deposit', amount: 10000 });

    await signInQuick(page);
    const problems = watch(page);
    await page.goto(`/#/payments/event/${id}`);
    await expect(page.locator('.pl-overdue-cap')).toHaveText('unpaid instalments past their due date', { timeout: 15_000 });
    await expect(page.locator('.pl-refunded')).toContainText('after ₹5,000.00 refunded');
    await expect(page.locator('.pl-held')).toContainText('held, not counted as paid');
    expect(problems.failed).toEqual([]);
  });

  test('an overpayment is explained, not shown as a negative amount still to pay (I23)', async ({ page }) => {
    // the API refuses a payment over what is owed; an overpayment arises when what is owed drops afterwards (here a credit note)
    const id = await booking(`E2E Overpaid ${unique()}`, 302);
    const inv = await a.post('/Invoices', { quoteId: await acceptedQuote(id) });
    await a.post('/Payments', { eventsId: id, paymentModeId: await mode(), kind: 'Payment', amount: 118000, invoiceId: inv.invoiceId });
    await a.post('/CreditNotes', { invoiceId: inv.invoiceId, reason: 'e2e goodwill', lines: [{ description: 'Goodwill', quantity: 1, unitPrice: 10000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' }] });

    await signInQuick(page);
    await page.goto(`/#/payments/event/${id}`);
    const over = page.locator('.pl-over');
    await expect(over).toContainText('Nothing', { timeout: 15_000 });
    await expect(over).toContainText('₹11,800.00 received over what is owed');   // 1,18,000 received, 1,06,200 owed
  });
});

test.describe('the invoice page', () => {
  test('shows the booking\'s money as booking totals, and Cancel invoice asks with a danger button (I11, I9)', async ({ page }) => {
    const id = await booking(`E2E Invoice ${unique()}`, 303);
    const quoteId = await acceptedQuote(id);
    const inv = await a.post('/Invoices', { quoteId });
    await a.post('/Payments', { eventsId: id, paymentModeId: await mode(), kind: 'Payment', amount: 18000 });

    await signInQuick(page);
    await page.goto(`/#/invoices/${inv.invoiceId}`);
    const panel = page.locator('.iv-booking:not(.iv-settled)');
    await expect(panel).toContainText('Whole booking, not this invoice alone', { timeout: 15_000 });
    await expect(panel).toContainText('₹18,000.00');
    await expect(panel).toContainText('₹1,00,000.00');   // still to pay for the booking: 1,18,000 − 18,000
    await expect(panel).toContainText('what falls to');

    // G-07: this invoice's own settlement, the booking's money paying its oldest invoice first
    const own = page.locator('.iv-settled');
    await expect(own).toContainText(`Paid and left on ${inv.number}`);
    await expect(own).toContainText('₹18,000.00');
    await expect(own).toContainText('₹1,00,000.00');

    await page.goto(`/#/invoices`);
    await page.getByLabel(/Search invoices/i).fill(inv.number);
    const row = page.locator('tr', { hasText: inv.number });
    await expect(row.locator('.inv-paid')).toHaveText('₹18,000.00');
    await expect(row.locator('.inv-balance')).toHaveText('₹1,00,000.00');
    await page.goto(`/#/invoices/${inv.invoiceId}`);

    await page.getByRole('button', { name: 'Cancel invoice' }).click();
    await expect(page.locator('.swal2-confirm.ui-swal-danger')).toBeVisible();
    await page.getByRole('button', { name: 'Keep it' }).click();
    await expect(page.locator('.swal2-popup')).toHaveCount(0);
  });

  test('a cancelled invoice explains that the accepted quote may still be what is owed (I5)', async ({ page }) => {
    const id = await booking(`E2E Cancelled ${unique()}`, 304);
    const quoteId = await acceptedQuote(id);
    const inv = await a.post('/Invoices', { quoteId });
    await a.post(`/Invoices/${inv.invoiceId}/cancel`, { reason: 'e2e correction' });

    await signInQuick(page);
    await page.goto(`/#/invoices/${inv.invoiceId}`);
    await expect(page.locator('.iv-note')).toContainText('no longer counts as invoiced', { timeout: 15_000 });
    await expect(page.locator('.iv-note')).toContainText('goes back to the accepted quote');
  });
});
