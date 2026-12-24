import { test, expect, Browser } from '@playwright/test';
import { PASSWORD, adminToken, api, bookFree, iso, signIn, signInQuick, watch } from './helpers';

// The main journeys, driven through the screens the way a person would, with the API only used to prepare data and to check the result.
// Every record these make carries "E2E" in its name so it is easy to find and remove.

const a = api();
let counter = 0;
const unique = (): number => Date.now() % 100000 * 10 + (counter++ % 10);

const BUSINESS = { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' };

async function newEvent(opts: { guest: string; day: number; status?: number; slot?: string; venue?: string }): Promise<number> {
  const n = unique();
  const e = await bookFree(a, {
    eventDate: `${iso(opts.day)}T00:00:00`, eventEndDate: `${iso(opts.day)}T00:00:00`, personName: 'E2E Exec', guestName: opts.guest, phonenumber: `95${String(n).padStart(8, '0')}`,
    venueIds: opts.venue ?? '1', eventTypeId: 1, eventTimeIds: opts.slot ?? '4', eventStatusId: opts.status ?? 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 120,
  }, { keepDay: true });
  return e.eventsId;
}

/** A quote of 118,000 (100,000 + 18% GST) on the event; returns the quote id. */
async function quoteFor(eventId: number, upTo: 'sent' | 'accepted' | 'invoiced' = 'sent'): Promise<{ quoteId: number; invoiceId?: number }> {
  await a.post('/Settings/business', BUSINESS);
  const q = await a.post('/Quotes', { eventsId: eventId, lines: [{ description: 'Hall rent', quantity: 1, unitPrice: 100000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' }] });
  await a.post(`/Quotes/${q.quoteId}/send`);
  if (upTo === 'sent') return { quoteId: q.quoteId };
  await a.post(`/Quotes/${q.quoteId}/accept`);
  if (upTo === 'accepted') return { quoteId: q.quoteId };
  const inv = await a.post('/Invoices', { quoteId: q.quoteId });
  return { quoteId: q.quoteId, invoiceId: inv.invoiceId };
}

test.describe('signing in', () => {
  test('a wrong password is refused with a message, the right one opens the app', async ({ page }) => {
    await page.goto('/#/auth/login');
    await page.locator('#email').fill('e2e_admin');
    await page.locator('#password').fill('not-the-password');
    await page.locator('button[type=submit]').click();
    // R-41: said on the card, not in a pop-up. The API words it (review S6): the same text for an unknown name, a wrong password
    // and a locked account, naming the lockout rule.
    await expect(page.locator('.lg-signin-err')).toContainText('Sign-in failed: check your user name and password.');
    await expect(page.locator('.swal2-popup')).toHaveCount(0);
    await expect(page).toHaveURL(/auth\/login/);

    await signIn(page, 'e2e_admin');
    await expect(page.locator('body')).toContainText(/Dashboard/i);
  });

  test('the session renews itself from an HttpOnly cookie, with no refresh token anywhere a script can read', async ({ page, context }) => {
    await signIn(page, 'e2e_admin');
    await expect(page.locator('body')).toContainText(/Dashboard/i);

    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('user') ?? '{}'));
    expect(stored.refreshToken, 'no refresh token in localStorage').toBeUndefined();
    const cookie = (await context.cookies()).find(c => c.name === 'venexa_rt');
    expect(cookie?.httpOnly, 'the refresh token is an HttpOnly cookie').toBe(true);
    expect(await page.evaluate(() => document.cookie), 'page scripts cannot see it').not.toContain('venexa_rt');

    // The access token goes bad, as it does after 30 minutes: the next screen renews it from the cookie instead of signing out.
    const broken = stored.token.slice(0, -4) + (stored.token.endsWith('AAAA') ? 'BBBB' : 'AAAA');
    await page.evaluate(t => { const u = JSON.parse(localStorage.getItem('user')!); u.token = t; localStorage.setItem('user', JSON.stringify(u)); }, broken);
    await page.goto('/#/customers');
    await page.waitForLoadState('networkidle');
    // A hash change does not reload the app, so "network idle" can come before the screen's first call: wait for the renewal itself,
    // then check it neither signed out nor showed an error.
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('user') ?? '{}').token), { timeout: 15_000 }).not.toBe(broken);
    await page.waitForLoadState('networkidle');
    await expect(page).not.toHaveURL(/auth\/login/);
    await expect(page.locator('.swal2-popup'), 'no error pop-up while renewing').toHaveCount(0);
  });

  test('someone limited to the calendar sees only that, and a typed address cannot take them further', async ({ page }) => {
    await signIn(page, 'e2e_viewer');
    const menu = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
    expect(menu).toMatch(/Calendar/i);
    for (const hidden of ['Payments', 'Invoices', 'Customers', 'Roles', 'Accounts Export', 'Assistant']) expect(menu, `${hidden} is hidden`).not.toContain(hidden);

    for (const blocked of [/\/payments/, /settings\/roles/]) {
      await page.goto(`/#/${blocked === undefined ? '' : blocked.source.replace('\\/', '/')}`);
      await expect(page).not.toHaveURL(blocked, { timeout: 10_000 });   // sent back to what they may use
    }
    await page.waitForLoadState('networkidle');
    await expect(page.locator('.swal2-popup'), 'no "Not allowed" pop-up on their own home page').toHaveCount(0);
  });
});

test.describe('a new enquiry', () => {
  test('is saved from the Daily Query form and can be found again', async ({ page }) => {
    await signInQuick(page);
    // the form looks the phone number up as it is typed; "no such customer yet" is a normal 404 there
    const problems = watch(page, [/404 .*\/Customers\/by-phone\//]);
    await page.goto('/#/daily-query');
    const guest = `E2E Form Guest ${unique()}`;

    await page.locator('#personName').fill('E2E Exec');
    await page.locator('#guestName').fill(guest);
    await page.locator('#phonenumber').fill(`9555${String(unique()).padStart(6, '0').slice(-6)}`);
    await page.locator('#eventDate').fill(iso(220));
    await page.locator('#eventTypeId').selectOption({ index: 1 });
    for (const id of ['#eventTimeIds', '#venueIds']) {
      await page.locator(id).click();
      await page.locator('.ng-option').first().click();
      await page.keyboard.press('Escape');
    }
    await page.getByRole('button', { name: 'Save enquiry' }).click();

    await expect.poll(async () => (await a.get(`/Assist/find?term=${encodeURIComponent(guest)}`)).length, { timeout: 15_000 }).toBeGreaterThan(0);
    expect(problems.failed).toEqual([]);
  });
});

// ---- editing a booking: the one shared dialog (<app-editevent>) on the Daily Report and the Calendar (backlog T10) ----------

/** An Open booking from day `first` to day `last` (days from today); returns its id. */
async function booking(guest: string, first: number, last: number, venue: string, slot: string): Promise<number> {
  const n = unique();
  const e = await bookFree(a, {
    eventDate: `${iso(first)}T00:00:00`, eventEndDate: `${iso(last)}T00:00:00`, personName: 'E2E Exec', guestName: guest, phonenumber: `94${String(n).padStart(8, '0')}`,
    venueIds: venue, eventTypeId: 1, eventTimeIds: slot, eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 80,
  }, { keepDay: true });
  return e.eventsId;
}

/** The booking as an edit body, the way a colleague's screen would send it (no row version: the change simply applies). */
function editBody(e: any, changes: Record<string, unknown>): Record<string, unknown> {
  return {
    eventsId: e.eventsId, eventDate: e.eventDate, eventEndDate: e.eventEndDate, personName: e.personName, guestName: e.guestName, phonenumber: e.phonenumber,
    venueIds: e.venueIds, eventTypeId: e.eventType?.eventTypeId ?? 1, eventTimeIds: (e.eventTimeIdslist ?? []).map((t: any) => t.eventTimeId).join(','),
    eventStatusId: e.eventStatusId, eventFoodtypeId: e.eventFoodTypeId ?? 1, comment: e.comment, ...changes,
  };
}

test.describe('editing a booking', () => {
  test('the Daily Report keeps a multi-day booking\'s last day and saves the change', async ({ page }) => {
    await signInQuick(page);
    const problems = watch(page);
    const guest = `E2E MultiDay ${unique()}`;
    const id = await booking(guest, 230, 232, '2', '1');

    await page.goto('/#/daily-report');
    await page.locator('#drSearch').fill(guest);   // the list draws 50 rows at a time: find it as a person would
    await page.locator('tr.bk-row', { hasText: guest }).click();
    await expect(page.locator('#ee-eventEndDate'), 'the last day is shown').toHaveValue(iso(232));
    await page.locator('#ee-guestName').fill(`${guest} Renamed`);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.locator('#ee-guestName'), 'the dialog closes').toHaveCount(0);

    const saved = await a.get(`/Events/${id}`);
    expect(saved.guestName).toBe(`${guest} Renamed`);
    expect(String(saved.eventEndDate), 'it used to be cut to the first day').toContain(iso(232));
    expect(problems.failed).toEqual([]);
  });

  // GAP-01 (owner's decision D1, 22 Dec 2026): a confirmed booking's details can be corrected; dates, status, halls and slots stay locked.
  test('a confirmed booking is corrected from its page, with its dates, status, halls and slots locked, and its function sheet asks for reissue', async ({ page }) => {
    await signInQuick(page);
    const problems = watch(page);
    const guest = `E2E Confirmed ${unique()}`;
    const id = await newEvent({ guest, day: 240, status: 2, venue: '3', slot: '2' });
    await a.put(`/FunctionSheets/event/${id}`, { setupStyle: 'Banquet', counts: [{ meal: 'Dinner', guests: 120 }] });
    await a.post(`/FunctionSheets/event/${id}/issue`, {});

    await page.goto(`/#/bookings/${id}`);
    await page.getByRole('button', { name: 'Edit booking', exact: true }).click();
    await expect(page.locator('.ee-confirmed')).toContainText('dates, halls, slots and status are locked');
    for (const field of ['#ee-eventDate', '#ee-eventEndDate', '#ee-eventStatusId']) await expect(page.locator(field)).toBeDisabled();
    await expect(page.locator('ng-select[formcontrolname=venueIds]')).toHaveClass(/ng-select-disabled/);
    await expect(page.locator('ng-select[formcontrolname=eventTimeIds]')).toHaveClass(/ng-select-disabled/);
    await page.locator('#ee-guestCount').fill('300');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.locator('#ee-guestCount'), 'the dialog closes').toHaveCount(0);

    const saved = await a.get(`/Events/${id}`);
    expect(saved.guestCount).toBe(300);
    expect(saved.eventStatusId, 'still confirmed').toBe(2);
    expect((await a.get(`/EventHistory/by-event/${id}`)).map((h: any) => h.changeType)).toContain('Updated');
    expect((await a.get(`/FunctionSheets/event/${id}`)).state, 'the kitchen is told the numbers changed').toBe('Needs reissue');
    expect(problems.failed).toEqual([]);
  });

  test('a seller\'s correction of a confirmed booking goes for approval, and applies once it is approved', async ({ page, browser }) => {
    const guest = `E2E Confirmed Seller ${unique()}`;
    const id = await newEvent({ guest, day: 241, status: 2, venue: '3', slot: '3' });

    await signIn(page, 'e2e_seller');   // events.edit.request: their changes wait for approval
    const problems = watch(page);
    await page.goto(`/#/bookings/${id}`);
    await page.getByRole('button', { name: 'Request a change', exact: true }).click();
    await expect(page.locator('.ee-rule-approval')).toContainText('sent for approval');
    await expect(page.locator('#ee-eventStatusId')).toBeDisabled();
    await page.locator('#ee-guestCount').fill('250');
    await page.getByRole('button', { name: 'Send for approval' }).click();
    await expect(page.locator('.toast-item')).toContainText('Sent for approval');
    expect((await a.get(`/Events/${id}`)).guestCount, 'unchanged until it is approved').toBe(120);
    const request = (await a.get('/EventChangeRequests?status=pending')).pending.find((r: any) => r.eventsId === id);
    expect(request?.kind).toBe('Edit');
    expect(problems.failed).toEqual([]);

    const context = await browser.newContext();
    const admin = await context.newPage();
    await signInQuick(admin);
    await admin.goto('/#/settings/approvals');
    await admin.locator('tr.cr-row', { hasText: guest }).click();
    await admin.getByRole('dialog').getByRole('button', { name: 'Approve request' }).click();
    await expect(admin.locator('.toast-item', { hasText: 'Approved' })).toBeVisible();
    await context.close();
    expect((await a.get(`/Events/${id}`)).guestCount).toBe(250);
  });

  test('the edit dialog scrolls on a short screen, so the whole form and its buttons can be reached', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 600 });
    await signInQuick(page);
    const guest = `E2E Scroll ${unique()}`;
    await booking(guest, 236, 236, '2', '1');
    await page.goto('/#/daily-report');
    await page.locator('#drSearch').fill(guest);
    await page.locator('tr.bk-row', { hasText: guest }).click();
    const body = page.locator('cdk-dialog-container .ui-modal-body');
    await expect(page.locator('#ee-guestName')).toBeVisible();
    // the form is taller than the dialog: its body must scroll (it was cut off with no scroll bar, Phase 17 R-UI3)
    const box = await body.evaluate(el => ({ scroll: el.scrollHeight, client: el.clientHeight }));
    expect(box.scroll, 'the form is taller than the dialog here').toBeGreaterThan(box.client);
    await page.locator('#ee-comment').scrollIntoViewIfNeeded();
    await expect(page.locator('#ee-comment')).toBeInViewport();
    await expect(page.getByRole('button', { name: 'Save', exact: true }), 'Save stays on screen').toBeInViewport();
  });

  test('a save over a colleague\'s change is refused inside the dialog with the reason, and nothing typed is lost', async ({ page }) => {
    await signInQuick(page);
    const guest = `E2E Conflict ${unique()}`;
    const id = await booking(guest, 240, 240, '3', '2');

    await page.goto('/#/daily-report');
    await page.evaluate(() => ((window as any).__stillHere = true));
    await page.locator('#drSearch').fill(guest);   // the list draws 50 rows at a time: find it as a person would
    await page.locator('tr.bk-row', { hasText: guest }).click();
    await expect(page.locator('#ee-guestName')).toHaveValue(guest);

    // a colleague saves the same booking first
    await a.post(`/Events/${id}`, editBody(await a.get(`/Events/${id}`), { comment: 'changed by a colleague' }));

    await page.locator('#ee-comment').fill('my change');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.locator('.ee-error')).toContainText(/changed by someone else/i);
    await expect(page.locator('#ee-comment'), 'the dialog stays open with what was typed').toHaveValue('my change');
    expect(await page.evaluate(() => (window as any).__stillHere), 'no page reload (it used to say "Success" and reload)').toBe(true);
    await expect(page.locator('.toast-item'), 'no success message').toHaveCount(0);
    expect((await a.get(`/Events/${id}`)).comment).toBe('changed by a colleague');
  });

  test('the Calendar opens the same dialog, and a booking can be made a day longer', async ({ page }) => {
    await signInQuick(page);
    const problems = watch(page);
    // Today, in the month the calendar opens on, so the test needs no month navigation (that has its own test below).
    const offset = 0;
    const dayOfMonth = new Date().getDate();
    const guest = `E2E Calendar ${unique()}`;
    const id = await booking(guest, offset, offset, '4', '3');

    await page.goto('/#/calendar');
    await expect(page.locator('td.cal-cell').first()).toBeVisible({ timeout: 20_000 });
    await page.locator('td.cal-cell').nth(dayOfMonth - 1).click();   // the first venue's row, today's column
    await page.locator('article.cal-ev', { hasText: guest }).click();
    await expect(page.locator('#ee-eventEndDate')).toHaveValue(iso(offset));
    await page.locator('#ee-eventEndDate').fill(iso(offset + 1));
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.locator('#ee-eventEndDate'), 'the dialog closes').toHaveCount(0);

    expect(String((await a.get(`/Events/${id}`)).eventEndDate)).toContain(iso(offset + 1));
    expect(problems.failed).toEqual([]);
  });

  test('the Calendar month arrows cross into the next and previous year', async ({ page }) => {
    await signInQuick(page);
    const problems = watch(page);
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const now = new Date();
    const label = page.locator('.cal-month-label');
    await page.goto('/#/calendar');
    await expect(label).toHaveText(`${months[now.getMonth()]} ${now.getFullYear()}`, { timeout: 20_000 });

    // a whole year forward always passes a December (in December it used to do nothing at all)
    for (let i = 0; i < 12; i++) await page.getByRole('button', { name: 'Next month' }).click();
    await expect(label).toHaveText(`${months[now.getMonth()]} ${now.getFullYear() + 1}`);
    await expect(page.locator('.cal-year-select')).toHaveValue(String(now.getFullYear() + 1));
    await expect(page.locator('.ui-chip.ui-on')).toHaveText(months[now.getMonth()].slice(0, 3));   // the month chips follow the arrows

    // and back past this month's January into last year
    for (let i = 0; i < 13; i++) await page.getByRole('button', { name: 'Previous month' }).click();
    const back = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    await expect(label).toHaveText(`${months[back.getMonth()]} ${back.getFullYear()}`);
    await expect(page.locator('td.cal-cell').first()).toBeVisible();
    expect(problems.failed).toEqual([]);
    expect(problems.errors).toEqual([]);
  });

  test('Daily Query cannot be saved twice by a double click', async ({ page }) => {
    await signInQuick(page);
    await page.goto('/#/daily-query');
    const guest = `E2E Double ${unique()}`;
    await page.locator('#personName').fill('E2E Exec');
    await page.locator('#guestName').fill(guest);
    await page.locator('#phonenumber').fill(`9333${String(unique()).padStart(6, '0').slice(-6)}`);
    await page.locator('#eventDate').fill(iso(250));
    await page.locator('#eventEndDate').fill(iso(251));
    await page.locator('#eventTypeId').selectOption({ index: 1 });
    for (const id of ['#eventTimeIds', '#venueIds']) {
      await page.locator(id).click();
      await page.locator('.ng-option').first().click();
      await page.keyboard.press('Escape');
    }
    await page.getByRole('button', { name: 'Save enquiry' }).dblclick();

    await expect.poll(async () => (await a.get(`/Assist/find?term=${encodeURIComponent(guest)}`)).length, { timeout: 15_000 }).toBeGreaterThan(0);
    await page.waitForTimeout(1500);   // give a second request time to land, if one was sent
    const found = await a.get(`/Assist/find?term=${encodeURIComponent(guest)}`);
    expect(found.length, 'one enquiry, not two').toBe(1);
    expect(String((await a.get(`/Events/${found[0].eventsId}`)).eventEndDate), 'the last day was kept').toContain(iso(251));
  });
});

test.describe('money', () => {
  test('a payment is recorded through the dialog and the ledger moves', async ({ page }) => {
    const id = await newEvent({ guest: `E2E Pay Guest ${unique()}`, day: 230, slot: '1' });
    await quoteFor(id, 'invoiced');

    await signInQuick(page);
    const problems = watch(page);
    await page.goto(`/#/payments/event/${id}`);
    await expect(page.locator('body')).toContainText('1,18,000.00');

    await page.getByRole('button', { name: '+ Record payment' }).click();
    await page.locator('input[formControlName=amount]').fill('12000');
    await page.locator('select[formControlName=paymentModeId]').selectOption({ index: 1 });
    await page.locator('.ui-modal-foot').getByRole('button', { name: 'Save' }).click();

    await expect(page.locator('body')).toContainText('12,000.00');
    const ledger = await a.get(`/Payments/event/${id}`);
    expect(ledger.received).toBe(12000);
    expect(ledger.balance).toBe(106000);
    expect(problems.failed).toEqual([]);
  });

  test('the customer opens the private link on their own, accepts the quote and pays; the booking confirms itself', async ({ page, browser }: { page: any; browser: Browser }) => {
    await a.post('/Settings/portal', { enabled: true, advancePercent: 25 });
    const id = await newEvent({ guest: `E2E Portal Guest ${unique()}`, day: 240, slot: '2' });
    await quoteFor(id, 'sent');

    // staff make the link on the payments screen
    await signInQuick(page);
    await page.goto(`/#/payments/event/${id}`);
    await page.getByRole('button', { name: 'New link' }).click();
    const link: string = await page.locator('input[aria-label="Customer link"]').inputValue();
    expect(link).toContain('#/portal/');

    // the customer: a brand-new browser with nothing stored
    const customerContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const customer = await customerContext.newPage();
    const problems = watch(customer);
    await customer.goto(link);
    await expect(customer.locator('body')).toContainText('1,18,000.00');

    await customer.locator('input[name=acceptName]').fill('E2E Customer');
    await customer.locator('input[name=acceptAgree]').check();
    await customer.getByRole('button', { name: 'Accept quote' }).click();
    await expect(customer.locator('body')).toContainText('Accepted by E2E Customer');

    await customer.getByRole('button', { name: 'Pay now' }).click();
    await expect(customer.locator('body')).toContainText('Thank you, we have received', { timeout: 20_000 });
    await expect(customer.locator('body')).toContainText('29,500.00');

    const ledger = await a.get(`/Payments/event/${id}`);
    expect(ledger.received).toBe(29500);
    const event = await a.get(`/Events/${id}`);
    expect(event.eventStatusId, 'confirmed by the advance').toBe(2);
    expect(problems.failed).toEqual([]);
    await customerContext.close();

    // a switched-off link stops working for the customer
    const links = await a.get(`/PortalLinks?eventId=${id}`);
    await a.post(`/PortalLinks/${links[0].portalLinkId}/revoke`);
    const again = await (await browser.newContext()).newPage();
    await again.goto(link);
    await expect(again.locator('body')).toContainText('This page is not available');
  });
});

test.describe('the floor team', () => {
  test('ticks a task on the day view and it stays ticked', async ({ page }) => {
    const id = await newEvent({ guest: `E2E Floor Guest ${unique()}`, day: 0, slot: '3', status: 2 });
    const title = `E2E task ${unique()}`;
    await a.post(`/Operations/event/${id}/tasks`, { title, dueDate: iso(0), assigneeUserId: Number(process.env.E2E_ADMIN_ID ?? 29) });

    await signInQuick(page);
    await page.goto('/#/operations');
    const row = page.locator('.od-tasks li', { hasText: title });
    await expect(row).toBeVisible();
    await row.locator('.od-box').click();
    await expect(page.locator('.od-done', { hasText: title })).toBeVisible();

    const pack = await a.get(`/Operations/event/${id}`);
    expect(pack.tasks.find((t: any) => t.title === title).done).toBe(true);
    await page.reload();
    await expect(page.locator('.od-done', { hasText: title })).toBeVisible();
  });
});

test.describe('the assistant', () => {
  test('summarises an enquiry and turns a next step into a follow-up', async ({ page }) => {
    await a.post('/Settings/assist', { enabled: true });
    const guest = `E2E Assist ${unique()}`;
    const id = await newEvent({ guest, day: 20, slot: '4' });

    await signInQuick(page);
    const problems = watch(page);
    await page.goto('/#/assistant');
    await page.locator('#asFind').fill(guest);
    await page.locator('.as-choice', { hasText: guest }).click();
    await page.getByRole('button', { name: 'Summarise and suggest' }).click();
    await expect(page.locator('.as-summary')).toBeVisible();
    await page.getByRole('button', { name: 'Add as follow-up' }).first().click();
    await expect(page.getByRole('button', { name: 'Added' })).toBeVisible();

    const followUps = await a.get(`/FollowUps/event/${id}`);
    const history = await a.get(`/Assist/event/${id}/suggestions`);
    expect(history[0].status).toBe('Pending');
    expect(followUps.length).toBeGreaterThan(0);
    expect(problems.failed).toEqual([]);
  });
});

test.describe('the public enquiry page', () => {
  test('a visitor picks a venue, a free day and a time and sends an enquiry', async ({ browser }) => {
    const venues: { venueId: number }[] = await a.get('/Venues');
    await a.post('/Settings/public', { enabled: true, venueIds: venues.map(v => v.venueId), intro: 'E2E intro', alertPhones: '' });

    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    const problems = watch(page);
    await page.goto('/#/enquire');
    await expect(page.locator('body')).toContainText('E2E intro');

    if (await page.locator('.pe-venue').count()) await page.locator('.pe-venue').first().click();
    // look forward until a free day shows up
    for (let i = 0; i < 6 && !(await page.locator('.pe-day.pe-free').count()); i++) await page.getByRole('button', { name: 'Next month' }).click();
    await page.locator('.pe-day.pe-free').first().click();
    await page.locator('.pe-slot:not([disabled])').first().click();

    const guest = `E2E Visitor ${unique()}`;
    await page.locator('input[formControlName=name]').fill(guest);
    await page.locator('input[formControlName=phone]').fill('9444012345');
    await page.locator('#peConsent').check();
    await page.waitForTimeout(3000);   // the form ignores anything sent faster than a person could type (anti-bot)
    await page.getByRole('button', { name: 'Send enquiry' }).click();
    await expect(page.locator('body')).toContainText('we have your enquiry');
    await expect(page.getByRole('heading', { name: 'Thank you, we have your enquiry' }), 'the cursor (UI-37)').toBeFocused();

    expect((await a.get(`/Assist/find?term=${encodeURIComponent(guest)}`)).length).toBeGreaterThan(0);
    expect(problems.failed).toEqual([]);
    await context.close();
  });
});
