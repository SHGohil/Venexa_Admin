import { test, expect } from '@playwright/test';
import { API, api, bookFree, iso, signInQuick, watch } from './helpers';

// G-06: what the customer did through a link. The booking's money page lists each link with "Opened N times"; "What they did" opens
// the log the API has always kept (PortalLinks/{id}/log): when the page was opened, the quote accepted, a document downloaded, ...

const a = api();
let counter = 0;
const unique = (): number => (Date.now() % 100000) * 10 + (counter++ % 10);
const LINE = { description: 'Hall rent', quantity: 1, unitPrice: 100000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' };

async function bookingWithQuote(guest: string): Promise<{ eventsId: number; quoteId: number }> {
  await a.post('/Settings/business', { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });
  await a.post('/Settings/portal', { enabled: true, advancePercent: 25 });
  const e = await bookFree(a, {
    eventDate: `${iso(360)}T00:00:00`, personName: 'E2E Exec', guestName: guest, phonenumber: `96${String(unique()).padStart(8, '0')}`,
    venueIds: '4', eventTypeId: 1, eventTimeIds: '3', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 80, messageOptIn: true,
  }, { keepDay: true });
  const q = await a.post('/Quotes', { eventsId: e.eventsId, lines: [LINE] });
  await a.post(`/Quotes/${q.quoteId}/send`);
  return { eventsId: e.eventsId, quoteId: q.quoteId };
}

test('the money page shows what the customer did through a link, and says so when they have done nothing', async ({ page }) => {
  const { eventsId, quoteId } = await bookingWithQuote(`E2E Link Activity ${unique()}`);
  const opened = await a.post('/PortalLinks', { eventsId, days: 30 });
  const unopened = await a.post('/PortalLinks', { eventsId, days: 30 });

  // the customer, through the first link: opens the page twice, downloads the quote, turns messages off, accepts the quote
  const customer = (path: string, body?: unknown) => fetch(`${API}/portal/${opened.token}${path}`, {
    method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
  });
  expect((await customer('')).status).toBe(200);
  expect((await customer('')).status).toBe(200);
  expect((await customer(`/pdf/quote/${quoteId}`)).status).toBe(200);
  expect((await customer('/messages', { on: false })).status).toBe(204);
  expect((await customer('/quote/accept', { quoteId, name: 'Asha Verma', agree: true })).status).toBeLessThan(300);

  await signInQuick(page);
  const problems = watch(page);
  await page.goto(`/#/payments/event/${eventsId}`);
  const card = page.locator('section[aria-label="Customer link"]');

  // the link that was used says how often, and offers what they did; the unused one offers nothing to open
  const usedRow = card.locator('ul.pl-links li', { hasText: 'Opened 2 times' });
  await expect(usedRow).toHaveCount(1);
  await expect(card.locator('ul.pl-links li', { hasText: 'Opened 0 times' })).toHaveCount(1);
  await expect(card.getByRole('button', { name: 'What they did' }), 'only the opened link has an activity to show').toHaveCount(1);

  await usedRow.getByRole('button', { name: 'What they did' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('What the customer did');
  const rows = dialog.locator('tbody tr');
  await expect(rows).toHaveCount(5);                                    // 2 opens, 1 download, messages off, accepted
  const text = (await dialog.locator('tbody').innerText()).replace(/\s+/g, ' ');
  expect(text).toContain('Opened the page');
  expect(text).toContain('Downloaded a document');
  expect(text).toContain('Turned WhatsApp updates off');
  expect(text).toContain('Accepted the quote');
  expect(text).toContain('Asha Verma');                                 // the details say who accepted, as recorded
  expect(text, 'newest first: the acceptance is above the first open').toMatch(/Accepted the quote.*Opened the page/);
  expect(text).not.toContain('viewed');                                 // the raw action names are not what a person reads
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  // the log is for signed-in staff only
  const strangerLog = await fetch(`${API}/PortalLinks/${unopened.portalLinkId}/log`, { headers: { Authorization: 'Bearer not-a-token' } });
  expect(strangerLog.status).toBe(401);

  expect(problems.failed, 'failed API calls').toEqual([]);
});
