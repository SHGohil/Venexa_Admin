import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'fs';
import { api, bookFree, iso, signInQuick, PASSWORD } from './helpers';

// UI-32, UI-37 and UI-40 (24 Dec 2026): a label on every box in a question, the cursor where the next step is, one word for a thing.

const a = api();
let counter = 0;
const unique = (): number => (Date.now() % 100000) * 10 + (counter++ % 10);
const LINE = { description: 'Hall rent', quantity: 1, unitPrice: 100000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' };

const booking = (status: number, over: Record<string, unknown> = {}): Promise<any> => bookFree(a, {
  eventDate: `${iso(200)}T00:00:00`, personName: 'E2E Exec', guestName: `E2E Words ${unique()}`, phonenumber: `94${String(unique()).padStart(8, '0')}`,
  venueIds: '4', eventTypeId: 1, eventTimeIds: '2', eventStatusId: status, eventFoodtypeId: 1, comment: 'e2e', guestCount: 80, ...over,
});

async function sentQuote(eventsId: number): Promise<number> {
  await a.post('/Settings/business', { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });
  const q = await a.post('/Quotes', { eventsId, lines: [LINE] });
  await a.post(`/Quotes/${q.quoteId}/send`);
  return q.quoteId;
}

/** The question on screen has a box with a visible label of its own; then it is closed, and the button that asked it has the cursor again. */
async function labelled(page: Page, open: Locator, label: string): Promise<void> {
  await open.click();
  await expect(page.locator('.swal2-popup').getByLabel(label, { exact: true })).toBeFocused();
  await expect(page.locator('.swal2-input-label')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.swal2-popup')).toHaveCount(0);
  await expect(open).toBeFocused();
}

test('every question that asks for words has a label above its box (UI-32)', async ({ page }) => {
  const { eventsId } = await booking(2);
  const quoteId = await sentQuote(eventsId);
  await a.post(`/Quotes/${quoteId}/accept`);
  const invoice = await a.post('/Invoices', { quoteId });
  const modes: any[] = await a.get('/PaymentModes');
  await a.post('/Payments', { eventsId, paymentModeId: modes.find(m => m.isActive).paymentModeId, amount: 5000 });
  await a.post('/Agreements', { eventsId });
  await a.post(`/Agreements/${(await a.get(`/Agreements?eventId=${eventsId}`))[0].agreementId}/send`);

  await signInQuick(page);
  await page.goto(`/#/invoices/${invoice.invoiceId}`);
  await labelled(page, page.getByRole('button', { name: 'Cancel invoice' }), 'Reason for cancelling');

  await page.goto(`/#/payments/event/${eventsId}`);
  await labelled(page, page.getByRole('button', { name: /^Reverse/ }).first(), 'Reason for reversing');
  await labelled(page, page.getByRole('button', { name: 'Void', exact: true }), 'Reason for voiding');
  await labelled(page, page.getByRole('button', { name: 'Paper copy signed' }), 'Name of the person who signed');

  // the first issue asks for nothing; the next one says what changed
  await page.goto(`/#/function-sheets/event/${eventsId}`);
  await page.getByLabel('Layout notes').fill('Stage at the far end');
  await page.getByRole('button', { name: /^Issue/ }).first().click();
  await expect(page.locator('.swal2-popup')).toBeVisible();
  await expect(page.locator('.swal2-popup').getByRole('textbox')).toHaveCount(0);
  await page.locator('.swal2-confirm').click();
  await expect(page.locator('.swal2-popup')).toHaveCount(0);
  await labelled(page, page.getByRole('button', { name: /^Issue/ }).first(), 'What changed');
});
