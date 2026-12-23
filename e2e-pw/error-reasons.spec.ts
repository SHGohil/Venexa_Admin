import { Page, expect, test } from '@playwright/test';
import { api, signInQuick } from './helpers';

// UI-15 (23 Dec 2026): with no connection, a server fault or "not allowed", the pages said "Please check the details", and sign-in said
// "Wrong username or password". The failures are made in the browser; the last save is a real one.
const a = api();
const NO_CONNECTION = 'The server did not respond. Check your connection and try again.';
const SERVER_FAULT = 'Something went wrong on the server. Please try again. If it keeps happening, contact support.';
const fault = { status: 500, contentType: 'application/problem+json', body: JSON.stringify({ title: 'An unexpected error occurred.', status: 500 }) };

/** The next saves to this address fail: with this answer, or, without one, as if the connection were gone. */
async function failing(page: Page, url: RegExp, answer?: { status: number; contentType?: string; body?: string }): Promise<void> {
  await page.unroute(url);
  await page.route(url, r => {
    if (r.request().method() !== 'POST') { return r.fallback(); }
    const headers = { 'access-control-allow-origin': r.request().headers()['origin'] ?? '*', 'access-control-allow-credentials': 'true', 'content-type': answer?.contentType ?? 'text/plain' };
    return answer ? r.fulfill({ ...answer, headers }) : r.abort('internetdisconnected');
  });
}

test.describe('why a save failed', () => {
  test('Add customer names the real reason, keeps what was typed, and saves once the server answers again', async ({ page }) => {
    const url = /\/api\/customers$/i;
    const name = `E2E Reason ${Date.now().toString().slice(-6)}`;
    await signInQuick(page);
    await page.goto('/#/customers');
    await page.getByRole('button', { name: 'Add customer' }).click();
    const form = page.locator('.cdk-dialog-container');
    await form.getByLabel(/^Name/).fill(name);
    await form.getByLabel(/^Phone/).fill(`98570${Date.now().toString().slice(-5)}`);
    const popup = page.locator('.swal2-popup');
    const save = form.getByRole('button', { name: /^Save/ });
    for (const [answer, reason] of [[undefined, NO_CONNECTION], [fault, SERVER_FAULT], [{ status: 403 }, 'You are not allowed to do this.'],
      [{ status: 502, contentType: 'text/html', body: '<html><title>502 Bad Gateway</title></html>' }, SERVER_FAULT]] as const) {
      await failing(page, url, answer);
      await save.click();
      await expect(popup).toContainText(reason);
      await expect(popup).not.toContainText('check the details');
      await popup.getByRole('button', { name: 'OK' }).click();
      await expect(popup).toHaveCount(0);
    }
    await expect(form.getByLabel(/^Name/)).toHaveValue(name);
    await page.unroute(url);
    await save.click();
    await expect(form).toHaveCount(0);
    expect(await a.get(`/customers?search=${encodeURIComponent(name)}`)).toHaveLength(1);
  });

  test('sign-in blames the username or password only when they are wrong', async ({ page }) => {
    const url = /\/api\/login$/i;
    await page.goto('/#/auth/login');
    await page.locator('#email').fill('e2e_nobody');
    await page.locator('#password').fill('not-a-password');
    const submit = page.locator('button[type=submit]');
    await failing(page, url, fault);
    await submit.click();
    await expect(page.getByText(SERVER_FAULT)).toBeVisible();
    await failing(page, url, { status: 429 });
    await submit.click();
    await expect(page.getByText('Too many tries in a short time.')).toBeVisible();
    await failing(page, url);
    await submit.click();
    await expect(page.getByText(NO_CONNECTION)).toBeVisible();
  });
});
