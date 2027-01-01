import { test, expect } from '@playwright/test';
import { api, bookFree, iso, signInQuick, watch } from './helpers';

// The booking lists of the Dashboard (DASH-03, DASH-04, DASH-06), what needs attention (DASH-02, DASH-05), and the events of today (DASH-01).

const a = api();

test('a running booking of several days stays in Upcoming events with its slots, and an undated enquiry says "No date"', async ({ page }) => {
  const stamp = Date.now() % 100000;
  const running = `E2E Running ${stamp}`, undated = `E2E Undated ${stamp}`;
  // the last slots of the day: perf.spec.ts books the first ones for today
  await bookFree(a, {
    eventDate: `${iso(-1)}T00:00:00`, eventEndDate: `${iso(1)}T00:00:00`, personName: 'E2E Exec', guestName: running,
    phonenumber: `96${String(stamp * 10).padStart(8, '0')}`, venueIds: '4', eventTypeId: 1, eventTimeIds: '3,4', eventStatusId: 2, eventFoodtypeId: 1, comment: 'e2e', guestCount: 70,
  }, { keepDay: true });
  await a.post('/Events', {
    eventDate: null, personName: 'E2E Exec', guestName: undated, phonenumber: `96${String(stamp * 10 + 1).padStart(8, '0')}`,
    venueIds: '1', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 70,
  });

  await signInQuick(page);
  const problems = watch(page);
  await page.goto('/#/dashboard');

  const row = page.locator('app-dash-upcoming li', { hasText: running });
  await expect(row, 'still listed on its second day').toBeVisible();
  await expect(row.locator('.ui-timeline-when')).toContainText('Today, day 2 of 3');
  await expect(row.locator('.ui-timeline-when'), 'both slots are counted').toContainText('+1');

  const enquiry = page.locator('app-dash-enquiries tbody tr', { hasText: undated });
  await expect(enquiry.locator('[data-label="Event date"]')).toHaveText('No date');

  expect(problems.failed, 'failed API calls').toEqual([]);
  expect(problems.errors, 'script or console errors').toEqual([]);
});

test('a new tentative hold is among those lapsing within three days, and both overdue links open the Overdue tab', async ({ page }) => {
  const stamp = Date.now() % 100000;
  const enquiry = {
    eventDate: `${iso(40)}T00:00:00`, personName: 'E2E Exec', guestName: `E2E Hold ${stamp}`, phonenumber: `95${String(stamp * 10).padStart(8, '0')}`,
    venueIds: '1', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 70,
  };
  const made = await bookFree(a, enquiry);
  // a new booking is saved as Open; its hold starts when it is changed to Tentative
  await a.post(`/Events/${made.eventsId}`, { ...enquiry, eventsId: made.eventsId, eventDate: `${made.day}T00:00:00`, eventEndDate: `${made.day}T00:00:00`,
    venueIds: made.venueIds, eventTimeIds: made.eventTimeIds, eventStatusId: 1 });

  await signInQuick(page);
  const problems = watch(page);
  // the API makes no follow-up that is already late, so its count says there are three
  await page.route('**/api/FollowUps/summary', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...await response.json(), overdue: 3 } });
  });
  const attention = page.locator('app-dash-attention');
  const overdueTab = page.getByRole('tab', { name: /Overdue/ });

  await page.goto('/#/dashboard');
  await expect(attention).toContainText(/\d+ tentative holds? lapsing/);
  await attention.getByRole('link', { name: /3 overdue follow-ups/ }).click();
  await expect(page).toHaveURL(/follow-ups\?tab=overdue/);
  await expect(overdueTab).toHaveAttribute('aria-selected', 'true');

  await page.goto('/#/dashboard');
  await page.locator('.db-today a', { hasText: 'Overdue' }).click();
  await expect(page).toHaveURL(/follow-ups\?tab=overdue/);
  await expect(overdueTab).toHaveAttribute('aria-selected', 'true');

  expect(problems.failed, 'failed API calls').toEqual([]);
  expect(problems.errors, 'script or console errors').toEqual([]);
});

test('only the confirmed bookings of the day are counted as events today', async ({ page }) => {
  const stamp = Date.now() % 100000;
  const booking = (n: number, eventStatusId: number) => ({
    eventDate: `${iso(0)}T00:00:00`, personName: 'E2E Exec', guestName: `E2E Today ${stamp}-${n}`, phonenumber: `94${String(stamp * 10 + n).padStart(8, '0')}`,
    venueIds: '2', eventTypeId: 1, eventTimeIds: '3', eventStatusId, eventFoodtypeId: 1, comment: 'e2e', guestCount: 70,
  });
  await bookFree(a, booking(1, 2), { keepDay: true });
  await a.post('/Events', booking(2, 0));   // an enquiry for today is not an event
  const day: any[] = await a.get(`/Reports?date=${iso(0)}`);
  const confirmed = day.filter(r => r.eventStatusId === 2).length;
  expect(day.length, 'the day also holds a booking that is not confirmed').toBeGreaterThan(confirmed);

  await signInQuick(page);
  const problems = watch(page);
  await page.goto('/#/dashboard');
  await expect(page.locator('.db-today .ui-ledger-item', { hasText: 'Events today' }).locator('dd')).toHaveText(String(confirmed));
  await expect(page.locator('.db-overview')).toContainText(`${confirmed} event${confirmed === 1 ? '' : 's'} on the floor today`);

  expect(problems.failed, 'failed API calls').toEqual([]);
  expect(problems.errors, 'script or console errors').toEqual([]);
});
