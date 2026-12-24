import { Page, expect, test } from '@playwright/test';
import { api, bookFree, iso, signInQuick } from './helpers';

// UI-18 (24 Dec 2026): a failed load was said twice, in a pop-up over the page and on the page, and four pages gave a reason that was not
// true ("The booking may have been deleted" when the server had failed). The failures are made in the browser.
const a = api();
const FAULT = 'Something went wrong on the server.';
const GONE = /may have been deleted|may not exist/;

/** Every load whose address matches fails with this status; saves and the frame around the page (menu, bell) go through. */
async function failing(page: Page, url: RegExp, status: number, body: string = JSON.stringify({ title: 'x', status, traceId: '0123456789abcdef0123456789abcdef' })): Promise<void> {
  await page.unroute(/\/api\//);
  await page.route(/\/api\//, r => {
    const q = r.request();
    if (q.method() !== 'GET' || !url.test(q.url()) || /\/me($|\/)|EventNotifications\/summary/.test(q.url())) { return r.fallback(); }
    const headers = { 'access-control-allow-origin': q.headers()['origin'] ?? '*', 'access-control-allow-credentials': 'true', 'content-type': body.startsWith('{') ? 'application/problem+json' : 'text/plain' };
    return r.fulfill({ status, headers, body });
  });
}

const popup = (page: Page) => page.locator('.swal2-popup');

/** The pop-up waits a moment for the page to speak first, so "no pop-up" is checked after that moment. */
async function noPopup(page: Page): Promise<void> {
  await page.waitForTimeout(1200);
  await expect(popup(page)).toHaveCount(0);
}

test.describe('a page that could not load', () => {
  test.beforeEach(async ({ page }) => { await signInQuick(page); });

  test('says it once, on the page, when the server fails', async ({ page }) => {
    await failing(page, /\/api\//, 500);
    for (const [route, says] of [['/quotes', 'The quotes could not be loaded'], ['/calendar', 'This month could not be loaded'], ['/settings/approvals', 'The change requests could not be loaded'],
      ['/settings/users', 'The users could not be loaded'], ['/settings/roles', 'The roles could not be loaded'], ['/function-sheets', 'The sheets could not be loaded'], ['/dashboard', 'Revenue could not be loaded']]) {
      await page.goto('/#' + route);
      const box = page.locator('app-empty-state', { hasText: says }).first();
      await expect(box, route).toContainText(FAULT);
      await noPopup(page);
      await expect(page.locator('body'), `${route}: no count of what did not load`).not.toContainText(/\b0 (pending|confirmed|user|role|quote)/);
      await expect(page.locator('body'), `${route}: no code nobody can use`).not.toContainText('Reference');
    }
    await page.goto('/#/daily-report');
    await expect(page.getByText('This list could not be loaded, so it is not known what is in it.')).toContainText(FAULT);
    await expect(page.getByText(/bookings? from today on/)).toHaveCount(0);
  });

  test('blames a deleted booking or a missing right only when that is so', async ({ page }) => {
    const day = `${iso(430)}T00:00:00`;
    const { eventsId } = await bookFree(a, { eventDate: day, eventEndDate: day, personName: 'E2E Exec', guestName: `Load errors ${Date.now() % 1e6}`, phonenumber: `97${String(Date.now()).slice(-8)}`, venueIds: '1', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 80 });
    for (const [route, url] of [[`/function-sheets/event/${eventsId}`, /FunctionSheets\/event/], [`/operations/event/${eventsId}`, /Operations\/event/], [`/payments/event/${eventsId}`, /Payments\/event/]] as const) {
      const box = page.locator('app-empty-state', { hasText: 'could not be opened' });
      await failing(page, url, 500);
      await page.goto('/#' + route);
      await expect(box, route).toContainText(FAULT);
      await expect(box).not.toContainText(GONE);
      await noPopup(page);

      await failing(page, url, 404);
      await page.reload();
      await expect(box, route).toContainText(GONE);
      await noPopup(page);
    }
  });

  test('gives the words of the API, and is right again after Try again', async ({ page }) => {
    await failing(page, /\/FunctionSheets\?/, 400, 'Choose a window of up to a year.');
    await page.goto('/#/function-sheets');
    const box = page.locator('app-empty-state', { hasText: 'could not be loaded' });
    await expect(box).toContainText('Choose a window of up to a year.');
    await expect(box).not.toContainText('connection');
    await noPopup(page);
    await page.unroute(/\/api\//);
    await box.getByRole('button', { name: 'Try again' }).click();
    await expect(box).toHaveCount(0);
  });

  test('still gets the pop-up for something no page says', async ({ page }) => {
    await failing(page, /\/RateItems/, 500);
    await page.goto('/#/quotes');
    await expect(popup(page)).toContainText(FAULT);
  });
});
