import { Locator, Page, expect, test } from '@playwright/test';
import { api, bookFree, iso, signInQuick } from './helpers';

// UI-19 (24 Dec 2026): 14 pages said that they could not load and left the person to refresh the whole browser page. Each now has the
// same "Try again" as the other lists, and it asks for the page's small lists (halls, payment modes, dishes) again too.
const a = api();
const FAULT = 'Something went wrong on the server.';
const HALL = { description: 'Hall rent', quantity: 1, unitPrice: 100000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' };
let ids: { event: number; quote: number; invoice: number; payment: number };

/** Every load of the page fails, as on a server fault; saves and the frame around the page (menu, bell) go through. */
async function failing(page: Page): Promise<void> {
  await page.route(/\/api\//, r => {
    const q = r.request();
    if (q.method() !== 'GET' || /\/me($|\/)|EventNotifications\/summary/.test(q.url())) { return r.fallback(); }
    return r.fulfill({
      status: 500, body: JSON.stringify({ title: 'x', status: 500, traceId: '0123456789abcdef0123456789abcdef' }),
      headers: { 'access-control-allow-origin': q.headers()['origin'] ?? '*', 'access-control-allow-credentials': 'true', 'content-type': 'application/problem+json' },
    });
  });
}

/** Opens the page with the server failing, lets the server answer again, and presses the page's own Try again. */
async function failThenRetry(page: Page, route: string, says: string): Promise<Locator> {
  await failing(page);
  await page.goto('about:blank');
  await page.goto('/#' + route);
  const box = page.getByRole('alert').filter({ hasText: says });
  await expect(box, route).toContainText(FAULT);
  await expect(box, `${route}: no code nobody can use`).not.toContainText('Reference');
  await page.waitForTimeout(800);
  await expect(page.locator('.swal2-popup'), `${route}: the page says it, no pop-up`).toHaveCount(0);
  await page.unroute(/\/api\//);
  await box.getByRole('button', { name: 'Try again' }).click();
  await expect(box, `${route}: loaded after Try again`).toHaveCount(0);
  return box;
}

test.describe('Try again after a failed load', () => {
  test.beforeAll(async () => {
    const day = `${iso(440)}T00:00:00`;
    const { eventsId } = await bookFree(a, { eventDate: day, eventEndDate: day, personName: 'E2E Exec', guestName: `E2E Retry ${Date.now() % 1e6}`, phonenumber: `96${String(Date.now()).slice(-8)}`, venueIds: '1', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 80 });
    await a.post('/Settings/business', { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });
    const { quoteId } = await a.post('/Quotes', { eventsId, lines: [HALL] });
    await a.post(`/Quotes/${quoteId}/send`);
    await a.post(`/Quotes/${quoteId}/accept`);
    const { invoiceId } = await a.post('/Invoices', { quoteId });
    const paymentModeId = (await a.get('/PaymentModes'))[0].paymentModeId;
    await a.post('/Payments', { eventsId, paymentModeId, kind: 'Payment', amount: 20000 });
    ids = { event: eventsId, quote: quoteId, invoice: invoiceId, payment: (await a.get(`/Payments/event/${eventsId}`)).payments[0].paymentId };
  });
  test.beforeEach(async ({ page }) => { await signInQuick(page); });

  test('the money and report pages', async ({ page }) => {
    await failThenRetry(page, '/insights', 'The report could not be shown');
    await expect(page.locator('.in-period')).toBeVisible();
    expect(await page.locator('#inVenue option').count(), 'the halls to filter by are there too').toBeGreaterThan(1);
    await failThenRetry(page, '/payments/received', 'The payments could not be loaded');
    await failThenRetry(page, '/credit-notes', 'The credit notes could not be loaded');
    await failThenRetry(page, '/cancellations', 'The report could not be loaded');
    await failThenRetry(page, '/vendors', 'The vendors could not be loaded');
    await expect(page.locator('.vn-skeleton')).toHaveCount(0);
  });

  test('dates the API refuses: the reason, and no Try again, because only other dates help', async ({ page }) => {
    const refused = async (route: string, from: string, to: string, press?: string) => {
      await page.goto('/#' + route);
      if (route === '/vendors') { await page.getByRole('tab', { name: 'Event margin' }).click(); }
      await page.locator(from).fill('2026-12-20');
      await page.locator(to).fill('2026-12-01');
      if (press) { await page.getByRole('button', { name: press, exact: true }).click(); }
      const said = page.getByRole('alert').filter({ hasText: /before (the|its)|at most|up to/ });
      await expect(said, route).toBeVisible();
      await expect(said.getByRole('button'), route).toHaveCount(0);
      await expect(page.locator('.swal2-popup'), route).toHaveCount(0);
    };
    await refused('/payments/received', '#plFrom', '#plTo', 'Show');
    await refused('/credit-notes', '#plFrom', '#plTo', 'Show');
    await refused('/cancellations', '#cnFrom', '#cnTo', 'Show');
    await refused('/vendors', '#vnFrom', '#vnTo', 'Show');
  });

  test('Accounts export: the days, and the earlier downloads, which used to read "Nothing downloaded yet"', async ({ page }) => {
    await failing(page);
    await page.goto('/#/accounting');
    const days = page.getByRole('alert').filter({ hasText: 'These days could not be checked' });
    const earlier = page.getByRole('alert').filter({ hasText: 'The earlier downloads could not be loaded' });
    await expect(days).toContainText(FAULT);
    await expect(earlier).toContainText(FAULT);
    await expect(page.getByText('Nothing downloaded yet')).toHaveCount(0);
    await page.unroute(/\/api\//);
    await days.getByRole('button', { name: 'Try again' }).click();
    await expect(days).toHaveCount(0);
    await earlier.getByRole('button', { name: 'Try again' }).click();
    await expect(earlier).toHaveCount(0);
    // dates in the wrong order are not a failed load: no Try again for those
    await page.locator('#accFrom').fill('2026-12-20');
    await page.locator('#accTo').fill('2026-12-01');
    const wrong = page.getByRole('alert').filter({ hasText: 'The end date is before the start date.' });
    await expect(wrong).toBeVisible();
    await expect(wrong.getByRole('button')).toHaveCount(0);
  });

  test('Import from Excel says it on the page, and lists the columns after Try again', async ({ page }) => {
    await failThenRetry(page, '/settings/import', 'The list of columns could not be loaded');
    await expect(page.locator('.im-columns')).toBeVisible();
  });

  test('one booking: its money, its function sheet and its operations page, with their choices', async ({ page }) => {
    await failThenRetry(page, `/payments/event/${ids.event}`, "This booking's money could not be opened");
    await page.getByRole('button', { name: 'Record payment' }).first().click();
    expect(await page.locator('.cdk-dialog-container select option').count(), 'the payment modes are there too').toBeGreaterThan(1);
    await failThenRetry(page, `/function-sheets/event/${ids.event}`, 'This function sheet could not be opened');
    await failThenRetry(page, `/operations/event/${ids.event}`, 'This event could not be opened');
  });

  test('the four pages to print', async ({ page }) => {
    await failThenRetry(page, `/quotes/${ids.quote}/print`, 'This quote could not be opened');
    await failThenRetry(page, `/invoices/${ids.invoice}`, 'This invoice could not be opened');
    await failThenRetry(page, `/payments/${ids.payment}/receipt`, 'This receipt could not be opened');
    await failThenRetry(page, `/function-sheets/event/${ids.event}/print`, 'This function sheet could not be opened');
    await expect(page.locator('.ui-docbar-num')).toBeVisible();
  });
});
