import { test, expect } from '@playwright/test';
import { api, iso, signInQuick, watch, bookFree } from './helpers';

// Backlog T35: the automations page sets what happens by itself, and a new enquiry gets its first follow-up without anyone adding it.

const a = api();

test.describe('automations', () => {
  let before: any;
  test.beforeAll(async () => { before = await a.get('/Settings/automations'); });
  test.afterAll(async () => {
    const { messagesEnabled, ...settings } = before;
    await a.post('/Settings/automations', settings);
  });

  test('the settings are shown, checked and saved', async ({ page }) => {
    await signInQuick(page);
    const problems = watch(page);
    await page.goto('/#/settings/automations');
    await expect(page.getByLabel('Flag an enquiry nobody has acted on after')).toHaveValue(String(before.untouchedAlertHours));

    // out of range: said on the page, nothing sent
    await page.getByLabel('Flag an enquiry nobody has acted on after').fill('100');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.locator('.ui-err')).toContainText(['0 to 72 hours']);

    await page.getByLabel('Flag an enquiry nobody has acted on after').fill('4');
    await page.getByLabel('Remind the customer before a sent quote lapses').fill('3');
    await page.getByLabel(/hold on a date runs out/).uncheck();
    await page.getByLabel(/first follow-up to every new enquiry/).check();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.locator('.toast-item', { hasText: 'Saved' })).toBeVisible();

    const saved = await a.get('/Settings/automations');
    expect(saved).toMatchObject({ autoFirstFollowUp: true, untouchedAlertHours: 4, quoteExpiryReminderDays: 3, holdExpiryReminder: false });
    expect(problems.failed).toEqual([]);
    expect(problems.errors).toEqual([]);
  });

  test('a new enquiry gets its first follow-up, due today, on the Follow-ups page', async ({ page }) => {
    await a.post('/Settings/automations', { autoFirstFollowUp: true });
    const guest = `E2E Auto ${Date.now() % 100000}`;
    await bookFree(a, {
      eventDate: `${iso(420)}T00:00:00`, eventEndDate: `${iso(420)}T00:00:00`, personName: 'E2E Exec', guestName: guest,
      phonenumber: `93${String(Date.now() % 100000000).padStart(8, '0')}`, venueIds: '7', eventTypeId: 1, eventTimeIds: '2', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 60,
    }, { keepDay: true });

    await signInQuick(page);
    await page.addInitScript(() => localStorage.setItem('vx.pageSize', '100'));   // earlier runs leave follow-ups due today: more than a 25-row page
    await page.goto('/#/follow-ups');
    await expect(page.getByText(guest).first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('First call: thank them', { exact: false }).first()).toBeVisible();
  });
});
