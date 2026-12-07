import { test, expect } from '@playwright/test';
import { api, bookFree, iso, signInQuick, watch } from './helpers';

// G-08: Money received and Credit notes list a period across bookings.

const a = api();
let counter = 0;
const unique = (): number => (Date.now() % 100000) * 10 + (counter++ % 10);

test('a payment and a credit note recorded today show on Money received and Credit notes', async ({ page }) => {
  await a.post('/Settings/business', { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });
  const guest = `E2E Period ${unique()}`;
  const e = await bookFree(a, {
    eventDate: `${iso(320)}T00:00:00`, personName: 'E2E Exec', guestName: guest, phonenumber: `94${String(unique()).padStart(8, '0')}`,
    venueIds: '4', eventTypeId: 1, eventTimeIds: '3', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 80,
  }, { keepDay: true });
  const q = await a.post('/Quotes', { eventsId: e.eventsId, lines: [{ description: 'Hall rent', quantity: 1, unitPrice: 100000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' }] });
  await a.post(`/Quotes/${q.quoteId}/send`);
  await a.post(`/Quotes/${q.quoteId}/accept`);
  const inv = await a.post('/Invoices', { quoteId: q.quoteId });
  const modes: { paymentModeId: number }[] = await a.get('/PaymentModes');
  await a.post('/Payments', { eventsId: e.eventsId, amount: 12345, paymentModeId: modes[0].paymentModeId, reference: 'E2E PERIOD' });
  await a.post('/CreditNotes', { invoiceId: inv.invoiceId, reason: 'E2E period goodwill', lines: [{ description: 'Goodwill', quantity: 1, unitPrice: 1000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' }] });

  await signInQuick(page);
  const problems = watch(page);
  await page.goto('/#/payments/received');
  await page.getByRole('button', { name: 'Today' }).click();
  const row = page.locator('tbody tr', { hasText: guest });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('12,345.00');
  await expect(row).toContainText('E2E PERIOD');
  await page.locator('#plKind').selectOption({ label: 'Refunds' });
  await expect(page.locator('tbody tr', { hasText: guest })).toHaveCount(0);

  await page.goto('/#/credit-notes');
  await page.getByRole('button', { name: 'Today' }).click();
  const credit = page.locator('tbody tr', { hasText: guest });
  await expect(credit).toHaveCount(1);
  await expect(credit).toContainText('E2E period goodwill');
  await expect(credit).toContainText('1,180.00');
  expect(problems.failed).toEqual([]);
});
