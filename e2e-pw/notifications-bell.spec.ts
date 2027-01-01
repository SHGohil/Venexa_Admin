import { test, expect } from '@playwright/test';
import { execSync } from 'child_process';
import { api, bookFree, iso, signInQuick, watch } from './helpers';

// G-13: the bell counts what a person has not read, and the count goes down as they read; each notice opens its booking; the list is
// newest first; and it is fetched again instead of once (opening the bell shows what arrived meanwhile). Read is per person.

const a = api();
let n = Date.now() % 100000;

/** A notice, as the system writes them (there is no longer a way to write one by hand through the API). */
const notice = (action: string, eventId: number | null) =>
  execSync(`sqlcmd -S "localhost\\SQLEXPRESS" -E -C -I -d VenexaE2E -b -Q "INSERT INTO EventNotifications (Action, EventId, CreatedDate) VALUES (N'${action}', ${eventId ?? 'NULL'}, GETUTCDATE())"`);

async function aBooking(): Promise<number> {
  const stamp = n++;
  const e = await bookFree(a, {
    eventDate: `${iso(380)}T00:00:00`, personName: 'E2E Exec', guestName: `E2E Bell ${stamp}`, phonenumber: `97${String(stamp).padStart(8, '0')}`,
    venueIds: '5', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 60,
  }, { keepDay: true });
  return e.eventsId;
}

/** Everything is read to begin with, so the test counts only its own notices. */
const allRead = () => a.post('/EventNotifications/read-all');
const list = async () => (await a.get('/EventNotifications')) as any[];
const stateOf = async (action: string) => (await list()).find(x => x.action === action);

test('the bell counts unread notices, shows the newest first, opens the booking and counts down as they are read', async ({ page }) => {
  const eventId = await aBooking();
  const tag = `E2E bell ${n++}`;
  await allRead();
  notice(`${tag} first`, eventId);
  notice(`${tag} second`, eventId);
  notice(`${tag} system notice`, null);             // belongs to no booking
  notice(`${tag} third`, eventId);

  await signInQuick(page);
  const problems = watch(page);
  await page.goto('/#/dashboard');
  const bell = page.locator('button.ui-bell');
  await expect(bell.locator('.ui-count')).toHaveText('4');
  await expect(bell).toHaveAttribute('aria-label', 'Notifications, 4 unread');

  await bell.click();
  const items = page.locator('.ui-notify-panel .nt-item');
  await expect(items.first(), 'newest first').toContainText(`${tag} third`);
  await expect(items.first()).toContainText('New');
  await expect(items.first(), 'a notice of a booking is a link to it').toHaveAttribute('href', new RegExp(`/bookings/${eventId}$`));
  const system = page.locator('.ui-notify-panel .nt-item', { hasText: `${tag} system notice` });
  await expect(system, 'a notice that belongs to no booking is not a link').not.toHaveAttribute('href', /.*/);

  // "Mark all read" fits its button and the button fits the panel, on a phone too (UI-30)
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 720 });
    const button = page.locator('.ui-notify-panel .nt-mark-all');
    expect(await button.evaluate(b => b.scrollWidth <= b.clientWidth), `the text at ${width}`).toBe(true);
    const inside = (await button.boundingBox())!, panel = (await page.locator('.ui-notify-panel').boundingBox())!;
    expect(inside.x + inside.width, `the button at ${width}`).toBeLessThan(panel.x + panel.width);
  }

  // opening one: the booking opens, and it no longer counts
  await items.first().click();
  await expect(page).toHaveURL(new RegExp(`#/bookings/${eventId}$`));
  await expect(bell.locator('.ui-count')).toHaveText('3');
  expect((await stateOf(`${tag} third`)).isRead).toBe(true);
  expect((await stateOf(`${tag} first`)).isRead, 'only the one that was opened').toBe(false);

  // mark all read: the badge goes, the list stays (read, no "New")
  await bell.click();
  await page.getByRole('button', { name: 'Mark all read' }).click();
  await expect(bell.locator('.ui-count')).toHaveCount(0);
  await expect(bell).toHaveAttribute('aria-label', 'Notifications');
  await expect(page.locator('.ui-notify-panel .nt-new-tag')).toHaveCount(0);
  expect((await stateOf(`${tag} first`)).isRead).toBe(true);

  // something arrives while the page stays open: opening the bell (after a few seconds) asks again
  notice(`${tag} arrived later`, eventId);
  await page.waitForTimeout(5_500);
  await bell.click();
  await expect(bell.locator('.ui-count')).toHaveText('1');
  await expect(page.locator('.ui-notify-panel .nt-item').first()).toContainText(`${tag} arrived later`);

  expect(problems.failed, 'failed API calls').toEqual([]);
});

test('the Notifications page says what changed, marks a notice read when it is opened, and can mark everything read', async ({ page }) => {
  const eventId = await aBooking();
  const tag = `E2E page ${n++}`;
  await allRead();
  notice(`${tag} one`, eventId);
  notice(`${tag} two`, eventId);

  await signInQuick(page);
  const problems = watch(page);
  await page.goto('/#/notification');
  const fresh = page.locator('.un-item.un-new');
  await expect(fresh).toHaveCount(2);
  await expect(fresh.first(), 'what changed is written above the card, newest first').toContainText(`${tag} two`);
  await expect(page.locator('app-page-header')).toContainText('2 unread');

  await fresh.first().locator('app-event-card-compact').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open booking' })).toHaveAttribute('href', new RegExp(`/bookings/${eventId}$`));   // NOT-02
  await page.keyboard.press('Escape');
  await expect(fresh).toHaveCount(1);
  await expect(page.locator('app-page-header')).toContainText('1 unread');
  expect((await stateOf(`${tag} two`)).isRead).toBe(true);

  await page.getByRole('button', { name: 'Mark all as read' }).click();
  await expect(fresh).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Mark all as read' })).toHaveCount(0);
  expect((await stateOf(`${tag} one`)).isRead).toBe(true);

  expect(problems.failed, 'failed API calls').toEqual([]);
});
