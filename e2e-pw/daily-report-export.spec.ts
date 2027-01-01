import { test, expect } from '@playwright/test';
import { readXlsx, rows as sheetRows } from './xlsx-read';
import { readFileSync } from 'fs';
import { api, bookFree, iso, signInQuick, watch } from './helpers';

// The Daily Report's Excel file: the figures on the screen, and no empty Bump in / Bump out columns (the API keeps no such times, G-41).

const a = api();

test('the Daily Report exports its rows without empty Bump in / Bump out columns', async ({ page }) => {
  const stamp = Date.now() % 100000;
  const guest = `E2E Export ${stamp}`;
  await bookFree(a, {
    eventDate: `${iso(280)}T00:00:00`, personName: 'E2E Exec', guestName: guest, phonenumber: `95${String(stamp).padStart(8, '0')}`,
    venueIds: '1', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 2, eventFoodtypeId: 1, comment: 'e2e', guestCount: 55,
  }, { keepDay: true });

  await signInQuick(page);
  const problems = watch(page);
  await page.goto('/#/daily-report');
  await page.getByRole('tab', { name: 'Confirmed' }).click();
  await page.locator('#drSearch').fill(guest);
  await expect(page.locator('tr.bk-row', { hasText: guest })).toHaveCount(1);

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export to Excel' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('Event_Report.xlsx');

  const book = readXlsx(readFileSync(await file.path()));
  const rows: any[] = sheetRows(book, 'Events');
  expect(rows.length, 'only what the search leaves on screen').toBe(1);
  expect(rows[0].Guest).toBe(guest);
  expect(rows[0].Status).toBeTruthy();
  const columns = Object.keys(rows[0]);
  expect(columns).toEqual(expect.arrayContaining(['Date', 'Name', 'Guest', 'Venue', 'EventTime', 'Phone', 'EventType', 'Status', 'FoodType']));
  expect(columns, 'no empty bump columns').not.toContain('BumpIn');
  expect(columns).not.toContain('BumpOut');
  expect(problems.failed, 'failed API calls').toEqual([]);
});

// REP-05: a booking of several days had only its first day in the file, and the guests and owner shown on the screen were missing.
test('the Excel file says the last day, the guests and the owner, as the screen does', async ({ page }) => {
  const stamp = String(Date.now()).slice(-6);
  const guest = (n: number) => `E2E Days ${stamp}-${n}`;
  for (const [n, first, last, guests] of [[1, 282, 284, 250], [2, 285, 285, null]] as const) {   // three days, and one day without a count
    await a.post('/Events', {
      eventDate: `${iso(first)}T00:00:00`, eventEndDate: `${iso(last)}T00:00:00`, personName: 'E2E Exec', guestName: guest(n), phonenumber: `94${stamp}0${n}`,
      venueIds: '2', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: guests,
    });
  }

  await signInQuick(page);
  const problems = watch(page);
  await page.goto('/#/daily-report');
  await page.locator('#drSearch').fill(`E2E Days ${stamp}`);
  const onScreen = page.locator('tr.bk-row');
  await expect(onScreen).toHaveCount(2);
  const owner = (await onScreen.first().locator('.bk-owner span').first().innerText()).trim();

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export to Excel' }).click();
  const rows: any[] = sheetRows(readXlsx(readFileSync(await (await download).path())), 'Events');

  expect(rows.map(r => r.Guest)).toEqual([guest(1), guest(2)]);
  expect(rows.map(r => r['Last day'] - r.Date), 'days after the first').toEqual([2, 0]);
  expect(rows.map(r => r.Guests)).toEqual([250, undefined]);
  expect(owner).not.toBe('—');
  expect(rows.map(r => r.Owner)).toEqual([owner, owner]);
  expect(problems.failed, 'failed API calls').toEqual([]);
});
