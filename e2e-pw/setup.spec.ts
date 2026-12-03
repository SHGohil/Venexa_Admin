import { test, expect } from '@playwright/test';
import { api, iso, signInQuick, watch } from './helpers';

// Backlog T34: getting a new venue set up. The checklist follows the venue's own data and leads to the screen for each step; a
// module switched off leaves the menu, and every screen that remains still works without it.

const a = api();

test.describe('getting set up', () => {
  test('the checklist shows what is done and leads to the screen for each step', async ({ page }) => {
    await signInQuick(page);
    const problems = watch(page);
    const checklist = await a.get('/Setup/checklist');

    await page.goto('/#/settings/setup');
    await expect(page.locator('.sc-count')).toHaveText(`${checklist.requiredDone} of ${checklist.requiredTotal} done`);
    await expect(page.locator('.sc-step')).toHaveCount(checklist.steps.length);
    await expect(page.locator('.sc-step.sc-done')).toHaveCount(checklist.steps.filter((s: any) => s.done).length);

    // the Setup menu starts with the checklist, then follows its order
    const setupMenu = await page.locator('.ui-nav a').evaluateAll(els => els.map(e => e.textContent!.trim()));
    expect(setupMenu.indexOf('Getting Set Up')).toBeLessThan(setupMenu.indexOf('Business Profile'));
    expect(setupMenu.indexOf('Business Profile')).toBeLessThan(setupMenu.indexOf('Rate Card'));
    expect(setupMenu).toContain('New Enquiry');

    await page.locator('.sc-step', { hasText: 'Privacy notice' }).getByRole('link').click();
    await expect(page).toHaveURL(/settings\/privacy/);
    expect(problems.failed).toEqual([]);
  });

  test.describe('module switches', () => {
    test.afterAll(async () => { await a.post('/Setup/modules', { off: [] }); });   // whatever happened, everything is back on

    test('modules switched off leave the menu, and the remaining screens still work without them', async ({ page }) => {
      await signInQuick(page);
      const problems = watch(page);
      await page.goto('/#/settings/setup');
      for (const name of ['Day Operations', 'Function Sheets', 'Booking Agreements', 'Assistant', 'Accounts Export'])
        await page.locator('.sc-module', { hasText: name }).locator('input').uncheck();
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(page.locator('.toast-item', { hasText: 'Saved' })).toBeVisible();

      const menu = (await page.locator('.ui-nav').innerText()).replace(/\s+/g, ' ');
      for (const gone of ['Day Operations', 'Function Sheets', 'Accounts Export']) expect(menu, `${gone} left the menu`).not.toContain(gone);
      expect(menu).toContain('Calendar');

      // a booking with money, to open the screens that used to show agreements and function sheets
      await a.post('/Settings/business', { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });
      const e = await a.post('/Events', {
        eventDate: `${iso(500)}T00:00:00`, eventEndDate: `${iso(500)}T00:00:00`, personName: 'E2E Exec', guestName: `E2E Modules ${Date.now() % 100000}`,
        phonenumber: `97${String(Date.now() % 100000000).padStart(8, '0')}`, venueIds: '5', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 80,
      });
      for (const route of ['/admin/dashboard', '/admin/daily-report', '/admin/calendar', '/admin/confirmed-events', '/admin/customers', '/admin/payments', `/admin/payments/event/${e.eventsId}`, '/settings/setup']) {
        await page.goto(`/#${route}`);
        await page.waitForLoadState('networkidle');
        await expect(page.locator('.ui-skeleton')).toHaveCount(0, { timeout: 15_000 });
        await expect(page.locator('.swal2-popup'), `no pop-up on ${route}`).toHaveCount(0);
      }
      await page.goto('/#/admin/operations');
      await expect(page, 'a switched-off screen sends you back').not.toHaveURL(/admin\/operations/, { timeout: 10_000 });

      expect(problems.failed, 'no screen still calls a switched-off part').toEqual([]);
      expect(problems.errors).toEqual([]);
    });
  });
});
