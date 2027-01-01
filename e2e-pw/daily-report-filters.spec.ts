import { test, expect } from '@playwright/test';
import { api, iso, signInQuick, watch } from './helpers';

// What the filters of the Daily report do when the tab changes or dates are searched (REP-02, REP-03, REP-04, REP-06).

const a = api();
const stamp = String(Date.now()).slice(-6);
const executive = `E2E Anita ${stamp}`;
const guest = (n: number) => `E2E Filter ${stamp}-${n}`;
const phone = (n: number) => `92${stamp}0${n}`;
const shown = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace('Sept', 'Sep');

test.beforeAll(async () => {
  // open enquiries: two in the past (History) and one ahead (Enquiries)
  for (const [n, day] of [[1, -20], [2, -10], [3, 40]]) {
    await a.post('/Events', {
      eventDate: `${iso(day)}T00:00:00`, eventEndDate: `${iso(day)}T00:00:00`, personName: executive, guestName: guest(n), phonenumber: phone(n),
      venueIds: '2', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 60,
    });
  }
});

test('the chosen executive, hall and dates stay in their boxes on another tab, and are what the list shows', async ({ page }) => {
  await signInQuick(page);
  const problems = watch(page);
  await page.goto('/#/daily-report');
  const rows = page.locator('tr.bk-row');
  const person = page.locator('#salesExecutiveFilter'), hall = page.locator('#drHall'), count = page.locator('.dr-count');
  const chosen = (box: typeof person) => box.evaluate((s: HTMLSelectElement) => s.selectedOptions[0]?.textContent?.trim() ?? '');

  await person.selectOption(executive);
  await expect(rows).toHaveCount(1);
  const hallName = (await rows.first().locator('[data-label="Halls"]').innerText()).trim();
  await hall.selectOption({ label: hallName });

  // no booking on hold is theirs: the list is empty, and the boxes say why
  await page.getByRole('tab', { name: 'On hold' }).click();
  await expect(page.locator('.dr-list')).toContainText(/No bookings match|Nothing coming up here/);
  expect(await chosen(person)).toBe(executive);
  expect(await chosen(hall)).toBe(hallName);

  // a date search goes along to the other tab, and says so in the same words as the boxes
  await page.getByRole('tab', { name: 'Enquiries' }).click();
  await page.locator('#startDate').fill(iso(39));
  await page.locator('#endDate').fill(iso(41));
  await page.getByRole('button', { name: 'Search dates' }).click();
  await expect(rows).toHaveCount(1);
  await page.getByRole('tab', { name: 'Confirmed' }).click();
  await expect(count).toContainText(`from ${shown(iso(39))} to ${shown(iso(41))}`);
  await expect(page.locator('#startDate')).toHaveValue(iso(39));
  await expect(page).toHaveURL(new RegExp(`tab=confirmed.*from=${iso(39)}`));

  // other dates in the boxes are not the ones of the list until they are searched
  await page.locator('#startDate').fill(iso(1));
  await expect(count).toContainText(`from ${shown(iso(39))}`);

  await page.getByRole('button', { name: 'Clear all' }).click();
  await expect(count).toContainText('from today on');
  await expect(page.locator('#startDate')).toHaveValue('');
  expect(await chosen(person)).toBe('All sales executives');

  expect(problems.failed, 'failed API calls').toEqual([]);
  expect(problems.errors, 'script or console errors').toEqual([]);
});

test('History stays most recent first after a date search, and a number with +91 is found', async ({ page }) => {
  await signInQuick(page);
  const problems = watch(page);
  await page.goto('/#/daily-report');
  const rows = page.locator('tr.bk-row');

  await page.locator('#drSearch').fill(`+91 ${phone(3)}`);
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText(guest(3));
  await page.locator('#drSearch').fill(`E2E Filter ${stamp}`);

  await page.getByRole('tab', { name: 'History' }).click();
  await expect(rows.locator('.bk-guest b')).toHaveText([guest(2), guest(1)]);
  await page.locator('#startDate').fill(iso(-30));
  await page.locator('#endDate').fill(iso(-1));
  await page.getByRole('button', { name: 'Search dates' }).click();
  await expect(page.locator('.dr-count')).toContainText(`from ${shown(iso(-30))}`);
  await expect(page.locator('#drSort option:checked')).toHaveText('Most recent first');
  await expect(rows.locator('.bk-guest b')).toHaveText([guest(2), guest(1)]);

  expect(problems.failed, 'failed API calls').toEqual([]);
  expect(problems.errors, 'script or console errors').toEqual([]);
});
