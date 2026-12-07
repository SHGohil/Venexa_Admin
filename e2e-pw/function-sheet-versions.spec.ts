import { test, expect } from '@playwright/test';
import { api, bookFree, iso, signInQuick, watch } from './helpers';

// R-57: what the Phase 09 report left unclicked in a browser: the Day picker of a multi-day booking's run of show, issuing a
// function sheet (and issuing it again with what changed), and printing an earlier version.

const a = api();
let counter = 0;
const unique = (): number => (Date.now() % 100000) * 10 + (counter++ % 10);

async function twoDayConfirmed(guest: string): Promise<{ id: number; first: string; second: string }> {
  const start = 270 + (unique() % 40);
  const e = await bookFree(a, {
    eventDate: `${iso(start)}T00:00:00`, eventEndDate: `${iso(start + 1)}T00:00:00`, personName: 'E2E Exec', guestName: guest,
    phonenumber: `90${String(unique()).padStart(8, '0')}`, venueIds: '6', eventTypeId: 1, eventTimeIds: '3', eventStatusId: 2, eventFoodtypeId: 1, comment: 'e2e', guestCount: 90,
  }, { keepDay: true });
  const first: string = e.day;
  const d = new Date(`${first}T12:00:00`);
  d.setDate(d.getDate() + 1);
  const second = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { id: e.eventsId, first, second };
}

test('a two-day booking puts a run of show line on the day chosen', async ({ page }) => {
  const { id, second } = await twoDayConfirmed(`E2E Two Days ${unique()}`);
  await signInQuick(page);
  const problems = watch(page);
  await page.goto(`/#/operations/event/${id}`);
  await page.getByRole('button', { name: '+ Add a line' }).click();
  const day = page.getByLabel('Day for line 1');
  await expect(day.locator('option')).toHaveCount(2);
  await day.selectOption(second);
  await page.getByLabel('Start time for line 1').fill('10:00');
  await page.getByLabel('What happens in line 1').fill('Day two breakfast');
  await page.getByRole('button', { name: 'Save run of show' }).click();
  await expect(page.locator('.oe-unsaved')).toHaveCount(0, { timeout: 10_000 });
  const pack = await a.get(`/Operations/event/${id}`);
  expect(pack.runOfShow.map((r: any) => String(r.day).slice(0, 10))).toEqual([second]);
  expect(problems.failed).toEqual([]);
});

test('a function sheet is issued, issued again with what changed, and the earlier version prints as earlier', async ({ page }) => {
  const { id } = await twoDayConfirmed(`E2E Sheet Versions ${unique()}`);
  await signInQuick(page);
  const problems = watch(page);
  await page.goto(`/#/function-sheets/event/${id}`);

  // an empty sheet is refused by the API, so give it a set-up first (the editor saves what is on screen before issuing)
  await page.locator('#feSetup').fill('Banquet rounds');
  await page.getByRole('button', { name: 'Issue to the team' }).first().click();
  await expect(page.locator('.swal2-popup')).toContainText('Issue this sheet to the team?');
  await page.locator('.swal2-confirm').click();
  await expect(page.locator('.toast-item', { hasText: 'Version 1 is out' })).toBeVisible();

  await page.getByRole('button', { name: 'Issue version 2' }).first().click();
  await page.locator('.swal2-confirm').click();
  await expect(page.locator('.swal2-validation-message'), 'a reissue says what changed').toContainText('Please say what changed');
  await page.locator('.swal2-input').fill('40 more guests');
  await page.locator('.swal2-confirm').click();
  await expect(page.locator('.toast-item', { hasText: 'Version 2 is out' })).toBeVisible();

  await page.goto(`/#/function-sheets/event/${id}/print?version=1`);
  await expect(page.locator('.ui-docbar-num')).toHaveText('Version 1');
  await expect(page.locator('.fs-warn')).toContainText('Version 2 is the latest one issued');
  await page.goto(`/#/function-sheets/event/${id}/print`);
  await expect(page.locator('.ui-docbar-num')).toHaveText('Version 2');
  expect(problems.failed).toEqual([]);
});
