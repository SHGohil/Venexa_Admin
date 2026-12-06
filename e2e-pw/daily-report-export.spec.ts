import { test, expect } from '@playwright/test';
import * as XLSX from 'xlsx';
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

  const book = XLSX.read(readFileSync(await file.path()), { type: 'buffer' });
  const rows: any[] = XLSX.utils.sheet_to_json(book.Sheets['Events']);
  expect(rows.length, 'only what the search leaves on screen').toBe(1);
  expect(rows[0].Guest).toBe(guest);
  expect(rows[0].Status).toBeTruthy();
  const columns = Object.keys(rows[0]);
  expect(columns).toEqual(expect.arrayContaining(['Date', 'Name', 'Guest', 'Venue', 'EventTime', 'Phone', 'EventType', 'Status', 'FoodType']));
  expect(columns, 'no empty bump columns').not.toContain('BumpIn');
  expect(columns).not.toContain('BumpOut');
  expect(problems.failed, 'failed API calls').toEqual([]);
});
