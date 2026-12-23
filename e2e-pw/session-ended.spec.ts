import { Page, expect, test } from '@playwright/test';
import { PASSWORD, api, bookFree, iso, signIn } from './helpers';

// UI-16 (23 Dec 2026): when the login ended with a form open, the form stayed on top of the sign-in page and the message blamed what was
// typed. The end is a real one: the renewal cookie is gone and the saved token is refused by the API.
const a = api();
const ENDED = 'Your session has ended. Please sign in again.';

async function endSession(page: Page): Promise<void> {
  await page.context().clearCookies();
  await page.evaluate(() => {
    const user = JSON.parse(localStorage.getItem('user')!);
    user.token = user.token.slice(0, -6) + (user.token.endsWith('AAAAAA') ? 'BBBBBB' : 'AAAAAA');
    localStorage.setItem('user', JSON.stringify(user));
  });
}

test.describe('the login ends while someone is working', () => {
  test('an open form closes, and the sign-in page says why and brings the person back', async ({ page }) => {
    await signIn(page, 'e2e_admin');
    await page.goto('/#/customers');
    await page.getByRole('button', { name: 'Add customer' }).click();
    const form = page.locator('.cdk-dialog-container');
    await form.getByLabel(/^Name/).fill('Half typed');
    await form.getByLabel(/^Phone/).fill('9844412345');
    await endSession(page);
    await form.getByRole('button', { name: /^Save/ }).click();

    await expect(page).toHaveURL(/auth\/login\?returnUrl=%2Fcustomers/);
    await expect(page.locator('.login-notice')).toHaveText(`${ENDED} What you typed in the open window was not saved.`);
    await expect(form).toHaveCount(0);
    await expect(page.locator('.swal2-popup')).toHaveCount(0);

    await page.locator('#email').fill('e2e_admin');
    await page.locator('#password').fill(PASSWORD);
    await page.locator('button[type=submit]').click();
    await expect(page).toHaveURL(/#\/customers$/);
  });

  test('unsaved text on a page is kept when the person stays, and saves after signing in again in another tab', async ({ page, context }) => {
    const day = `${iso(642)}T00:00:00`;
    const { eventsId } = await bookFree(a, { eventDate: day, eventEndDate: day, personName: 'E2E Exec', guestName: 'E2E Session', phonenumber: `98440${Date.now().toString().slice(-5)}`, venueIds: '3', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 2, eventFoodtypeId: 1, comment: 'e2e', guestCount: 100 });
    await signIn(page, 'e2e_admin');
    await page.goto(`/#/function-sheets/event/${eventsId}`);
    const kitchen = page.locator('#feKitchen');
    await kitchen.fill('Typed before the end');
    await endSession(page);
    await page.getByRole('button', { name: 'Save draft' }).first().click();
    await expect(page.locator('.swal2-popup')).toContainText('Your session has ended');
    await page.getByRole('button', { name: 'Stay' }).click();
    await expect(page.locator('.swal2-popup')).toContainText(ENDED);   // the save's own answer: why it was refused
    await page.getByRole('button', { name: 'OK' }).click();
    await expect(kitchen).toHaveValue('Typed before the end');

    const other = await context.newPage();
    await signIn(other, 'e2e_admin');
    await page.bringToFront();
    await page.getByRole('button', { name: 'Save draft' }).first().click();
    await expect.poll(async () => (await a.get(`/FunctionSheets/event/${eventsId}`)).draft?.kitchenNotes).toBe('Typed before the end');
  });
});
