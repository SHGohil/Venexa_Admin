import { test, expect } from '@playwright/test';
import { api, bookFree, iso, signInQuick, watch } from './helpers';

// G-14 and G-27: on their page the customer can ask for changes to a sent quote (it stays open) or decline it; the staff quote
// shows their words and a history of the version.

const a = api();
let counter = 0;
const unique = (): number => (Date.now() % 100000) * 10 + (counter++ % 10);
const LINE = { description: 'Hall rent', quantity: 1, unitPrice: 100000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' };

async function sentQuote(guest: string): Promise<{ eventsId: number; quoteId: number; number: string; token: string }> {
  await a.post('/Settings/business', { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });
  await a.post('/Settings/portal', { enabled: true, advancePercent: 25 });
  const e = await bookFree(a, {
    eventDate: `${iso(300)}T00:00:00`, personName: 'E2E Exec', guestName: guest, phonenumber: `95${String(unique()).padStart(8, '0')}`,
    venueIds: '4', eventTypeId: 1, eventTimeIds: '3', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 80,
  }, { keepDay: true });
  const q = await a.post('/Quotes', { eventsId: e.eventsId, lines: [LINE] });
  await a.post(`/Quotes/${q.quoteId}/send`);
  const link = await a.post('/PortalLinks', { eventsId: e.eventsId, days: 30 });
  return { eventsId: e.eventsId, quoteId: q.quoteId, number: q.number, token: link.token };
}

test('the customer asks for changes on their page and the staff quote shows it with its history', async ({ page, browser }) => {
  const { number, token } = await sentQuote(`E2E Quote Changes ${unique()}`);

  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const customer = await ctx.newPage();
  const customerProblems = watch(customer);
  await customer.goto(`/#/portal/${token}`);
  await customer.getByRole('button', { name: 'Ask for changes' }).click();
  const send = customer.getByRole('button', { name: 'Send to the venue' });
  await customer.locator('#ptRespondName').fill('E2E Customer');
  await send.click();
  await expect(customer.locator('#ptRespondForm .ui-err'), 'a message is needed').toHaveText(['Tell us what you would like changed.']);
  await customer.locator('#ptRespondMessage').fill('Please drop the stage decor.');
  await send.click();
  await expect(customer.locator('.pt-answer')).toContainText('Please drop the stage decor.');
  await expect(customer.getByRole('button', { name: 'Accept quote' }), 'the quote can still be accepted').toBeVisible();
  expect(customerProblems.failed).toEqual([]);
  await ctx.close();

  await signInQuick(page);
  const problems = watch(page);
  await page.goto('/#/quotes');
  await page.getByLabel('Search quotes').fill(number);
  await page.locator('.qt-row', { hasText: number }).first().click();
  await expect(page.locator('.qt-answer')).toContainText('The customer asked for changes');
  await expect(page.locator('.qt-answer')).toContainText('Please drop the stage decor.');
  await page.locator('.qt-history summary').click();
  const history = page.locator('.qt-history-list li');
  await expect(history).toHaveCount(3);
  await expect(history.nth(0)).toContainText('Drafted');
  await expect(history.nth(1)).toContainText('Sent to the customer');
  await expect(history.nth(2)).toContainText('The customer asked for changes');
  expect(problems.failed).toEqual([]);
});

test('the customer declines a quote and can no longer accept it', async ({ browser }) => {
  const { quoteId, token } = await sentQuote(`E2E Quote Decline ${unique()}`);

  const ctx = await browser.newContext();
  const customer = await ctx.newPage();
  const problems = watch(customer);
  await customer.goto(`/#/portal/${token}`);
  await customer.getByRole('button', { name: 'Decline this quote' }).click();
  await customer.locator('#ptRespondName').fill('E2E Customer');
  await customer.getByRole('button', { name: 'Decline the quote' }).click();
  await expect(customer.locator('.pt-doc-meta')).toContainText('Declined');
  await expect(customer.getByRole('button', { name: 'Accept quote' })).toHaveCount(0);
  await expect(customer.getByRole('button', { name: 'Ask for changes' })).toHaveCount(0);
  expect((await a.get(`/Quotes/${quoteId}`)).status).toBe('Rejected');
  expect(problems.failed).toEqual([]);
  await ctx.close();
});
