import { test, expect } from '@playwright/test';
import { api, bookFree, iso, signInQuick, watch } from './helpers';

// G-20 (a person on two rosters at once is warned about), G-22 (My details) and G-24 / R-40 (editors ask before unsaved changes
// are thrown away).

const a = api();
let counter = 0;
const unique = (): number => (Date.now() % 100000) * 10 + (counter++ % 10);

/** A confirmed booking on the day (bookFree tries other halls and slots on the same day). */
async function confirmed(guest: string, day: number): Promise<number> {
  const e = await bookFree(a, {
    eventDate: `${iso(day)}T00:00:00`, eventEndDate: `${iso(day)}T00:00:00`, personName: 'E2E Exec', guestName: guest,
    phonenumber: `92${String(unique()).padStart(8, '0')}`, venueIds: '6', eventTypeId: 1, eventTimeIds: '3', eventStatusId: 2, eventFoodtypeId: 1, comment: 'e2e', guestCount: 100,
  }, { keepDay: true });
  return e.eventsId;
}

test('the roster says when someone is also working another booking at the same time', async ({ page }) => {
  const day = 200 + (unique() % 40);
  const guestA = `E2E Roster A ${unique()}`;
  const guestB = `E2E Roster B ${unique()}`;
  const first = await confirmed(guestA, day);
  const second = await confirmed(guestB, day);
  const captain = `E2E Captain ${unique()}`;
  await a.put(`/Operations/event/${first}/staff`, [{ name: captain, roleLabel: 'Captain', shiftStart: '16:00', shiftEnd: '23:00' }]);
  await a.put(`/Operations/event/${second}/staff`, [{ name: captain, roleLabel: 'Supervisor', shiftStart: '20:00', shiftEnd: '23:59' }]);

  await signInQuick(page);
  const problems = watch(page);
  await page.goto(`/#/operations/event/${first}`);
  await page.getByRole('tab', { name: /Roster/ }).click();
  const warning = page.locator('.oe-clashes');
  await expect(warning).toContainText(captain);
  await expect(warning).toContainText(guestB);
  await expect(warning).toContainText('Supervisor');
  expect(problems.failed).toEqual([]);
});

test('My details changes the mobile number, and the e-mail only with the current password', async ({ page }) => {
  await signInQuick(page);
  const problems = watch(page, [/^400 .*\/me\/details$/]);   // the wrong password below is meant to be refused
  await page.goto('/#/dashboard');
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('button', { name: 'My details' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('#maName')).not.toHaveValue('');
  const mobile = `98${String(unique()).padStart(8, '0')}`;
  await dialog.locator('#maMobile').fill(mobile);
  await expect(dialog.locator('#maPassword'), 'no password needed for the mobile').toHaveCount(0);
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.toast-item')).toContainText('Your details are updated');
  expect((await a.get('/me/details')).mobileNumber).toBe(mobile);

  // a new e-mail asks for the current password, and a wrong one is refused in the dialog
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('button', { name: 'My details' }).click();
  await dialog.locator('#maEmail').fill(`e2e-${unique()}@example.com`);
  await expect(dialog.locator('#maPassword')).toBeVisible();
  await dialog.locator('#maPassword').fill('not-the-password');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog.locator('.ui-note.ui-danger')).toContainText('current password');
  expect(problems.failed).toEqual([]);
});

test('a quote draft with unsaved changes asks before the editor closes', async ({ page }) => {
  await a.post('/Settings/business', { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });
  const e = await bookFree(a, {
    eventDate: `${iso(330)}T00:00:00`, personName: 'E2E Exec', guestName: `E2E Unsaved ${unique()}`, phonenumber: `91${String(unique()).padStart(8, '0')}`,
    venueIds: '4', eventTypeId: 1, eventTimeIds: '3', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 80,
  }, { keepDay: true });
  const q = await a.post('/Quotes', { eventsId: e.eventsId, lines: [{ description: 'Hall rent', quantity: 1, unitPrice: 100000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' }] });

  await signInQuick(page);
  await page.goto('/#/quotes');
  await page.getByLabel('Search quotes').fill(q.number);
  await page.locator('.qt-row', { hasText: q.number }).first().click();
  const dialog = page.getByRole('dialog').first();
  await expect(page.locator('dl.qt-totals')).toContainText('1,18,000.00', { timeout: 15_000 });

  // nothing changed: Escape simply closes
  await page.keyboard.press('Escape');
  await expect(page.locator('.qt-body')).toHaveCount(0);

  await page.locator('.qt-row', { hasText: q.number }).first().click();
  await page.getByLabel('Quantity').first().fill('3');
  await page.keyboard.press('Escape');
  await expect(page.locator('.swal2-popup')).toContainText('Leave without saving?');
  await page.getByRole('button', { name: 'Stay' }).click();
  await expect(page.locator('.qt-body'), 'still open after Stay').toBeVisible();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Leave without saving' }).click();
  await expect(page.locator('.qt-body')).toHaveCount(0);
  expect((await a.get(`/Quotes/${q.quoteId}`)).lines[0].quantity).toBe(1);
});

test('a wrong password is said on the sign-in card, not in a pop-up (R-41)', async ({ page }) => {
  const problems = watch(page, [/^400 .*\/Login/]);
  await page.goto('/#/auth/login');
  await page.locator('#email').fill(`e2e-nobody-${unique()}`);
  await page.locator('#password').fill('not-a-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  // an unknown user name gets the same words as a wrong password (review S6)
  await expect(page.locator('.lg-signin-err')).toContainText('Sign-in failed: check your user name and password.');
  await expect(page.locator('.swal2-popup')).toHaveCount(0);
  expect(problems.failed.filter(f => !/\/Login/.test(f))).toEqual([]);
});

test('the booking edit dialog asks before throwing away what was typed', async ({ page }) => {
  const e = await bookFree(a, {
    eventDate: `${iso(340)}T00:00:00`, personName: 'E2E Exec', guestName: `E2E Edit Guard ${unique()}`, phonenumber: `89${String(unique()).padStart(8, '0')}`,
    venueIds: '4', eventTypeId: 1, eventTimeIds: '3', eventStatusId: 0, eventFoodtypeId: 1, comment: 'before', guestCount: 80,
  }, { keepDay: true });
  await signInQuick(page);
  await page.goto(`/#/bookings/${e.eventsId}`);
  await page.getByRole('button', { name: /^Edit booking/ }).first().click();
  await expect(page.locator('#ee-comment')).toHaveValue('before');

  // opened and left alone: Escape closes at once
  await page.keyboard.press('Escape');
  await expect(page.locator('#ee-comment')).toHaveCount(0);

  await page.getByRole('button', { name: /^Edit booking/ }).first().click();
  await page.locator('#ee-comment').fill('typed, not saved');
  await page.keyboard.press('Escape');
  await expect(page.locator('.swal2-popup')).toContainText('Leave without saving?');
  await page.getByRole('button', { name: 'Stay' }).click();
  await expect(page.locator('#ee-comment')).toHaveValue('typed, not saved');
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).first().click();
  await page.getByRole('button', { name: 'Leave without saving' }).click();
  await expect(page.locator('#ee-comment')).toHaveCount(0);
  expect((await a.get(`/Events/${e.eventsId}`)).comment).toBe('before');
  // the page behind is usable and named again once both the prompt and the dialog have gone (nothing left aria-hidden)
  await expect(page.getByRole('button', { name: 'Account menu' })).toBeVisible();
  await page.goto('/#/dashboard');
  await expect(page.getByRole('button', { name: 'Account menu' })).toBeVisible();
});

test('a settings page and a plain dialog ask before throwing away what was typed', async ({ page }) => {
  await signInQuick(page);

  // settings page (route guard): typed, then the menu
  await page.goto('/#/settings/assistant');
  await page.locator('#astNote').fill(`E2E unsaved note ${unique()}`);
  await page.locator('.ui-nav a', { hasText: 'Dashboard' }).click();
  await expect(page.locator('.swal2-popup')).toContainText('Leave without saving?');
  await page.getByRole('button', { name: 'Stay' }).click();
  await expect(page).toHaveURL(/settings\/assistant/);
  await page.locator('.ui-nav a', { hasText: 'Dashboard' }).click();
  await page.getByRole('button', { name: 'Leave without saving' }).click();
  await expect(page).toHaveURL(/#\/dashboard/);

  // a dialog with no dirty state of its own (watchInputs): opened and closed untouched, then typed into
  await page.goto('/#/settings/rate-card');
  await page.getByRole('button', { name: '+ Add item' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#rcName'), 'untouched: closes at once').toHaveCount(0);
  await page.getByRole('button', { name: '+ Add item' }).click();
  await page.locator('#rcName').fill('E2E half typed item');
  await page.keyboard.press('Escape');
  await expect(page.locator('.swal2-popup')).toContainText('Leave without saving?');
  await page.getByRole('button', { name: 'Leave without saving' }).click();
  await expect(page.locator('#rcName')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Account menu' }), 'the page is usable again').toBeVisible();
});

test('the event operations page asks before leaving with an unsaved run of show', async ({ page }) => {
  const id = await confirmed(`E2E Leave Ops ${unique()}`, 250 + (unique() % 30));
  await signInQuick(page);
  await page.goto(`/#/operations/event/${id}`);
  await page.getByRole('button', { name: '+ Add a line' }).click();
  await page.locator('.ui-nav a', { hasText: 'Day Operations' }).click();
  await expect(page.locator('.swal2-popup')).toContainText('Leave without saving?');
  await page.getByRole('button', { name: 'Stay' }).click();
  await expect(page).toHaveURL(new RegExp(`#/operations/event/${id}`));
  await page.locator('.ui-nav a', { hasText: 'Day Operations' }).click();
  await page.getByRole('button', { name: 'Leave without saving' }).click();
  await expect(page).toHaveURL(/#\/operations$/);
});
