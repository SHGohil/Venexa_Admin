import { test, expect, Locator } from '@playwright/test';
import { api, iso, signInQuick } from './helpers';

// REP-07: a list of one or two bookings had a second scroll bar inside it, which moved a few pixels: the hint of the last "Details"
// button hangs below it, also while it is not shown, and the frame of a table scrolls.

const a = api();

const hidden = (frame: Locator) => frame.evaluate(f => f.scrollHeight - f.clientHeight);

test('a short list of bookings has no scroll bar of its own, and the hint of its button still shows', async ({ page }) => {
  const stamp = String(Date.now()).slice(-6);
  for (const n of [1, 2]) {
    await a.post('/Events', {
      eventDate: `${iso(-30 - n)}T00:00:00`, eventEndDate: `${iso(-30 - n)}T00:00:00`, personName: 'E2E Exec', guestName: `E2E Short ${stamp}-${n}`,
      phonenumber: `93${stamp}0${n}`, venueIds: '2', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 40,
    });
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  await signInQuick(page);
  await page.goto('/#/daily-report');
  await page.getByRole('tab', { name: 'History' }).click();
  const rows = page.locator('tr.bk-row'), frame = page.locator('app-booking-table .ui-table-wrap');

  for (const [search, count] of [[`E2E Short ${stamp}-1`, 1], [`E2E Short ${stamp}`, 2]] as const) {
    await page.locator('#drSearch').fill(search);
    await expect(rows).toHaveCount(count);
    expect(await hidden(frame), `pixels out of sight with ${count} in the list`).toBeLessThanOrEqual(0);

    const button = rows.last().locator('a.bk-go');
    await button.hover();
    await expect.poll(() => button.evaluate(b => { const s = getComputedStyle(b, '::after'); return `${s.visibility} ${s.opacity}`; })).toBe('visible 1');
    expect(await hidden(frame), `pixels out of sight with the hint shown, ${count} in the list`).toBeLessThanOrEqual(0);
    await page.mouse.move(0, 0);
  }
});
