import { test, expect } from '@playwright/test';
import { API, api, iso, watch, bookFree } from './helpers';

// Phase 12: the customer's pages. What the customer sees first (what waits for them), that a link opens only its own booking,
// and the enquiry form's refusals, failures and double clicks. No staff sign-in anywhere: the private link is the only key.

const a = api();
let counter = 0;
const unique = (): number => (Date.now() % 100000) * 10 + (counter++ % 10);
const BUSINESS = { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' };
const LINE = { description: 'Hall rent', quantity: 1, unitPrice: 100000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' };

/** A booking with a sent quote; returns the event, the quote and (when asked) an invoice. */
async function booking(guest: string, day: number, invoiced = false): Promise<{ eventsId: number; quoteId: number; invoiceId?: number }> {
  await a.post('/Settings/business', BUSINESS);
  let eventsId = 0;
  for (const venue of ['6', '5', '4', '3', '2']) {
    try {
      eventsId = (await bookFree(a, {
        eventDate: `${iso(day)}T00:00:00`, eventEndDate: `${iso(day)}T00:00:00`, personName: 'E2E Exec', guestName: guest,
        phonenumber: `96${String(unique()).padStart(8, '0')}`, venueIds: venue, eventTypeId: 1, eventTimeIds: '2', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 80,
      }, { keepDay: true })).eventsId;
      break;
    } catch (e) { if (!/already booked/i.test(String(e))) throw e; }
  }
  const q = await a.post('/Quotes', { eventsId, lines: [LINE] });
  await a.post(`/Quotes/${q.quoteId}/send`);
  if (!invoiced) return { eventsId, quoteId: q.quoteId };
  await a.post(`/Quotes/${q.quoteId}/accept`);
  const inv = await a.post('/Invoices', { quoteId: q.quoteId });
  return { eventsId, quoteId: q.quoteId, invoiceId: inv.invoiceId };
}

test.describe('the customer page', () => {
  test('says what waits for the customer, and the list follows what they do', async ({ page }) => {
    await a.post('/Settings/portal', { enabled: true, advancePercent: 25 });
    const guest = `E2E Portal Steps ${unique()}`;
    const b = await booking(guest, 210);
    const link = await a.post('/PortalLinks', { eventsId: b.eventsId });

    const problems = watch(page);
    await page.goto(`/#/portal/${link.token}`);
    await expect(page.locator('html')).toHaveClass(/vx-luxe/);
    await expect(page.getByRole('heading', { name: guest, level: 1 })).toBeVisible({ timeout: 15_000 });
    const todo = page.locator('.pt-todo');
    await expect(todo).toContainText('Accept your quote');

    // the link in the list goes to the quote
    await todo.getByRole('button', { name: /Accept your quote/ }).click();
    await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe('pt-quote');

    await page.locator('input[name=acceptName]').fill('E2E Customer');
    await page.locator('input[name=acceptAgree]').check();
    await page.getByRole('button', { name: 'Accept quote' }).click();
    await expect(page.locator('body')).toContainText('Accepted by E2E Customer', { timeout: 15_000 });
    await expect(todo).not.toContainText('Accept your quote');
    expect(problems.failed).toEqual([]);
    expect(problems.errors).toEqual([]);
  });

  test('a link opens only its own booking: another booking\'s files are refused, and a made-up link shows nothing', async ({ page, request }) => {
    await a.post('/Settings/portal', { enabled: true, advancePercent: 25 });
    const mine = await booking(`E2E Portal Mine ${unique()}`, 211, true);
    const theirsGuest = `E2E Portal Theirs ${unique()}`;
    const theirs = await booking(theirsGuest, 212, true);
    const link = await a.post('/PortalLinks', { eventsId: mine.eventsId });

    // the page shows only its own booking
    await page.goto(`/#/portal/${link.token}`);
    await expect(page.locator('.pt-facts')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('body')).not.toContainText(theirsGuest);

    // its own invoice opens; the other booking's invoice and quote do not, through this link
    const own = await request.get(`${API}/portal/${link.token}/pdf/invoice/${mine.invoiceId}`);
    expect(own.status()).toBe(200);
    for (const path of [`invoice/${theirs.invoiceId}`, `quote/${theirs.quoteId}`]) {
      const other = await request.get(`${API}/portal/${link.token}/pdf/${path}`);
      expect(other.status(), `${path} through another booking's link`).toBeGreaterThanOrEqual(400);
    }

    // a made-up link: the API refuses it and the page says so, with no details
    const fake = 'x'.repeat(43);
    expect((await request.get(`${API}/portal/${fake}`)).status()).toBeGreaterThanOrEqual(400);
    await page.goto(`/#/portal/${fake}`);
    await page.reload();
    await expect(page.locator('body')).toContainText('This page is not available', { timeout: 15_000 });
    await expect(page.locator('.pt-facts')).toHaveCount(0);
  });
});

test.describe('the enquiry form', () => {
  async function upToDetails(page: import('@playwright/test').Page) {
    await page.goto('/#/enquire');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 15_000 });
    if (await page.locator('.pe-venue').count()) await page.locator('.pe-venue').last().click();
    await expect(page.locator('.pe-day').first()).toBeVisible();
    for (let i = 0; i < 6 && !(await page.locator('.pe-day.pe-free').count()); i++) {
      await page.getByRole('button', { name: 'Next month' }).click();
      await expect(page.locator('.pe-day').first()).toBeVisible();
    }
    await page.locator('.pe-day.pe-free').last().click();
    await page.locator('.pe-slot:not([disabled])').first().click();
  }

  test('refuses missing details on the page, says so when the server fails, and sends a double click once', async ({ page }) => {
    const venues: { venueId: number }[] = await a.get('/Venues');
    await a.post('/Settings/public', { enabled: true, venueIds: venues.map(v => v.venueId), intro: 'E2E intro', alertPhones: '' });
    await upToDetails(page);

    // nothing typed: said beside the fields, nothing sent
    let posts = 0;
    page.on('request', r => { if (r.method() === 'POST' && r.url().includes('/public/enquiry')) posts++; });
    await page.getByRole('button', { name: 'Send enquiry' }).click();
    await expect(page.locator('.pe-error')).toContainText('Please check your details');
    await expect(page.getByText('Please tell us your name.')).toBeVisible();
    expect(posts).toBe(0);

    // the server fails: the page says so and keeps what was typed; no thank-you
    await page.locator('input[formControlName=name]').fill(`E2E Visitor ${unique()}`);
    await page.locator('input[formControlName=phone]').fill('9444012399');
    await page.route('**/api/public/enquiry', route => route.fulfill({ status: 500, contentType: 'text/plain', body: '' }));
    await page.getByRole('button', { name: 'Send enquiry' }).click();
    await expect(page.locator('.pe-error')).toContainText('could not send that');
    await expect(page.locator('body')).not.toContainText('we have your enquiry');
    await expect(page.locator('input[formControlName=name]')).not.toHaveValue('');

    // a slow server and a double click: one enquiry
    await page.unroute('**/api/public/enquiry');
    await page.route('**/api/public/enquiry', async route => { await new Promise(r => setTimeout(r, 1500)); await route.continue(); });
    posts = 0;
    await page.waitForTimeout(3000);   // the form ignores anything sent faster than a person could type (anti-bot)
    await page.getByRole('button', { name: 'Send enquiry' }).dblclick();
    await expect(page.locator('body')).toContainText('we have your enquiry', { timeout: 20_000 });
    expect(posts, 'one request for a double click').toBe(1);
  });
});
