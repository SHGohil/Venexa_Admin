import { test, expect, Locator, Page } from '@playwright/test';
import { api, bookFree, iso, signInQuick } from './helpers';

// UI-10, 23, 24, 25, 33, 35: on every screen the chosen tab, month and menu item is in sight, and forms, invoices and names fit a phone.

const PHONE = { width: 390, height: 844 };
const HALL = 'The Grand Maharaja Convention Centre and Banquet Hall, Second Floor';

async function open(page: Page, path: string): Promise<void> {
  await page.goto(`/#${path}`);
  await expect(page.locator('h1, h2').first()).toBeVisible({ timeout: 15_000 });
}

/** All of the element is inside its box and the screen. */
const whole = (el: Locator, box: string) => expect.poll(() => el.evaluate((e, css) => {
  const [r, b] = [e.getBoundingClientRect(), e.closest(css)!.getBoundingClientRect()];
  return r.width > 0 && r.left >= b.left - 1 && r.right <= Math.min(b.right, innerWidth) + 1 && r.top >= b.top - 1 && r.bottom <= Math.min(b.bottom, innerHeight) + 1;
}, box), { message: 'it can be seen whole' }).toBe(true);

const slides = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test('the open settings tab and the chosen month are in sight on a phone and a tablet', async ({ page }) => {
  await signInQuick(page);
  for (const size of [PHONE, { width: 768, height: 1024 }]) {
    await page.setViewportSize(size);
    await open(page, '/settings/assistant');
    await whole(page.locator('.ui-setnav [aria-current="page"]'), '.ui-setnav');
  }
  await page.setViewportSize(PHONE);
  await open(page, '/settings/checklist');
  await whole(page.locator('.ui-setnav [aria-current="page"]'), '.ui-setnav');
  await whole(page.locator('.ui-setnav-all'), '.ui-setnav');   // the way back stays

  await open(page, '/calendar');
  await page.getByRole('button', { name: 'Filters' }).click();
  const months = page.getByRole('group', { name: 'Month' });
  for (const month of ['Dec', 'Jan', 'Sep']) {
    await months.getByRole('button', { name: month }).evaluate((b: HTMLElement) => b.click());
    await expect(months.locator('[aria-pressed="true"]')).toHaveText(month);
    await whole(months.locator('[aria-pressed="true"]'), '.cal-month-strip');
  }
  expect(await slides(page), 'the filters are no wider than the phone').toBeLessThanOrEqual(0);
});

test('the menu shows the open page after a refresh, and marks only that one', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await signInQuick(page);
  const current = page.locator('.ui-sidebar [aria-current="page"]');
  for (const [path, title] of [['/settings/audit', 'Access log'], ['/settings/specials', 'Special dates'], ['/payments/received', 'Money received'], ['/payments', 'Payments']]) {
    await open(page, path);
    await page.reload();
    await expect(current).toHaveText([title]);
    await whole(current, '.ui-sidebar');
  }
});

test('the page path in the header does not run into itself on a tablet', async ({ page }) => {
  await signInQuick(page);
  for (const width of [641, 768, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ['/settings/cancellation', '/settings/assistant']) {
      await open(page, path);
      const names = await page.locator('.ui-breadcrumb li:visible').evaluateAll(all => all.map(li => {
        const name = li.querySelector('a') ?? li;
        const text = document.createRange();
        text.selectNodeContents(name);
        return { text: name.textContent!.trim(), needs: Math.round(text.getBoundingClientRect().right), ends: Math.round(li.getBoundingClientRect().right) };
      }));
      expect(names.filter(n => n.needs > n.ends + 1), `${path} at ${width}`).toEqual([]);
    }
  }
});

test('a long hall name fits the form on a phone', async ({ page }) => {
  const a = api();
  const stamp = Date.now() % 100_000_000;
  const e = await bookFree(a, {
    eventDate: `${iso(620 + stamp % 60)}T00:00:00`, personName: 'admin', guestName: `Hall ${stamp}`, phonenumber: `92${String(stamp).padStart(8, '0')}`,
    venueIds: '1', eventTypeId: 1, eventTimeIds: '2', eventFoodtypeId: 1, eventStatusId: 1, comment: 'e2e',
  });
  // every hall gets the long name on this page only, so the other tests keep theirs
  await page.route(/\/api\/Venues(\?.*)?$/i, async route => {
    const answer = await route.fetch();
    const body = await answer.json();
    (body.items ?? body).forEach((v: any) => (v.venueName = `${HALL} ${v.venueId}`));
    await route.fulfill({ response: answer, json: body });
  });
  await page.setViewportSize(PHONE);
  await signInQuick(page);
  await open(page, `/bookings/${e.eventsId}`);
  await page.getByRole('button', { name: /^Edit/ }).first().click();
  const hall = page.locator('.ng-value', { hasText: HALL });
  await expect(hall).toBeVisible();
  expect(await hall.evaluate(v => v.getBoundingClientRect().right), 'the edit form').toBeLessThanOrEqual(PHONE.width);

  await open(page, '/daily-query');
  await page.locator('ng-select').first().click();
  await page.locator('.ng-option', { hasText: HALL }).first().click();
  await expect(page.locator('.ng-value', { hasText: HALL })).toBeVisible();
  expect(await slides(page), 'New enquiry').toBeLessThanOrEqual(0);
});

test('an invoice and a quote show the amount of every line on a phone', async ({ page }) => {
  const a = api();
  const stamp = Date.now() % 100_000_000;
  const { eventsId } = await bookFree(a, {
    eventDate: `${iso(690 + stamp % 60)}T00:00:00`, personName: 'admin', guestName: `Lines ${stamp}`, phonenumber: `91${String(stamp).padStart(8, '0')}`,
    venueIds: '2', eventTypeId: 1, eventTimeIds: '2', eventFoodtypeId: 1, eventStatusId: 2, comment: 'e2e',
  });
  await a.post('/Settings/business', { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });
  const quote = await a.post('/Quotes', { eventsId, customerName: 'Lines', lines: [
    { description: 'Hall rent for the Grand Ballroom', quantity: 1, unitPrice: 1350000, gstRate: 18, discountPercent: 0, unit: 'day', sacCode: '997212' },
    { description: 'Dinner, vegetarian', quantity: 450, unitPrice: 1250.5, gstRate: 5, discountPercent: 7.5, unit: 'plate' }] });
  await a.post(`/Quotes/${quote.quoteId}/send`);
  await a.post(`/Quotes/${quote.quoteId}/accept`);
  const invoice = await a.post('/Invoices', { quoteId: quote.quoteId });
  await page.setViewportSize(PHONE);
  await signInQuick(page);
  for (const path of [`/invoices/${invoice.invoiceId}`, `/quotes/${quote.quoteId}/print`]) {
    await open(page, path);
    const rows = page.locator('.qp-table tbody tr');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(1).locator('td').last()).toHaveText('5,46,546.67');
    const outside = await page.locator('.qp-table tbody td').evaluateAll(cells => cells.filter(c => c.getBoundingClientRect().right > c.closest('.qp-sheet')!.getBoundingClientRect().right).map(c => c.textContent));
    expect(outside, path).toEqual([]);
    // on paper it is still the full table
    await page.emulateMedia({ media: 'print' });
    expect(await rows.first().evaluate(r => getComputedStyle(r).display)).toBe('table-row');
    await page.emulateMedia({ media: null });
  }
});

test('each figure of the Daily Report has the colour of its part of the bar', async ({ page }) => {
  await signInQuick(page);
  await open(page, '/daily-report');
  await expect(page.locator('.ui-stats .ui-key')).toHaveCount(4);
  const colours = await page.locator('.ui-stats .ui-key').evaluateAll(keys => keys.map(k => getComputedStyle(k).backgroundColor));
  expect(new Set(colours).size).toBe(4);
});
