import { test, expect } from '@playwright/test';
import { api, bookFree, iso, signInQuick, watch } from './helpers';

// G-32: the Confirmed Events detail dialog shows a loading state while the booking's details arrive, and never another booking's details.

const a = api();

test('a confirmed booking opens its details, with a loading state first and no leftovers from the last one', async ({ page }) => {
  const stamp = Date.now() % 100000;
  const guests = [`E2E Confirmed A ${stamp}`, `E2E Confirmed B ${stamp}`];
  for (const [i, guestName] of guests.entries()) {
    await bookFree(a, {
      eventDate: `${iso(260 + i)}T00:00:00`, personName: 'E2E Exec', guestName, phonenumber: `98${String(stamp * 10 + i).padStart(8, '0')}`,
      venueIds: '1', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 2, eventFoodtypeId: 1, comment: 'e2e', guestCount: 70,
    }, { keepDay: true });
  }

  await signInQuick(page);
  await page.addInitScript(() => localStorage.setItem('vx.pageSize', '100'));
  const problems = watch(page);

  // slow the details call down so the loading state can be seen
  await page.route(/\/api\/Events\/\d+$/, async route => { await new Promise(r => setTimeout(r, 1200)); await route.continue(); });

  await page.goto('/#/confirmed-events');
  // the list is paged on the server: ask the API which page holds the booking, then go there with Next (waiting for each page to arrive)
  const open = async (guest: string) => {
    let target = 0;
    for (let p = 1; p <= 20 && !target; p++) {
      const rows: any[] = await a.get(`/Events/2/status?page=${p}&pageSize=100`);
      if (rows.some(r => r.guestName === guest)) target = p;
      if (rows.length < 100) break;
    }
    if (!target) throw new Error(`${guest} is not in the Confirmed Events list`);
    for (let p = 2; p <= target; p++) {
      await page.getByRole('button', { name: 'Next' }).click();
      await expect(page.locator('.ui-pager-info').first()).toContainText(`${(p - 1) * 100 + 1}–`);
    }
    await page.locator('tr.bk-row', { hasText: guest }).first().click();
  };

  await open(guests[0]);
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('.ui-skeleton'), 'a loading state while the details come').toBeVisible();
  await expect(dialog).toContainText(guests[0], { timeout: 10_000 });
  await expect(dialog.locator('.ui-skeleton')).toHaveCount(0);
  await expect(dialog, 'no Bump in / Bump out rows: the API keeps no such times (G-41)').not.toContainText(/Bump (in|out)/);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  // the second booking starts from the loading state again, not from the first one's details
  await page.goto('/#/confirmed-events');
  await expect(page.locator('tr.bk-row').first()).toBeVisible();
  await open(guests[1]);
  await expect(page.getByRole('dialog')).not.toContainText(guests[0]);
  await expect(page.getByRole('dialog')).toContainText(guests[1], { timeout: 10_000 });

  expect(problems.failed, 'failed API calls').toEqual([]);
  expect(problems.errors, 'script or console errors').toEqual([]);
});
