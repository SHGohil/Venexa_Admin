import { Page, expect, test } from '@playwright/test';
import { signIn, signInQuick } from './helpers';

// UI-17 (24 Dec 2026): each area of the site is downloaded the first time it is opened. When that failed (no connection, or the files
// replaced by a new version), the click did nothing at all: the old page stayed, without a word.
const TITLE = 'This page could not be opened';
const SCRIPTS = /\.js(\?|$)/;

/** On the dashboard, with everything it needs downloaded. */
async function onDashboard(page: Page): Promise<void> {
  await signInQuick(page);
  await page.goto('/#/dashboard');
  await expect(page.locator('app-page-header, h1').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
}

const openReports = async (page: Page) => {
  const link = page.getByRole('link', { name: 'Business reports' });
  if (!await link.isVisible()) { await page.getByRole('button', { name: 'Insights' }).click(); }
  await link.click();
};

test.describe('a page that cannot be downloaded', () => {
  test('without a connection: says so, stays where it is, and opens with Try again once the connection is back', async ({ page, context }) => {
    await onDashboard(page);
    await context.setOffline(true);
    await openReports(page);
    const popup = page.locator('.swal2-popup');
    await expect(popup).toContainText(TITLE);
    await expect(popup).toContainText('Check your connection');
    await expect(page).toHaveURL(/#\/dashboard$/);
    await popup.getByRole('button', { name: 'Try again' }).click();
    await expect(popup, 'still no connection: said again').toContainText('Check your connection');
    await context.setOffline(false);
    await popup.getByRole('button', { name: 'Try again' }).click();
    // a browser that remembers the failed file needs the page loaded afresh
    const reload = popup.getByRole('button', { name: 'Reload' });
    await expect(page.locator('app-insights').or(reload).first()).toBeVisible();
    if (await reload.isVisible()) { await reload.click(); }
    await expect(page.locator('app-insights')).toBeVisible();
    await expect(page).toHaveURL(/#\/insights/);
  });

  test('after a new version: Reload opens the page that was asked for, and Back returns', async ({ page }) => {
    await onDashboard(page);
    await page.route(SCRIPTS, r => r.fulfill({ status: 404, contentType: 'text/plain', body: 'Not found' }));
    await openReports(page);
    const popup = page.locator('.swal2-popup');
    await expect(popup).toContainText(TITLE);
    await expect(popup).toContainText('updated');
    await expect(popup).not.toContainText(/Venexa|TithiBook/);   // customers see this too
    await page.unroute(SCRIPTS);
    await popup.getByRole('button', { name: 'Reload' }).click();
    await expect(page.locator('app-insights')).toBeVisible();
    await expect(page).toHaveURL(/#\/insights/);
    await page.goBack();
    await expect(page).toHaveURL(/#\/dashboard$/);
  });

  test('Sign out ends the session although the sign-in page did not arrive', async ({ page }) => {
    // the form, not the quick way: that one puts the login back at every page load, and the sign-in page sends someone signed in home
    await signIn(page, 'e2e_admin');
    await page.reload();   // so that the sign-in page is one that still has to be downloaded
    await expect(page.locator('app-page-header, h1').first()).toBeVisible();
    await page.waitForLoadState('networkidle');
    await page.route(SCRIPTS, r => r.fulfill({ status: 404, contentType: 'text/plain', body: 'Not found' }));
    await page.locator('app-my-account button').first().click();
    await page.getByText('Sign out', { exact: true }).click();
    const popup = page.locator('.swal2-popup');
    await expect(popup).toContainText(TITLE);
    await expect(popup.getByRole('button', { name: 'Close' }), 'nothing to go back to').toBeHidden();
    expect(await page.evaluate(() => localStorage.getItem('user')), 'signed out all the same').toBeNull();
    await page.unroute(SCRIPTS);
    await popup.getByRole('button', { name: 'Reload' }).click();
    await expect(page.locator('app-login')).toBeVisible();
  });

  test('a page with typed text: Reload asks first, and staying keeps the text', async ({ page }) => {
    await signInQuick(page);
    await page.goto('/#/settings/business');
    const name = page.locator('#bsTrade');
    await expect(name).toBeVisible();
    await page.waitForLoadState('networkidle');
    await name.fill('E2E typed, not saved');
    await page.route(SCRIPTS, r => r.fulfill({ status: 404, contentType: 'text/plain', body: 'Not found' }));
    await openReports(page);
    const popup = page.locator('.swal2-popup');
    await expect(popup).toContainText(TITLE);
    let asked = '';
    page.once('dialog', d => { asked = d.type(); return d.dismiss(); });
    await popup.getByRole('button', { name: 'Reload' }).click();
    await expect.poll(() => asked).toBe('beforeunload');
    await expect(name, 'what was typed is still there').toHaveValue('E2E typed, not saved');
  });

  test('Close leaves the person on the page, which keeps working', async ({ page }) => {
    await onDashboard(page);
    await page.route(SCRIPTS, r => r.fulfill({ status: 404, contentType: 'text/plain', body: 'Not found' }));
    await openReports(page);
    const popup = page.locator('.swal2-popup');
    await popup.getByRole('button', { name: 'Close' }).click();
    await expect(popup).toHaveCount(0);
    await expect(page).toHaveURL(/#\/dashboard$/);
    await page.unroute(SCRIPTS);
    await page.reload();
    await expect(page, 'a reload by hand opens the page on screen, not the one that failed').toHaveURL(/#\/dashboard$/);
  });
});
