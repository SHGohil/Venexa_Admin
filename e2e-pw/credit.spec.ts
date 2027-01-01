import { test, expect } from '@playwright/test';
import { API, adminToken, api, iso, signInQuick, watch, bookFree } from './helpers';

// A credit note issued through the dialog, and what it does to the invoice page, the ledger and the GST register.

const a = api();
let counter = 0;
const unique = (): number => (Date.now() % 100000) * 10 + (counter++ % 10);

test('a goodwill credit is issued from the invoice page and lowers what is owed', async ({ page }) => {
  await a.post('/Settings/business', { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });
  const e = await bookFree(a, {
    eventDate: `${iso(330)}T00:00:00`, eventEndDate: `${iso(330)}T00:00:00`, personName: 'E2E Exec', guestName: `E2E Credit Guest ${unique()}`, phonenumber: `95${String(unique()).padStart(8, '0')}`,
    venueIds: '3', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 100,
  }, { keepDay: true });
  const q = await a.post('/Quotes', { eventsId: e.eventsId, lines: [{ description: 'Hall rent', quantity: 1, unitPrice: 100000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' }] });
  await a.post(`/Quotes/${q.quoteId}/send`);
  await a.post(`/Quotes/${q.quoteId}/accept`);
  const inv = await a.post('/Invoices', { quoteId: q.quoteId });

  await signInQuick(page);
  const problems = watch(page);
  await page.goto(`/#/invoices/${inv.invoiceId}`);
  await expect(page.locator('app-credit-notes')).toContainText('No credit notes');

  await page.getByRole('button', { name: 'Issue a credit note' }).click();
  await page.getByRole('button', { name: 'Issue credit note' }).click();                      // nothing entered yet: it says what is missing
  await expect(page.locator('#cnReason')).toBeFocused();
  await page.locator('input[aria-label="Quantity to credit for line 1"]').fill('2');
  await expect(page.locator('#cn-quantity-0')).toHaveText('The invoice had only 1.');
  await page.locator('input[aria-label="Quantity to credit for line 1"]').fill('0');

  await page.locator('#cnReason').fill('Discount agreed after the booking');
  await page.getByRole('button', { name: '+ Add a line of your own' }).click();
  await page.locator('input[aria-label="Description of line 2"]').fill('Goodwill discount');
  await page.locator('input[aria-label="Rate for line 2"]').fill('10000');
  await expect(page.locator('.cn-grand')).toContainText('11,800.00');                            // 10,000 plus 18% GST, worked out by the server
  await expect(page.locator('.cn-totals')).toContainText('CGST');

  // asking for more than the invoice has left is stopped before it is sent
  await page.locator('input[aria-label="Rate for line 2"]').fill('500000');
  await expect(page.locator('.cn-totals .cn-error')).toContainText('still left to credit');
  await expect(page.getByRole('button', { name: 'Issue credit note' })).toBeDisabled();
  await page.locator('input[aria-label="Rate for line 2"]').fill('10000');
  await expect(page.getByRole('button', { name: 'Issue credit note' })).toBeEnabled();
  await page.getByRole('button', { name: 'Issue credit note' }).click();

  const row = page.locator('app-credit-notes tbody tr').first();
  await expect(row).toContainText('CN/');
  await expect(row).toContainText('11,800.00');
  // the strip under the list: "Still owed on this invoice ₹1,06,200.00 before payments" (Phase 08 layout)
  await expect(page.locator('app-credit-notes .cn-sum')).toContainText('Still owed on this invoice');
  await expect(page.locator('app-credit-notes .cn-sum')).toContainText('₹1,06,200.00');

  // the ledger now asks for less, and says why
  await page.goto(`/#/payments/event/${e.eventsId}`);
  await expect(page.locator('.pl-cards')).toContainText('1,06,200.00');
  await expect(page.locator('.pl-cards')).toContainText('11,800.00 credited');
  expect((await a.get(`/Payments/event/${e.eventsId}`)).billed).toBe(106200);

  // and the accountant's register lists it, negative
  const res = await fetch(`${API}/Accounting/gst?from=${iso(0)}&to=${iso(0)}&report=register`, { headers: { Authorization: `Bearer ${adminToken()}` } });
  expect(res.status).toBe(200);
  const csv = await res.text();
  expect(csv).toContain('"Credit note"');
  expect(csv).toContain('"-10000.00"');
  expect(problems.failed).toEqual([]);
});
