import { test, expect } from '@playwright/test';
import { API, PASSWORD, api, iso, signInQuick, watch, bookFree } from './helpers';

// The screens for who owns a booking, cancelling one, a forgotten password and switching a person off (backlog T07/T13/T09/T14
// follow-up). The API prepares the data and checks the result; everything in between is done on the screens.

const a = api();
let counter = 0;
const unique = (): number => (Date.now() % 100000) * 10 + (counter++ % 10);
const ADMIN_ID = Number(process.env.E2E_ADMIN_ID ?? 29);

/** A new Admin account with a unique name; returns its id and name. */
async function person(prefix: string): Promise<{ userId: number; userName: string }> {
  const userName = `${prefix}_${unique()}`;
  const made = await a.post('/Users', { userName, password: PASSWORD, email: `${userName}@tests.invalid`, roleId: 1 });
  return { userId: made.userId, userName };
}

/** An Open booking `day` days ahead; returns its id. */
async function booking(guest: string, day: number, venue: string, slot: string, extra: Record<string, unknown> = {}): Promise<number> {
  const e = await bookFree(a, {
    eventDate: `${iso(day)}T00:00:00`, eventEndDate: `${iso(day)}T00:00:00`, personName: 'E2E Exec', guestName: guest, phonenumber: `93${String(unique()).padStart(8, '0')}`,
    venueIds: venue, eventTypeId: 1, eventTimeIds: slot, eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 90, ...extra,
  }, { keepDay: true });
  return e.eventsId;
}

async function signInStatus(userName: string): Promise<number> {
  const r = await fetch(`${API}/Login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: userName, password: PASSWORD }) });
  return r.status;
}

test.describe('forgot password', () => {
  test('asks for a code without saying whether the account exists, and a wrong code is refused on the form', async ({ page }) => {
    const problems = watch(page, [/400 .*\/Login\/reset/]);
    await page.goto('/#/auth/login');
    await page.getByRole('button', { name: 'Forgot password?' }).click();

    await page.getByRole('button', { name: 'Send me a code' }).click();
    await expect(page.locator('.login-notice-err'), 'nothing typed').toContainText('username or email');

    await page.locator('#resetLogin').fill(`nobody_${unique()}`);
    await page.getByRole('button', { name: 'Send me a code' }).click();
    await expect(page.locator('.login-notice')).toContainText('If that account exists');
    await expect(page.locator('#resetCode'), 'the code form follows, whether or not the account exists').toBeVisible();

    await page.locator('#resetCode').fill('000000');
    await page.locator('#newPassword').fill('Another#Pass123');
    await page.locator('#confirmPassword').fill('Different#Pass123');
    await expect(page.locator('body')).toContainText('The two passwords are not the same');
    await page.locator('#confirmPassword').fill('Another#Pass123');
    await page.getByRole('button', { name: 'Set new password' }).click();
    await expect(page.locator('.login-notice-err')).toBeVisible();
    await expect(page.locator('.swal2-popup'), 'the refusal is on the form, not a pop-up').toHaveCount(0);

    await page.getByRole('button', { name: 'Back to sign in' }).click();
    await expect(page.locator('#email')).toBeVisible();
    expect(problems.failed).toEqual([]);
    expect(problems.errors).toEqual([]);
  });
});

test.describe('people who leave', () => {
  test('floor staff hand their work to other floor staff, and a line left on an old event stays behind', async ({ page }) => {
    const floor = (await a.get('/Roles/templates')).find((t: any) => t.key === 'floor-staff');
    const n = unique();
    const role = await a.post('/Roles', { roleName: `E2E Floor ${n}`, description: 'e2e', permissions: floor.permissions });
    const staff = async (name: string): Promise<{ userId: number; userName: string }> => {
      const userName = `${name}_${n}`;
      return { userId: (await a.post('/Users', { userName, password: PASSWORD, email: `${userName}@tests.invalid`, roleId: role.rolesId })).userId, userName };
    };
    const [leaver, other] = [await staff('e2e_floor_a'), await staff('e2e_floor_b')];
    const line = async (day: number, slot: string) => {
      const id = await booking(`E2E Floor Guest ${unique()}`, day, '6', slot, { eventStatusId: 2 });
      await a.put(`/Operations/event/${id}/run-of-show`, [{ day: `${iso(day)}T00:00:00`, startTime: '09:00', endTime: '10:00', title: 'Lay the tables', ownerUserId: leaver.userId }]);
    };
    await line(253, '2');
    await line(-20, '2');

    await signInQuick(page);
    const problems = watch(page);
    await page.goto('/#/settings/users');
    await page.getByLabel('Search users').fill(leaver.userName);
    const row = page.locator('tbody tr', { hasText: leaver.userName });
    await row.getByRole('button', { name: 'Options' }).click();
    await page.getByRole('menuitem', { name: 'Hand over work…' }).click();
    await expect(page.locator('#handoverNeeds')).toHaveText('Only people who can see Day operations are listed.');
    const target = (await page.locator('#handoverTo option', { hasText: other.userName }).innerText()).trim();
    await page.locator('#handoverTo').selectOption({ label: target });
    await page.getByRole('button', { name: 'Hand over', exact: true }).click();
    await expect(page.locator('.toast-item', { hasText: `1 run-of-show line moved to ${other.userName}.` })).toBeVisible();

    await row.getByRole('button', { name: 'Options' }).click();
    await page.getByRole('menuitem', { name: 'Switch off…' }).click();
    await page.locator('.swal2-confirm').click();
    await expect(row.locator('.users-off')).toBeVisible();   // the old line does not stop it
    expect(problems.failed).toEqual([]);
  });

  test('their bookings are handed over, then they are switched off and on again from the Users screen', async ({ page }) => {
    const leaver = await person('e2e_leaver');
    const guest = `E2E Leaver Guest ${unique()}`;
    const id = await booking(guest, 250, '6', '1', { ownerUserId: leaver.userId });
    expect((await a.get(`/Events/${id}`)).ownerUserId).toBe(leaver.userId);

    await signInQuick(page);
    const problems = watch(page);
    await page.goto('/#/settings/users');
    await page.getByLabel('Search users').fill(leaver.userName);
    const row = page.locator('tbody tr', { hasText: leaver.userName });
    await expect(row).toHaveCount(1);

    // hand over: their open bookings (and any open follow-ups, tasks and run-of-show lines) go to someone else
    await row.getByRole('button', { name: 'Options' }).click();
    await page.getByRole('menuitem', { name: 'Hand over work…' }).click();
    await expect(page.getByRole('button', { name: 'Hand over', exact: true })).toBeDisabled();
    const target = (await page.locator('#handoverTo option', { hasText: /^\s*e2e_admin \(/ }).innerText()).trim();
    await page.locator('#handoverTo').selectOption({ label: target });
    await page.getByRole('button', { name: 'Hand over', exact: true }).click();
    await expect(page.locator('#handoverTo'), 'the dialog closes').toHaveCount(0);
    const admins: { userId: number; userName: string }[] = await a.get('/Users');
    const e2eAdmin = admins.find(u => u.userName === 'e2e_admin')!;
    await expect.poll(async () => (await a.get(`/Events/${id}`)).ownerUserId).toBe(e2eAdmin.userId);

    // switch off: they cannot sign in, and the list says so
    expect(await signInStatus(leaver.userName)).toBe(200);
    await row.getByRole('button', { name: 'Options' }).click();
    await page.getByRole('menuitem', { name: 'Switch off…' }).click();
    await page.locator('.swal2-confirm').click();
    await expect(row.locator('.users-off')).toBeVisible();
    expect(await signInStatus(leaver.userName), 'a switched-off person cannot sign in').not.toBe(200);

    // and back on
    await row.getByRole('button', { name: 'Options' }).click();
    await page.getByRole('menuitem', { name: 'Switch on' }).click();
    await expect(row.locator('.users-off')).toHaveCount(0);
    expect(await signInStatus(leaver.userName)).toBe(200);
    expect(problems.failed).toEqual([]);
    expect(problems.errors).toEqual([]);
  });
});

test.describe('who owns a booking', () => {
  test('Daily Query can give a new enquiry to someone else', async ({ page }) => {
    const seller = await person('e2e_seller');
    await signInQuick(page);
    const problems = watch(page, [/404 .*\/Customers\/by-phone\//]);
    await page.goto('/#/daily-query');
    const guest = `E2E Owner Guest ${unique()}`;

    await page.locator('#ownerUserId').selectOption({ label: seller.userName });
    await expect(page.locator('#personName'), 'an empty executive name is filled from the owner').toHaveValue(seller.userName);
    await page.locator('#guestName').fill(guest);
    await page.locator('#phonenumber').fill(`9444${String(unique()).padStart(6, '0').slice(-6)}`);
    await page.locator('#eventDate').fill(iso(260));
    await page.locator('#eventTypeId').selectOption({ index: 1 });
    for (const id of ['#eventTimeIds', '#venueIds']) {
      await page.locator(id).click();
      await page.locator('.ng-option').first().click();
      await page.keyboard.press('Escape');
    }
    await page.getByRole('button', { name: 'Save enquiry' }).click();

    let found: { eventsId: number }[] = [];
    await expect.poll(async () => (found = await a.get(`/Assist/find?term=${encodeURIComponent(guest)}`)).length, { timeout: 15_000 }).toBeGreaterThan(0);
    expect((await a.get(`/Events/${found[0].eventsId}`)).ownerUserId).toBe(seller.userId);
    expect(problems.failed).toEqual([]);
  });

  test('the edit dialog shows the owner and changes it', async ({ page }) => {
    const seller = await person('e2e_newowner');
    const guest = `E2E Change Owner ${unique()}`;
    const id = await booking(guest, 0, '7', '2');   // today, so the Daily Report lists it

    await signInQuick(page);
    const problems = watch(page);
    await page.goto('/#/daily-report');
    await page.locator('#drSearch').fill(guest);   // the list draws 50 rows at a time: find it as a person would
    await page.locator('tr.bk-row', { hasText: guest }).click();
    const me = ((await a.get('/Users')) as { userId: number; userName: string }[]).find(u => u.userId === ADMIN_ID)!;
    await expect(page.locator('.ee-owner')).toContainText(me.userName);           // whoever makes a booking owns it
    await page.locator('#ee-newOwner').selectOption({ label: seller.userName });
    await page.getByRole('button', { name: 'Change owner' }).click();
    await expect(page.locator('#ee-newOwner'), 'the dialog closes').toHaveCount(0);

    expect((await a.get(`/Events/${id}`)).ownerUserId).toBe(seller.userId);
    expect(problems.failed).toEqual([]);
  });
});

test.describe('cancelling a booking', () => {
  test('the policy is set on its page, a booking is cancelled from its money page with a refund, and the report lists it', async ({ page }) => {
    await signInQuick(page);
    const problems = watch(page);

    // the policy (an earlier run on the same database may have saved one, which hides "Start from 90 days": start from none)
    await a.post('/Cancellations/policy', []);
    await page.goto('/#/settings/cancellation');
    await page.getByRole('button', { name: /Start from 90 days/ }).click();
    await expect(page.locator('[id^=csDays]')).toHaveCount(3);
    await page.getByRole('button', { name: 'Save policy' }).click();
    await expect(page.locator('.toast-item')).toContainText('cancellation policy is saved');
    expect((await a.get('/Cancellations/policy')).length).toBe(3);

    // a confirmed booking 45 to 60 days out (the policy keeps 50%), with an accepted quote of 1,18,000 and 20,000 paid
    await a.post('/Settings/business', { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });
    const guest = `E2E Cancel Guest ${unique()}`;
    const id = await booking(guest, 45 + (unique() % 15), '8', '3', { eventStatusId: 2 });
    const q = await a.post('/Quotes', { eventsId: id, lines: [{ description: 'Hall rent', quantity: 1, unitPrice: 100000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' }] });
    await a.post(`/Quotes/${q.quoteId}/send`);
    await a.post(`/Quotes/${q.quoteId}/accept`);
    const modes: { paymentModeId: number }[] = await a.get('/PaymentModes');
    await a.post('/Payments', { eventsId: id, amount: 20000, paymentModeId: modes[0].paymentModeId, reference: 'E2E ADV' });

    await page.goto(`/#/payments/event/${id}`);
    await page.getByRole('button', { name: 'Cancel booking…' }).click();
    await expect(page.locator('.cb-figures')).toContainText('59,000.00');           // 50% of 1,18,000
    await expect(page.locator('body')).toContainText('The policy says 50%');
    await expect(page.locator('#cbRefund'), 'nothing to refund at 50%').toHaveCount(0);

    // the venue keeps less than the policy says, so part of the advance goes back
    await page.locator('#cbPercent').fill('10');
    await page.locator('#cbPercent').dispatchEvent('change');
    await expect(page.locator('.cb-figures')).toContainText('11,800.00');
    await expect(page.locator('.cb-figures')).toContainText('8,200.00');
    await expect(page.locator('body')).toContainText('both are recorded');

    await page.getByRole('button', { name: 'Cancel the booking' }).click();
    await expect(page.locator('.ui-modal-body .ui-err'), 'a reason is needed').toBeVisible();
    await page.locator('#cbReason').fill('Family emergency');
    await page.locator('#cbRefund').selectOption({ index: 1 });
    await page.getByRole('button', { name: 'Cancel the booking' }).click();
    await expect(page.locator('.cb-done')).toContainText('Family emergency');
    await expect(page.locator('.cb-done')).toContainText('the policy said 50%');
    await expect(page.locator('.cb-done')).toContainText('recorded');

    const record = await a.get(`/Cancellations/event/${id}`);
    expect(record.chargePercent).toBe(10);
    expect(record.refundDue).toBe(8200);
    expect(record.refundPaymentId).toBeTruthy();

    // the report
    await page.goto('/#/cancellations');
    const row = page.locator('tbody tr', { hasText: guest });
    await expect(row).toContainText('Family emergency');
    await expect(row).toContainText('8,200');
    await expect(row).toContainText('Recorded');
    await row.getByRole('link', { name: 'Money' }).click();
    await expect(page).toHaveURL(new RegExp(`payments/event/${id}`));
    expect(problems.failed).toEqual([]);
    expect(problems.errors).toEqual([]);
  });
});

test.describe('locked out after wrong passwords (LOGIN-04)', () => {
  test('the Users list says until when, and Unlock lets them sign in at once', async ({ page }) => {
    const locked = await person('e2e_locked');
    const wrong = () => fetch(`${API}/Login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: locked.userName, password: `${PASSWORD}x` }) });
    for (let i = 0; i < 5; i++) { await wrong(); }
    expect(await signInStatus(locked.userName), 'the right password is refused too').toBe(400);

    await signInQuick(page);
    const problems = watch(page);
    await page.goto('/#/settings/users');
    await page.getByLabel('Search users').fill(locked.userName);
    const row = page.locator('tbody tr', { hasText: locked.userName });
    await expect(row.locator('.users-locked')).toHaveText(/^Locked until \d{1,2}:\d\d [AP]M$/i);
    await row.getByRole('button', { name: 'Options' }).click();
    await page.getByRole('menuitem', { name: 'Unlock' }).click();
    await expect(page.locator('body')).toContainText(`${locked.userName} can try to sign in again now.`);
    await expect(row.locator('.users-locked')).toHaveCount(0);
    expect(await signInStatus(locked.userName)).toBe(200);

    await row.getByRole('button', { name: 'Options' }).click();
    await expect(page.getByRole('menuitem', { name: 'Edit' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Unlock' }), 'only for someone locked').toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.goto('/#/settings/audit');
    await expect(page.locator('body')).toContainText(new RegExp(`unlocked (${locked.userName}|user ${locked.userId})`));
    expect(problems.failed).toEqual([]);
    expect(problems.errors).toEqual([]);
  });
});
