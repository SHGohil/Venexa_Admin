import { test, expect } from '@playwright/test';
import { signInQuick, watch } from './helpers';

// Phase 10: sign-in and settings. The screens show what the API sends; these tests read the new behaviour around it: the sign-in
// page on the design system, the related-settings strip, settings that failed to load not offering Save, the Users filter and the
// danger confirmations.

test.describe('the sign-in page', () => {
  test('is on the design system, shows and hides the password, and the reset steps are numbered', async ({ page }) => {
    const problems = watch(page);
    await page.goto('/#/auth/login');
    await expect(page.locator('html')).toHaveClass(/vx-luxe/);
    await expect(page.getByLabel('Username or email')).toBeVisible();

    await page.locator('#password').fill('something');
    await expect(page.locator('#password')).toHaveAttribute('type', 'password');
    await page.getByRole('button', { name: 'Show password' }).click();
    await expect(page.locator('#password')).toHaveAttribute('type', 'text');
    await page.getByRole('button', { name: 'Hide password' }).click();
    await expect(page.locator('#password')).toHaveAttribute('type', 'password');

    await page.getByRole('button', { name: 'Forgot password?' }).click();
    await expect(page.getByText('Step 1 of 2')).toBeVisible();
    await page.getByRole('button', { name: 'Back to sign in' }).click();
    await expect(page.locator('#email')).toBeVisible();
    expect(problems.failed).toEqual([]);
    expect(problems.errors).toEqual([]);
  });
});

test.describe('settings', () => {
  test('a settings page shows its related settings, and the strip moves between them', async ({ page }) => {
    await signInQuick(page);
    await page.goto('/#/settings/privacy');
    const strip = page.getByRole('navigation', { name: 'Data and records settings' });
    await expect(strip).toBeVisible({ timeout: 15_000 });
    await expect(strip.getByRole('link', { name: 'Privacy' })).toHaveAttribute('aria-current', 'page');
    await strip.getByRole('link', { name: 'Import from Excel' }).click();
    await expect(page).toHaveURL(/settings\/import/);
    await expect(page.getByRole('navigation', { name: 'Data and records settings' }).getByRole('link', { name: 'Import from Excel' })).toHaveAttribute('aria-current', 'page');
  });

  test('All settings lists every screen in its group, finds one by a word, and settings pages sit under it in the breadcrumb', async ({ page }) => {
    await signInQuick(page);
    await page.goto('/#/settings');
    await expect(page.getByRole('heading', { name: 'All settings', level: 1 })).toBeVisible({ timeout: 15_000 });
    for (const group of ['Your venue', 'Prices and policies', 'Customers and messages', 'Data and records', 'Administration'])
      await expect(page.getByRole('heading', { name: group, level: 2 })).toBeVisible();
    await expect(page.locator('.sh-link')).toHaveCount(20);   // the admin may open all twenty

    await page.getByLabel('Find a setting').fill('GST');
    await expect(page.locator('.sh-link', { hasText: 'Business Profile' })).toBeVisible();
    await expect(page.locator('.sh-link', { hasText: 'Users' })).toHaveCount(0);
    await page.locator('.sh-link', { hasText: 'Business Profile' }).click();
    await expect(page).toHaveURL(/settings\/business/);
    const crumb = page.getByRole('navigation', { name: 'Breadcrumb' });
    await expect(crumb).toContainText('All settings');
    await expect(crumb).toContainText('Business Profile');
    await page.getByRole('navigation', { name: 'Your venue settings' }).getByRole('link', { name: 'All settings' }).click();
    await expect(page).toHaveURL(/#\/settings$/);
  });

  test('settings that could not be loaded are not offered for saving', async ({ page }) => {
    await signInQuick(page);
    await page.route('**/api/Settings/automations', route => route.request().method() === 'GET'
      ? route.fulfill({ status: 500, contentType: 'text/plain', body: 'boom' })
      : route.continue());
    await page.goto('/#/settings/automations');
    await expect(page.getByText('The automations could not be loaded')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: 'Save', exact: true }), 'no Save over the real settings').toHaveCount(0);

    // the global error pop-up may also say so; close it, then the page loads once the server answers
    if (await page.locator('.swal2-popup').count()) { await page.locator('.swal2-confirm').click(); }
    await page.unroute('**/api/Settings/automations');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByLabel('Flag an enquiry nobody has acted on after')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeVisible();
  });

  test('the Users list filters by status, and Delete asks with a danger button', async ({ page }) => {
    await signInQuick(page);
    await page.goto('/#/settings/users');
    await expect(page.locator('tbody tr').first()).toBeVisible({ timeout: 15_000 });

    await page.getByRole('button', { name: /^Active/ }).click();
    await expect(page.locator('tbody tr .users-off'), 'only accounts that can sign in').toHaveCount(0);
    await page.getByRole('button', { name: /^Switched off/ }).click();
    const off = await page.locator('tbody tr').filter({ has: page.locator('.users-off') }).count();
    const rows = await page.locator('tbody tr').filter({ has: page.locator('.us-who') }).count();
    expect(rows, 'every row shown is switched off').toBe(off);
    await page.getByRole('button', { name: /^All/ }).click();

    await page.getByLabel('Search users').fill('e2e_admin');
    await page.locator('tbody tr', { hasText: 'e2e_admin' }).first().getByRole('button', { name: 'Options' }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await expect(page.locator('.swal2-confirm.ui-swal-danger')).toBeVisible();
    await page.getByRole('button', { name: 'Keep them' }).click();
    await expect(page.locator('.swal2-popup')).toHaveCount(0);
  });
});
