import { test, expect } from '@playwright/test';
import { api, iso, signInQuick, watch } from './helpers';

// Backlog T33: a venue's data brought in from Excel or CSV on Settings, Import. The file is checked first (nothing saved, every
// problem listed by row and column), then imported once the check is clean.

const a = api();
const stamp = Date.now() % 1000000;
const csv = (...lines: string[]) => ({ name: 'import.csv', mimeType: 'text/csv', buffer: Buffer.from(lines.join('\r\n'), 'utf8') });

test.describe('importing from Excel or CSV', () => {
  test('a rate card is checked, fixed and imported', async ({ page }) => {
    await signInQuick(page);
    const problems = watch(page);
    await page.goto('/#/settings/import');
    await page.getByRole('tab', { name: 'Rate card' }).click();

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download the template' }).click();
    expect((await download).suggestedFilename()).toBe('tithibook-rate-card-template.csv');

    await page.locator('#imFile').setInputFiles(csv('Item,Rate,GST %', `E2E Lamp ${stamp},1200,18`, `E2E Bad ${stamp},abc,18`));
    await page.getByRole('button', { name: 'Check the file' }).click();
    await expect(page.locator('.im-bad')).toContainText('1 problem');
    await expect(page.locator('.im-errors')).toContainText('"abc" is not a number');
    await expect(page.locator('.im-errors td').first()).toHaveText('3');                  // the sheet's own row number
    expect((await a.get('/RateItems')).some((r: any) => r.name === `E2E Lamp ${stamp}`), 'a check saves nothing').toBe(false);

    await page.locator('#imFile').setInputFiles(csv('Item,Rate,GST %', `E2E Lamp ${stamp},1200,18`, `E2E Stage ${stamp},"₹45,000",`));
    await page.getByRole('button', { name: 'Check the file' }).click();
    await expect(page.getByText('The file is ready: 2 to add')).toBeVisible();
    await page.getByRole('button', { name: 'Import 2 rows' }).click();
    await expect(page.locator('.im-ok')).toContainText('Imported: 2 added');
    const stage = (await a.get('/RateItems')).find((r: any) => r.name === `E2E Stage ${stamp}`);
    expect(stage.unitPrice).toBe(45000);
    expect(stage.gstRate).toBe(18);
    expect(problems.failed).toEqual([]);
  });

  test('bookings are imported with the venue\'s own hall and slot names', async ({ page }) => {
    const hall = (await a.get('/Venues')).find((v: any) => v.isActive !== false).venueName;
    const slot = (await a.get('/EventTimes')).find((t: any) => t.isActive !== false).eventTimeName;
    const day = iso(400 + (stamp % 200));
    const [y, m, d] = day.split('-');

    await signInQuick(page);
    await page.goto('/#/settings/import');
    await page.getByRole('tab', { name: 'Bookings' }).click();
    await page.locator('#imFile').setInputFiles(csv(
      'Event date,Venue,Session,Party,Mobile,Status,Pax',
      `${d}/${m}/${y},${hall},${slot},E2E Imported ${stamp},98${String(stamp).padStart(8, '0')},Tentative,120`,
      `${d}/${m}/${y},No Such Hall,${slot},E2E Wrong ${stamp},98${String(stamp + 1).padStart(8, '0')},Enquiry,50`,
    ));
    await page.getByRole('button', { name: 'Check the file' }).click();
    await expect(page.locator('.im-errors')).toContainText('There is no hall called "No Such Hall"');

    await page.locator('#imFile').setInputFiles(csv(
      'Event date,Venue,Session,Party,Mobile,Status,Pax',
      `${d}/${m}/${y},${hall},${slot},E2E Imported ${stamp},98${String(stamp).padStart(8, '0')},Tentative,120`,
    ));
    await page.getByRole('button', { name: 'Check the file' }).click();
    await page.getByRole('button', { name: 'Import 1 row' }).click();
    await expect(page.locator('.im-ok')).toContainText('Imported: 1 added');

    const found = await a.get(`/Assist/find?term=${encodeURIComponent(`E2E Imported ${stamp}`)}`);
    expect(found.length).toBe(1);
    const booking = await a.get(`/Events/${found[0].eventsId}`);
    expect(booking.eventStatusId).toBe(1);
    expect(String(booking.eventDate)).toContain(day);
  });
});
