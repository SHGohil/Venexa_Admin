import { test, expect, type Page } from '@playwright/test';
import { PASSWORD, watch } from './helpers';

// The login module of the bug list (31 Dec 2026): what the sign-in page says and does, card by card.

const open = async (page: Page): Promise<void> => {
  await page.goto('/#/auth/login');
  await expect(page.locator('#email')).toBeVisible();
};
/** From the sign-in card to the code card. The answer is the same for a name nobody has, and no email is sent. */
const toCodeCard = async (page: Page, login: string): Promise<void> => {
  await page.getByRole('button', { name: 'Forgot password?' }).click();
  await page.locator('#resetLogin').fill(login);
  await page.getByRole('button', { name: 'Send me a code' }).click();
  await expect(page.locator('#resetCode')).toBeFocused();
};

test.describe('the sign-in page', () => {
  test('after a password reset only the good news is shown (LOGIN-03)', async ({ page }) => {
    const problems = watch(page, [/400 .*\/Login$/]);
    await open(page);
    const refusal = page.locator('.lg-signin-err');
    const red = page.locator('.ui-err, .ui-input[aria-invalid="true"]');
    const signIn = async (): Promise<void> => {
      await page.locator('#password').fill('not the one');
      await page.getByRole('button', { name: 'Sign in', exact: true }).click();
      await expect(refusal).toContainText('Sign-in failed');
    };
    await page.locator('#email').fill('nobody_at_all');
    await signIn();
    await page.getByRole('button', { name: 'Forgot password?' }).click();
    await page.getByRole('button', { name: 'Back to sign in' }).click();
    await expect(page.locator('#password')).toBeFocused();
    await expect(refusal, 'the old refusal does not come back').toHaveCount(0);

    await signIn();
    await toCodeCard(page, 'nobody_at_all');
    await expect(red, 'a card that just opened has no red box').toHaveCount(0);
    await page.route('**/api/Login/reset', route => route.fulfill({ status: 200, json: {} }));
    await page.locator('#resetCode').fill('123456');
    await page.locator('#newPassword').fill(PASSWORD);
    await page.locator('#confirmPassword').fill(PASSWORD);
    await page.getByRole('button', { name: 'Set new password' }).click();
    await expect(page.locator('.login-notice')).toHaveText(['Your password has been changed. Sign in with the new one.']);
    await expect(page.locator('#password')).toBeFocused();
    await expect(red).toHaveCount(0);

    await signIn();
    await expect(page.locator('.login-notice'), 'the news goes when the next sign-in fails').toHaveCount(1);
    expect(problems.failed).toEqual([]);
    expect(problems.errors).toEqual([]);
  });

  // next test here
});
