import { test, expect } from '@playwright/test';
import { PASSWORD, api, signIn, signInQuick, watch } from './helpers';

// Backlog T23: the standard roles. A new venue makes them in one step on the Roles screen; and each one is a working role:
// someone holding it can open every page their menu shows without a "Not allowed" (a role missing a reading permission a
// page needs is the usual way a hand-made role goes wrong).

const a = api();
const stamp = Date.now() % 1000000;

interface Template { key: string; name: string; permissions: { key: string; scope: string }[]; roleExists: boolean }

test.describe('standard roles', () => {
  test('are added from the Roles screen in one step, and one fills the ticks of a new role', async ({ page }) => {
    await signInQuick(page);
    const problems = watch(page);
    const templates: Template[] = await a.get('/Roles/templates');
    const missing = templates.filter(t => !t.roleExists);

    await page.goto('/#/settings/roles');
    await page.getByRole('button', { name: 'Add standard roles…' }).click();
    await expect(page.locator('.roles-template')).toHaveCount(6);
    for (const t of templates.filter(t => t.roleExists)) await expect(page.locator(`#tpl-${t.key}`)).toBeDisabled();

    if (missing.length) {
      await page.getByRole('button', { name: new RegExp(`^Add ${missing.length} roles?$`) }).click();
      await expect(page.locator('.toast-item', { hasText: 'Roles added' })).toBeVisible();
      for (const t of missing) await expect(page.locator('tbody tr', { hasText: t.name }).first()).toBeVisible();
    } else {
      await expect(page.getByRole('button', { name: 'Add 0 roles' })).toBeDisabled();
      await page.keyboard.press('Escape');
    }
    expect((await a.get('/Roles/templates') as Template[]).every(t => t.roleExists), 'all six now exist').toBe(true);

    // a new role started from a template: the ticks are filled and can be changed before saving
    await page.getByRole('button', { name: '+ New role' }).click();
    await page.locator('#roleTemplate').selectOption('accounts');
    await expect(page.locator('#roleName')).toHaveValue('Accounts');
    await page.locator('#roleName').fill(`E2E Own Accounts ${stamp}`);
    await expect(page.locator('#perm-accounting\\.export')).toBeChecked();
    await expect(page.locator('#perm-roles\\.manage')).not.toBeChecked();
    await page.locator('#perm-invoices\\.cancel').uncheck();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.locator('.toast-item', { hasText: 'Role created' })).toBeVisible();

    const roles = await a.get('/Roles');
    const made = roles.find((r: any) => r.roleName === `E2E Own Accounts ${stamp}`);
    const detail = await a.get(`/Roles/${made.rolesId}`);
    const keys = detail.permissions.map((p: any) => p.key);
    expect(keys).toContain('accounting.export');
    expect(keys, 'the tick taken off stays off').not.toContain('invoices.cancel');
    expect(problems.failed).toEqual([]);
  });

  // Owner is every permission, the same as the Admin the page sweep already signs in as.
  for (const key of ['sales-manager', 'sales-executive', 'accounts', 'operations', 'floor-staff']) {
    test(`someone with the ${key} role can open every page in their menu`, async ({ page }) => {
      const template: Template = (await a.get('/Roles/templates')).find((t: Template) => t.key === key);
      const role = await a.post('/Roles', { roleName: `E2E ${template.name} ${stamp}`, permissions: template.permissions });
      const userName = `e2e_${key.replace('-', '_')}_${stamp}`;
      await a.post('/Users', { userName, password: PASSWORD, email: `${userName}@tests.invalid`, roleId: role.rolesId });

      await signIn(page, userName);
      const problems = watch(page);
      const links = await page.locator('.ui-nav a').evaluateAll(els => els.map(e => (e as HTMLAnchorElement).getAttribute('href') ?? '').filter(h => h.startsWith('/') || h.startsWith('#/')));
      expect(links.length, 'the menu has pages').toBeGreaterThan(0);

      for (const href of links) {
        await page.goto(href.startsWith('#') ? `/${href}` : `/#${href}`);
        await page.waitForLoadState('networkidle');
        await expect(page.locator('.ui-skeleton')).toHaveCount(0, { timeout: 15_000 });
        await expect(page.locator('.swal2-popup'), `no "Not allowed" on ${href}`).toHaveCount(0);
      }
      expect(problems.failed, 'no refused API calls on any of their pages').toEqual([]);
      expect(problems.errors).toEqual([]);
    });
  }
});
