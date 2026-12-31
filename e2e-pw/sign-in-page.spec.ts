import { test, expect, type Page } from '@playwright/test';
import { API, PASSWORD, signIn, signInQuick, watch } from './helpers';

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

  test('a code that already arrived can be used after the page was loaded again (LOGIN-06)', async ({ page }) => {
    let asked = 0;
    page.on('request', r => { if (r.method() === 'POST' && r.url().endsWith('/Login/forgot')) asked++; });
    await open(page);
    await toCodeCard(page, 'nobody_at_all');
    await page.reload();
    await page.getByRole('button', { name: 'Forgot password?' }).click();
    const haveCode = page.getByRole('button', { name: 'I already have a code' });
    await haveCode.click();
    await expect(page.locator('.login-notice-err')).toHaveText('Enter your username or email address.');
    await expect(page.locator('#resetLogin')).toBeFocused();

    await page.locator('#resetLogin').fill(' nobody_at_all ');
    await haveCode.click();
    await expect(page.locator('#resetCode')).toBeFocused();
    await expect(page.locator('.login-notice')).toHaveCount(0);
    expect(asked, 'no second code, which would cancel the first').toBe(1);

    let sent: unknown;
    await page.route('**/api/Login/reset', route => { sent = route.request().postDataJSON(); return route.fulfill({ status: 200, json: {} }); });
    await page.locator('#resetCode').fill('123456');
    await page.locator('#newPassword').fill(PASSWORD);
    await page.locator('#confirmPassword').fill(PASSWORD);
    await page.getByRole('button', { name: 'Set new password' }).click();
    await expect(page.locator('.login-notice')).toContainText('has been changed');
    expect(sent).toEqual({ login: 'nobody_at_all', code: '123456', newPassword: PASSWORD });
  });

  test('the two buttons under the forgot-password form fit on a small phone', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await open(page);
    await page.getByRole('button', { name: 'Forgot password?' }).click();
    const [back, have] = [await page.getByRole('button', { name: 'Back to sign in' }).boundingBox(), await page.getByRole('button', { name: 'I already have a code' }).boundingBox()];
    expect(have!.x + have!.width).toBeLessThanOrEqual(320 - 16);
    expect(have!.x >= back!.x + back!.width || have!.y >= back!.y + back!.height, 'they do not cover each other').toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways sliding').toBe(true);
  });

  test('a username of only spaces is asked for like an empty one, without calling the server (LOGIN-13)', async ({ page }) => {
    let calls = 0;
    page.on('request', r => { if (r.method() === 'POST' && r.url().endsWith('/Login')) calls++; });
    await open(page);
    await page.locator('#email').fill('   ');
    await page.locator('#password').fill('anything');
    await expect(page.locator('#emailErr')).toHaveText('Enter your username or email address.');
    await expect(page.locator('#email')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeDisabled();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    expect(calls).toBe(0);

    await page.locator('#email').fill(' nobody_at_all');
    await expect(page.locator('#emailErr')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeEnabled();
  });

  test('the browser tab says Sign in, also after signing out (LOGIN-14)', async ({ page, context }) => {
    await open(page);
    await expect(page).toHaveTitle('Sign in · TithiBook');

    const staff = await context.newPage();
    await signInQuick(staff);
    await staff.goto('/#/dashboard');
    await expect(staff).toHaveTitle('Dashboard · TithiBook');
    await staff.locator('app-my-account button').first().click();
    await staff.getByText('Sign out', { exact: true }).click();
    await expect(staff.locator('#email')).toBeVisible();
    await expect(staff).toHaveTitle('Sign in · TithiBook');
  });

  test('the eye is crossed out while a password can be read, on every card (LOGIN-15)', async ({ page }) => {
    const eye = async (box: string, name: string): Promise<void> => {
      const input = page.locator(box);
      const button = page.locator('.lg-input', { has: input }).locator('.lg-eye');
      const crossedOut = button.locator('path[d*="M1 1l22 22"]');
      await input.fill('something');
      await expect(crossedOut, `${name}: hidden`).toHaveCount(0);
      await expect(button.locator('svg')).toBeVisible();
      await button.click();
      await expect(input).toHaveAttribute('type', 'text');
      await expect(crossedOut, `${name}: shown`).toHaveCount(1);
      await button.click();
      await expect(input).toHaveAttribute('type', 'password');
      await expect(crossedOut, `${name}: hidden again`).toHaveCount(0);
    };
    await open(page);
    await eye('#password', 'signing in');
    await toCodeCard(page, 'nobody_at_all');
    await eye('#newPassword', 'after a code');

    await page.getByRole('button', { name: 'Back to sign in' }).click();
    await page.route('**/api/Login', route => route.fulfill({ status: 200, json: { mustChangePassword: true, token: 'x', userdata: { userId: 7 } } }));
    await page.locator('#email').fill('someone');
    await page.locator('#password').fill('given by the administrator');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Choose your own password' })).toBeVisible();
    await eye('#chooseNew', 'choosing your own');
  });

  for (const theme of ['light', 'dark']) {
    test(`the two labels look the same, ${theme} theme (LOGIN-16)`, async ({ page }) => {
      await page.addInitScript(t => localStorage.setItem('theme', t), theme);
      await open(page);
      const look = (field: string): Promise<string> => page.locator(`label[for="${field}"]`).evaluate(e => { const s = getComputedStyle(e); return `${s.color} ${s.font}`; });
      expect(await look('password')).toBe(await look('email'));
    });
  }

  for (const [width, height] of [[1366, 768], [375, 812]]) {
    test(`the first click on a button counts, although the empty box beside it turns red (${width}px)`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const press = (name: string): Promise<void> => page.getByRole('button', { name, exact: true }).click({ delay: 90 });   // a person holds the button for a moment
      const sent = (): Promise<unknown> => page.waitForRequest(r => r.method() === 'POST' && r.url().endsWith('/Login/forgot'), { timeout: 5000 });
      await open(page);
      await page.locator('#email').click();
      await press('Show password');
      await expect(page.locator('#password')).toHaveAttribute('type', 'text');
      await page.locator('#email').click();
      await press('Forgot password?');
      await page.locator('#resetLogin').fill('nobody_at_all');
      await press('Send me a code');
      await expect(page.locator('#resetCode')).toBeFocused();

      await Promise.all([sent(), press('Send a new code')]);
      await expect(page.locator('#resetCode')).toBeFocused();
      await expect(page.getByRole('button', { name: 'Send a new code' })).not.toHaveAttribute('aria-disabled', 'true');
      await press('Show the new password');
      await expect(page.locator('#newPassword')).toHaveAttribute('type', 'text');
      const save = page.getByRole('button', { name: 'Set new password' });
      const box = (await save.boundingBox())!;
      await save.click({ delay: 90, position: { x: box.width / 2, y: 6 } });   // near its upper edge, where the click was lost
      await expect(page.locator('.ui-err'), 'every wrong box is named').toHaveCount(3);
      await expect(page.locator('#resetCode')).toBeFocused();

      await page.reload();
      await toCodeCard(page, 'nobody_at_all');
      await press('Back to sign in');
      await expect(page.locator('#email')).toBeVisible();
    });
  }
});

test.describe('when something goes wrong', () => {
  const SIGNED_IN = () => localStorage.getItem('user') !== null;
  const signInHere = async (page: Page): Promise<void> => {
    await page.locator('#email').fill('e2e_admin');
    await page.locator('#password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  };
  const notLoaded = (page: Page) => page.getByRole('heading', { name: 'Your account details did not load' });

  test('an account whose details do not load says so and tries again, instead of opening Change password (LOGIN-01)', async ({ page }) => {
    await page.route('**/api/me', route => route.abort());
    await page.goto('/#/auth/login?returnUrl=%2Fcustomers');
    await signInHere(page);
    const again = page.getByRole('button', { name: 'Try again' });
    await expect(notLoaded(page)).toBeVisible();
    await expect(page.locator('.login-notice-err')).toHaveText('The server did not respond. Check your connection and try again.');
    await expect(again).toBeFocused();
    await again.click();
    await expect(page.locator('.login-notice-err')).toBeVisible();
    await expect(page).toHaveURL(/#\/auth\/login/);

    await page.goto('/#/invoices');   // another page asked for meanwhile, then the browser loaded again
    await expect(page).toHaveURL(/#\/auth\/login\?returnUrl=%2Finvoices/);
    await page.reload();
    await expect(notLoaded(page)).toBeVisible();

    await page.unroute('**/api/me');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page).toHaveURL(/#\/invoices$/);
    await expect(page.getByRole('navigation').getByRole('link', { name: 'Dashboard' }).first(), 'the menu is there').toBeAttached();
  });

  test('that card can be left by signing out (LOGIN-01)', async ({ page }) => {
    await page.route('**/api/me', route => route.fulfill({ status: 500, json: { title: 'x' } }));
    await open(page);
    await signInHere(page);
    await expect(page.locator('.login-notice-err')).toContainText('Something went wrong on the server');
    const retired = page.waitForResponse(r => r.url().endsWith('/Login/logout'));
    await page.getByRole('button', { name: 'Sign out' }).click();
    expect((await retired).ok()).toBe(true);
    await expect(page.locator('#password')).toBeFocused();
    await expect(page.locator('#password')).toHaveValue('');
    await expect(page.locator('.login-notice, .ui-err')).toHaveCount(0);
    expect(await page.evaluate(SIGNED_IN)).toBe(false);

    await page.unroute('**/api/me');
    await signInHere(page);
    await expect(page).toHaveURL(/#\/dashboard$/);
  });

  test('a server that takes the call and never answers is given up after 20 seconds (LOGIN-02)', async ({ page }) => {
    await page.clock.install();
    const button = page.locator('.lg-submit');
    /** Presses the card's button, waits as long as a person would, and returns what the card then says. */
    const hang = async (api: string, busy: RegExp, press: () => Promise<void> = () => button.click()): Promise<string> => {
      await page.route(api, () => undefined);   // taken, never answered
      const asked = page.waitForRequest(api);
      await press();
      await asked;
      await expect(button).toHaveText(busy);
      await page.clock.fastForward(18_000);
      await expect(button, 'a slow answer still counts').toHaveText(busy);
      await page.clock.fastForward(3_000);
      await expect(page.locator('.login-notice-err')).toBeVisible();
      await expect(button, 'the button works again').not.toHaveAttribute('aria-disabled', 'true');
      await page.unroute(api);
      return (await page.locator('.login-notice-err').innerText()).trim();
    };
    const NO_ANSWER = 'The server did not answer. Please try again in a moment.';
    await open(page);
    await page.getByRole('button', { name: 'Forgot password?' }).click();
    await page.locator('#resetLogin').fill('nobody_at_all');
    expect(await hang('**/api/Login/forgot', /Sending/)).toContain('If a code arrives by email, you can use it.');
    await page.getByRole('button', { name: 'I already have a code' }).click();
    await page.locator('#resetCode').fill('123456');
    await page.locator('#newPassword').fill(PASSWORD);
    await page.locator('#confirmPassword').fill(PASSWORD);
    expect(await hang('**/api/Login/reset', /Saving/)).toContain('Your password may already have been changed');
    await page.getByRole('button', { name: 'Back to sign in' }).click();

    expect(await hang('**/api/Login', /Signing in/, () => signInHere(page))).toBe(NO_ANSWER);
    expect(await hang('**/api/me', /Signing in/)).toBe(NO_ANSWER);
    await expect(notLoaded(page)).toBeVisible();
    await button.click();
    await expect(page).toHaveURL(/#\/dashboard$/);
  });

  test('someone signed in goes home from the sign-in address, and can still sign out (LOGIN-09)', async ({ page, context }) => {
    const form = page.locator('#email');
    await signIn(page, 'e2e_admin');
    await expect(page).toHaveURL(/#\/dashboard$/);
    for (const [address, lands] of [['/#/auth/login', /#\/dashboard$/], ['/#/auth/login?returnUrl=%2Fcustomers', /#\/customers$/], ['/#/auth/login', /#\/dashboard$/]] as const) {
      await page.goto(address);   // typed in the address bar of the open app
      await expect(page, address).toHaveURL(lands);
      await expect(form).toHaveCount(0);
    }
    const bookmark = await context.newPage();
    await bookmark.goto('/#/auth/login');
    await expect(bookmark).toHaveURL(/#\/dashboard$/);
    await expect(bookmark.locator('app-my-account')).toBeVisible();
    await bookmark.close();

    await page.locator('app-my-account button').first().click();
    await page.getByText('Sign out', { exact: true }).click();
    await expect(form).toBeVisible();
    expect(await page.evaluate(SIGNED_IN)).toBe(false);

    await form.fill('e2e_viewer');
    await page.locator('#password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page).toHaveURL(/#\/calendar$/);
    await page.goBack();   // the sign-in page is the one before
    await expect(page).toHaveURL(/#\/calendar$/);
    await expect(form).toHaveCount(0);
  });

  test('a saved login that no longer works does not keep anyone from the sign-in page (LOGIN-09)', async ({ page }) => {
    await signIn(page, 'e2e_admin');
    await page.context().clearCookies();
    await page.evaluate(() => {
      const user = JSON.parse(localStorage.getItem('user')!);
      user.token = user.token.slice(0, -6) + (user.token.endsWith('AAAAAA') ? 'BBBBBB' : 'AAAAAA');
      localStorage.setItem('user', JSON.stringify(user));
    });
    await page.goto('about:blank');
    await page.goto('/#/auth/login');
    await expect(page.locator('#email')).toBeVisible();
    await signInHere(page);
    await expect(page).toHaveURL(/#\/dashboard$/);
  });

  test('a copy of the login stops working the moment the person signs out (LOGIN-08)', async ({ page, browser }) => {
    const saved = (p: Page) => p.evaluate(() => (JSON.parse(localStorage.getItem('user')!) as { token: string }).token);
    const me = async (token: string) => (await fetch(`${API}/me`, { headers: { Authorization: `Bearer ${token}` } })).status;
    await signIn(page, 'e2e_viewer');
    const copied = await saved(page);
    const phone = await browser.newPage();
    await signIn(phone, 'e2e_viewer');
    expect(await me(copied)).toBe(200);

    const retired = page.waitForResponse(r => r.url().endsWith('/Login/logout'));
    await page.locator('app-my-account button').first().click();
    await page.getByText('Sign out', { exact: true }).click();
    expect((await retired).ok()).toBe(true);
    expect(await me(copied), 'the copied login').toBe(401);
    expect(await me(await saved(phone)), 'the other device').toBe(200);
    await phone.reload();
    await expect(phone).toHaveURL(/#\/calendar$/);
    await phone.close();

    await signIn(page, 'e2e_viewer');
    await expect(page).toHaveURL(/#\/calendar$/);
  });
});
