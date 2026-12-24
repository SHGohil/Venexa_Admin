import { test, expect, Page } from '@playwright/test';
import { PASSWORD, api, signInQuick } from './helpers';

// UI-14 (24 Dec 2026): a question opened from an Options menu left the keyboard on the Options button behind it, so Escape did nothing.
// Now the keyboard is in the question, on the answer that changes nothing, and goes back to Options when it closes.

const a = api();

/** Opens a menu item with the keyboard alone. */
async function choose(page: Page, name: string, item: string): Promise<void> {
  const options = page.getByRole('button', { name: `Options for ${name}`, exact: true });
  await options.focus();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: item, exact: true }).focus();
  await page.keyboard.press('Enter');
}

async function questionByKeyboard(page: Page, name: string, item: string, asks: string, keep: string): Promise<void> {
  const changes: string[] = [];
  const listen = (r: { method(): string; url(): string }) => { if (r.method() !== 'GET') { changes.push(r.url()); } };
  page.on('request', listen);
  await choose(page, name, item);
  const question = page.locator('.swal2-popup');
  await expect(question).toContainText(asks);
  await expect(question.getByRole('button', { name: keep }), `${item}: the keyboard is in the question`).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(question).toHaveCount(0);
  await expect(page.getByRole('button', { name: `Options for ${name}`, exact: true }), `${item}: and back where it was`).toBeFocused();
  page.off('request', listen);
  expect(changes).toEqual([]);
}

test('the questions and windows of the Users menu can be used with the keyboard', async ({ page }) => {
  const userName = `e2e_menu_${Date.now() % 1e8}`;
  const { userId } = await a.post('/Users', { userName, password: PASSWORD, email: `${userName}@tests.invalid`, roleId: 2 });
  // the menu offers "Switch off two-step sign-in" only for somebody who has it on
  await page.route(/\/api\/Users(\?|$)/, async route => {
    if (route.request().method() !== 'GET') { return route.fallback(); }
    const answer = await route.fetch();
    const list = await answer.json();
    if (Array.isArray(list)) { list.filter(u => u.userId === userId).forEach(u => { u.twoFactorEnabled = true; }); }
    return route.fulfill({ response: answer, json: list });
  });
  await signInQuick(page);
  await page.goto('/#/settings/users');
  await page.getByLabel('Search users').fill(userName);

  await questionByKeyboard(page, userName, 'Switch off…', `Switch off ${userName}?`, 'Keep them on');
  await questionByKeyboard(page, userName, 'Switch off two-step sign-in…', 'Switch off two-step sign-in for', 'Keep it on');
  await questionByKeyboard(page, userName, 'Delete', `Delete ${userName}?`, 'Keep them');

  for (const item of ['Edit', 'Access…', 'Hand over work…']) {
    await choose(page, userName, item);
    const box = page.locator('.ui-modal-pane');
    await expect(box).toBeVisible();
    await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('.ui-modal-pane')), { message: `${item}: the keyboard is in the window` }).toBe(true);
    await page.keyboard.press('Escape');
    await expect(box).toHaveCount(0);
    await expect(page.getByRole('button', { name: `Options for ${userName}`, exact: true }), `${item}: and back where it was`).toBeFocused();
  }

  // answered yes, it still does what it says
  await choose(page, userName, 'Switch off…');
  await page.locator('.swal2-popup').getByRole('button', { name: 'Switch off', exact: true }).click();
  await expect(page.locator('.us-table tbody tr', { hasText: userName })).toContainText('Off');
});

test('Delete in the Roles menu can be used with the keyboard', async ({ page }) => {
  const roleName = `E2E Menu role ${Date.now() % 1e8}`;
  await a.post('/Roles', { roleName, description: 'e2e', permissions: [] });
  await signInQuick(page);
  await page.goto('/#/settings/roles');
  await questionByKeyboard(page, roleName, 'Delete', `Delete the ${roleName} role?`, 'Keep it');

  await choose(page, roleName, 'Delete');
  await page.locator('.swal2-popup').getByRole('button', { name: 'Delete the role' }).click();
  await expect(page.getByRole('button', { name: `Options for ${roleName}`, exact: true })).toHaveCount(0);
});
