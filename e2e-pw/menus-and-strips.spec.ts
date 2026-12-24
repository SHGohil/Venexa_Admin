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
  expect(await slides(page), 'New Enquiry').toBeLessThanOrEqual(0);
});
