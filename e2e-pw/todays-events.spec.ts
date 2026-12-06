import { test, expect } from '@playwright/test';
import { api, bookFree, iso, signInQuick, watch } from './helpers';

// The Today's Events detail dialog (same pattern as Confirmed Events, G-32): a loading state while the booking's details arrive, and never another booking's details.

const a = api();

test('a booking of today opens its details, with a loading state first and no leftovers from the last one', async ({ page }) => {
  const stamp = Date.now() % 100000;
  const guests = [`E2E Today A ${stamp}`, `E2E Today B ${stamp}`];
  for (const [i, guestName] of guests.entries()) {
    await bookFree(a, {
      eventDate: `${iso(0)}T00:00:00`, personName: 'E2E Exec', guestName, phonenumber: `97${String(stamp * 10 + i).padStart(8, '0')}`,
      venueIds: '1', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 2, eventFoodtypeId: 1, comment: 'e2e', guestCount: 70,
    }, { keepDay: true });
  }

  await signInQuick(page);
  await page.addInitScript(() => localStorage.setItem('vx.pageSize', '100'));
  const problems = watch(page);
  await page.route(/\/api\/Events\/\d+$/, async route => { await new Promise(r => setTimeout(r, 1200)); await route.continue(); });   // slow, so the loading state can be seen

  await page.goto('/#/todays-events');
  await expect(page.locator('tr.bk-row').first()).toBeVisible();
  await page.locator('tr.bk-row', { hasText: guests[0] }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('.ui-skeleton'), 'a loading state while the details come').toBeVisible();
  await expect(dialog).toContainText(guests[0], { timeout: 10_000 });
  await expect(dialog.locator('.ui-skeleton')).toHaveCount(0);
  await expect(dialog, 'no Bump in / Bump out rows: the API keeps no such times (G-41)').not.toContainText(/Bump (in|out)/);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  await page.locator('tr.bk-row', { hasText: guests[1] }).first().click();
  await expect(page.getByRole('dialog')).not.toContainText(guests[0]);
  await expect(page.getByRole('dialog')).toContainText(guests[1], { timeout: 10_000 });

  expect(problems.failed, 'failed API calls').toEqual([]);
  expect(problems.errors, 'script or console errors').toEqual([]);
});
