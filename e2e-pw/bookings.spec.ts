import { test, expect } from '@playwright/test';
import { PASSWORD, api, iso, signIn, signInQuick, watch, bookFree } from './helpers';

// Phase 07 (bookings and calendar): the booking page, the calendar's week and agenda views, starting an enquiry from a chosen day,
// and what someone limited to their own bookings sees. Everything is read from the same endpoints as before; nothing here creates
// a rule of its own.

const a = api();
let counter = 0;
const unique = (): number => (Date.now() % 100000) * 10 + (counter++ % 10);

/** An Open enquiry on day `day` (days from today) at the first venue and slot; returns its id. */
async function enquiry(guest: string, day: number): Promise<number> {
  const e = await bookFree(a, {
    eventDate: `${iso(day)}T00:00:00`, eventEndDate: `${iso(day)}T00:00:00`, personName: 'E2E Exec', guestName: guest,
    phonenumber: `92${String(unique()).padStart(8, '0')}`, venueIds: '1', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 75,
  }, { keepDay: true });
  return e.eventsId;
}

test.describe('the booking page', () => {
  test('shows a booking with its history and opens the shared booking dialog', async ({ page }) => {
    const guest = `E2E Page ${unique()}`;
    const id = await enquiry(guest, 240);
    await signInQuick(page);
    const problems = watch(page);
    await page.goto(`/#/bookings/${id}`);

    await expect(page.locator('h1')).toHaveText(guest, { timeout: 20_000 });
    await expect(page.locator('[aria-label="Booking details"]')).toContainText('75');
    await expect(page.locator('[aria-label="History"]')).toContainText('Created');
    await page.getByRole('button', { name: 'Edit booking', exact: true }).click();
    await expect(page.locator('#ee-guestName')).toHaveValue(guest);
    expect(problems.failed).toEqual([]);
    expect(problems.errors).toEqual([]);
  });

  test('a refused save says why where it can be seen, also after scrolling back up', async ({ page }) => {
    const guest = `E2E Refused ${unique()}`;
    const booking = {
      eventDate: `${iso(242)}T00:00:00`, eventEndDate: `${iso(242)}T00:00:00`, personName: 'E2E Exec', guestName: guest,
      phonenumber: `92${String(unique()).padStart(8, '0')}`, venueIds: '1', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 75,
    };
    const made = await bookFree(a, booking, { keepDay: true });
    await signInQuick(page);
    await page.goto(`/#/bookings/${made.eventsId}`);
    await page.getByRole('button', { name: 'Edit booking', exact: true }).click();
    await expect(page.locator('#ee-guestName')).toHaveValue(guest);

    // someone else saves the booking while the dialog is open
    await a.post(`/Events/${made.eventsId}`, { ...booking, eventsId: made.eventsId, venueIds: made.venueIds, eventTimeIds: made.eventTimeIds, comment: 'changed meanwhile' });
    const reason = page.locator('.ee-error');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(reason).toContainText('changed by someone else');
    await expect(reason).toBeInViewport({ ratio: 1 });

    await page.locator('#ee-guestName').scrollIntoViewIfNeeded();
    await expect(reason).not.toBeInViewport();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(reason).toBeInViewport({ ratio: 1 });
  });

  test('the Daily Report finds a booking by name and its Details link opens the page', async ({ page }) => {
    const guest = `E2E Find ${unique()}`;
    const id = await enquiry(guest, 241);
    await signInQuick(page);
    await page.goto('/#/daily-report');
    await page.locator('#drSearch').fill(guest);
    await expect(page.locator('tr.bk-row')).toHaveCount(1, { timeout: 20_000 });
    await page.locator('tr.bk-row').getByRole('link', { name: /Open the booking page/ }).click();
    await expect(page).toHaveURL(new RegExp(`/bookings/${id}$`));
    await expect(page.locator('h1')).toHaveText(guest);
  });

  test('someone limited to their own bookings is told, without a pop-up, that another seller\'s booking cannot be shown', async ({ page }) => {
    const id = await enquiry(`E2E Not Mine ${unique()}`, 242);
    const role = await a.post('/Roles', { roleName: `E2E own only ${unique()}`, permissions: [
      { key: 'events.view', scope: 'own' }, { key: 'calendar.view', scope: 'all' }, { key: 'lookups.view', scope: 'all' }] });
    const name = `e2e_own_${unique()}`;
    await a.post('/Users', { userName: name, password: PASSWORD, email: `${name}@tests.invalid`, roleId: role.rolesId });
    await signIn(page, name);
    await page.goto(`/#/bookings/${id}`);
    await expect(page.getByText('This booking cannot be shown')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.swal2-popup')).toHaveCount(0);
  });
});

test.describe('the calendar views', () => {
  test('week and agenda show a booking by name and open it', async ({ page }) => {
    const guest = `E2E Week ${unique()}`;
    await enquiry(guest, 0);   // today, so the week and month the calendar opens on contain it
    await signInQuick(page);
    const problems = watch(page);
    await page.goto('/#/calendar');
    await expect(page.locator('td.cal-cell').first()).toBeVisible({ timeout: 20_000 });

    await page.getByRole('button', { name: 'Week', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Next week' })).toBeVisible();
    await page.locator('.cal-wev', { hasText: guest }).click();
    await expect(page.locator('#ee-guestName')).toHaveValue(guest);
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Agenda', exact: true }).click();
    await page.locator('.cal-aitem', { hasText: guest }).click();
    await expect(page.locator('#ee-guestName')).toHaveValue(guest);
    expect(problems.failed).toEqual([]);
    expect(problems.errors).toEqual([]);
  });

  test('a chosen day starts a new enquiry with that date filled in, and the free slots are still asked of the server', async ({ page }) => {
    await signInQuick(page);
    await page.goto('/#/calendar');
    await expect(page.locator('td.cal-cell').first()).toBeVisible({ timeout: 20_000 });
    const now = new Date();
    const last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const day = Math.min(now.getDate() + 1, last);   // tomorrow, or today on the month's last day (both in the month shown)
    await page.locator('td.cal-cell').nth(day - 1).click();
    const start = page.getByRole('link', { name: /^New enquiry on / });
    await expect(start).toBeVisible();
    const slotCheck = page.waitForRequest(r => r.url().includes('/EventTimes/available'), { timeout: 20_000 }).catch(() => null);
    await start.click();
    const want = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    await expect(page.locator('#eventDate')).toHaveValue(want);
    await page.locator('#venueIds').click();
    await page.locator('.ng-option').first().click();
    await page.keyboard.press('Escape');
    expect(await slotCheck, 'the free slots are asked of the server').not.toBeNull();
    // the slot list's own answer (not the availability panel's): said under "Time of event" once a date and a hall are both chosen
    await expect(page.getByText(/Slots already booked on that date|Nothing is free on that date/)).toBeVisible({ timeout: 10_000 });
  });
});
