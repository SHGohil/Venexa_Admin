import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'fs';
import { api, bookFree, iso, signInQuick, PASSWORD } from './helpers';

// UI-32, UI-37 and UI-40 (24 Dec 2026): a label on every box in a question, the cursor where the next step is, one word for a thing.

const a = api();
let counter = 0;
const unique = (): number => (Date.now() % 100000) * 10 + (counter++ % 10);
const LINE = { description: 'Hall rent', quantity: 1, unitPrice: 100000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' };

const booking = (status: number, over: Record<string, unknown> = {}): Promise<any> => bookFree(a, {
  eventDate: `${iso(200)}T00:00:00`, personName: 'E2E Exec', guestName: `E2E Words ${unique()}`, phonenumber: `94${String(unique()).padStart(8, '0')}`,
  venueIds: '4', eventTypeId: 1, eventTimeIds: '2', eventStatusId: status, eventFoodtypeId: 1, comment: 'e2e', guestCount: 80, ...over,
});

async function sentQuote(eventsId: number): Promise<number> {
  await a.post('/Settings/business', { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });
  const q = await a.post('/Quotes', { eventsId, lines: [LINE] });
  await a.post(`/Quotes/${q.quoteId}/send`);
  return q.quoteId;
}

/** The question on screen has a box with a visible label of its own; then it is closed, and the button that asked it has the cursor again. */
async function labelled(page: Page, open: Locator, label: string): Promise<void> {
  await open.click();
  await expect(page.locator('.swal2-popup').getByLabel(label, { exact: true })).toBeFocused();
  await expect(page.locator('.swal2-input-label')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.swal2-popup')).toHaveCount(0);
  await expect(open).toBeFocused();
}

test('every question that asks for words has a label above its box (UI-32)', async ({ page }) => {
  const { eventsId } = await booking(2);
  const quoteId = await sentQuote(eventsId);
  await a.post(`/Quotes/${quoteId}/accept`);
  const invoice = await a.post('/Invoices', { quoteId });
  const modes: any[] = await a.get('/PaymentModes');
  await a.post('/Payments', { eventsId, paymentModeId: modes.find(m => m.isActive).paymentModeId, amount: 5000 });
  await a.post('/Agreements', { eventsId });
  await a.post(`/Agreements/${(await a.get(`/Agreements?eventId=${eventsId}`))[0].agreementId}/send`);

  await signInQuick(page);
  await page.goto(`/#/invoices/${invoice.invoiceId}`);
  await labelled(page, page.getByRole('button', { name: 'Cancel invoice' }), 'Reason for cancelling');

  await page.goto(`/#/payments/event/${eventsId}`);
  await labelled(page, page.getByRole('button', { name: /^Reverse/ }).first(), 'Reason for reversing');
  await labelled(page, page.getByRole('button', { name: 'Void', exact: true }), 'Reason for voiding');
  await labelled(page, page.getByRole('button', { name: 'Paper copy signed' }), 'Name of the person who signed');

  // the first issue asks for nothing; the next one says what changed
  await page.goto(`/#/function-sheets/event/${eventsId}`);
  await page.getByLabel('Layout notes').fill('Stage at the far end');
  await page.getByRole('button', { name: /^Issue/ }).first().click();
  await expect(page.locator('.swal2-popup')).toBeVisible();
  await expect(page.locator('.swal2-popup').getByRole('textbox')).toHaveCount(0);
  await page.locator('.swal2-confirm').click();
  await expect(page.locator('.swal2-popup')).toHaveCount(0);
  await labelled(page, page.getByRole('button', { name: /^Issue/ }).first(), 'What changed');
});

test.describe('the cursor goes to the next step (UI-37)', () => {
  test('on the sign-in page', async ({ page }) => {
    const user = `e2e_cursor_${unique()}`;
    await a.post('/Users', { userName: user, password: PASSWORD, email: `${user}@tests.invalid`, roleId: 2 });
    await page.goto('/#/auth/login');
    await page.getByLabel('Username or email').fill(user);
    await page.getByLabel('Password', { exact: true }).fill('not the one');

    // pressed, the button keeps the cursor while the server answers: a button that is switched off loses it
    let answer = (): void => undefined;
    const asked = new Promise<void>(resolve => { answer = resolve; });
    await page.route('**/api/Login', async route => { await asked; await route.continue(); });
    const signIn = page.locator('.lg-submit');
    await signIn.click();
    await expect(signIn).toHaveText(/Signing in/);
    await expect(signIn).toBeFocused();
    await expect(signIn).toHaveAttribute('aria-disabled', 'true');
    answer();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByLabel('Password', { exact: true })).toBeFocused();
    await page.keyboard.type('x');
    await expect(page.getByLabel('Password', { exact: true }), 'what was typed is replaced').toHaveValue('x');

    await page.getByRole('button', { name: 'Forgot password?' }).click();
    await expect(page.locator('#resetLogin')).toBeFocused();
    await page.getByRole('button', { name: 'Send me a code' }).click();
    await expect(page.locator('#resetCode')).toBeFocused();
    await page.locator('#resetCode').fill('000000');
    await page.locator('#newPassword').fill('a long phrase 77');
    await page.locator('#confirmPassword').fill('a long phrase 78');
    await page.getByRole('button', { name: 'Set new password' }).click();
    await expect(page.locator('#confirmPassword'), 'the two are not the same').toBeFocused();
    await page.locator('#confirmPassword').fill('a long phrase 77');
    await page.getByRole('button', { name: 'Set new password' }).click();
    await expect(page.locator('#resetCode'), 'a wrong code').toBeFocused();
    await page.getByRole('button', { name: 'Back to sign in' }).click();
    await expect(page.getByLabel('Password', { exact: true })).toBeFocused();
  });

  test('on the customer\'s page', async ({ page }) => {
    await a.post('/Settings/portal', { enabled: true, advancePercent: 25 });
    const { eventsId } = await booking(1);
    await sentQuote(eventsId);
    const link = await a.post('/PortalLinks', { eventsId, days: 30 });
    await page.goto(`/#/portal/${link.token}`);

    const ask = page.getByRole('button', { name: 'Ask for changes' });
    const decline = page.getByRole('button', { name: 'Decline this quote' });
    for (const button of [ask, decline]) {
      await button.click();
      await expect(page.locator('#ptRespondMessage')).toBeFocused();
      await page.getByRole('button', { name: 'Back', exact: true }).click();
      await expect(button).toBeFocused();
    }

    await ask.click();
    await page.keyboard.type('Fewer guests');
    await page.locator('#ptRespondName').fill('Asha Rao');
    await page.getByRole('button', { name: 'Send to the venue' }).click();
    await expect(page.getByText('You asked for changes on')).toBeFocused();

    await page.locator('#ptAcceptName').fill('Asha Rao');
    await page.locator('#ptAcceptForm').getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Accept quote' }).click();
    await expect(page.getByText('Accepted by Asha Rao')).toBeFocused();
  });
});

test.describe('one name for one thing (UI-40)', () => {
  test('a page has the same name in the menu, in its heading and in the browser tab', async ({ page, context }) => {
    await signInQuick(page);
    const menu = [...readFileSync('src/app/shared/services/nav.service.ts', 'utf8').matchAll(/\{ path: "([^"]+)", title: "([^"]+)"/g)].map(m => ({ path: m[1], title: m[2] }));
    expect(menu.length).toBeGreaterThan(40);
    const left = [...menu];
    const wrong: string[] = [];
    await Promise.all([page, ...await Promise.all([1, 2, 3].map(() => context.newPage()))].map(async p => {
      for (let next = left.shift(); next; next = left.shift()) {
        const { path, title } = next;
        await p.goto(`/#${path}`);
        const heading = p.locator('main h1').first();
        await expect(heading, path).toBeVisible();
        // the Dashboard greets the person instead
        if (path !== '/dashboard') { await expect(heading, path).toHaveText(title).catch(async () => wrong.push(`${title}: heading "${await heading.innerText()}"`)); }
        if (await p.title() !== `${title} · TithiBook`) { wrong.push(`${title}: tab "${await p.title()}"`); }
      }
    }));
    expect(wrong).toEqual([]);
  });

  test('the Access log says what happened in a sentence, never "payment payment" or "user user"', async ({ page }) => {
    const { eventsId } = await booking(2);
    const quoteId = await sentQuote(eventsId);
    await a.post(`/Quotes/${quoteId}/accept`);
    const modes: any[] = await a.get('/PaymentModes');
    await a.post('/Payments', { eventsId, paymentModeId: modes.find(m => m.isActive).paymentModeId, amount: 5000 });
    await signInQuick(page);
    await page.goto('/#/settings/audit');
    await expect(page.locator('td[data-label="What happened"]', { hasText: `recorded a payment on booking ${eventsId}.` })).toBeVisible();
    await expect(page.locator('td[data-label="What happened"]', { hasText: `marked quote ${quoteId} as sent.` })).toBeVisible();
    // the whole log so far: no word twice, and nothing left in the server's own names ("event:12", "portal link created")
    await page.getByLabel('Rows per page').selectOption('100');
    await expect(page.locator('.ui-skeleton')).toHaveCount(0);
    const said = await page.locator('td[data-label="What happened"]').allInnerTexts();
    expect(said.length).toBeGreaterThan(20);
    expect(said.filter(text => /\b(\w+) \1\b|:|\{\}/i.test(text))).toEqual([]);

    // on a phone the dot stands in the first line of its sentence, not on a line of its own above it
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.locator('td[data-label="What happened"]').first().evaluate(td => {
      const dot = td.querySelector('.al-dot')!;
      const words = document.createRange();
      words.selectNodeContents(dot.nextSibling!);
      const line = words.getClientRects()[0], spot = dot.getBoundingClientRect();
      return spot.top >= line.top && spot.bottom <= line.bottom;
    })).toBe(true);
  });

  test('a confirmed booking is "Confirmed" on the function sheet, on Event operations and in the edit window', async ({ page }) => {
    const { eventsId } = await booking(2);
    await signInQuick(page);
    await page.goto(`/#/operations/event/${eventsId}`);
    await expect(page.locator('.ui-badge', { hasText: /^Confirm/ })).toHaveText('Confirmed');
    await page.goto(`/#/function-sheets/event/${eventsId}`);
    await expect(page.locator('.fe-facts')).toContainText('Confirmed');
    await page.goto(`/#/bookings/${eventsId}`);
    await page.getByRole('button', { name: /^Edit/ }).first().click();
    await expect(page.getByLabel('Event status').locator('option', { hasText: 'Confirm' })).toHaveText('Confirmed');
  });

  test('a phone number that is wrong is not called missing', async ({ page }) => {
    await signInQuick(page);
    await page.goto('/#/daily-query');
    const note = page.locator('.aq-missing');
    await page.getByRole('button', { name: /^Save/ }).first().click();
    await expect(note).toContainText('Please add phone number,');
    await page.locator('#phonenumber').fill('12345');
    await page.getByRole('button', { name: /^Save/ }).first().click();
    await expect(note).toContainText('Please add a phone number of 7 to 15 digits,');
  });

  test('an import with one row says "1 row", and an empty file is called empty', async ({ page }) => {
    await signInQuick(page);
    await page.goto('/#/settings/import');
    const check = async (text: string): Promise<void> => {
      await page.locator('#imFile').setInputFiles({ name: 'people.csv', mimeType: 'text/csv', buffer: Buffer.from(text) });
      await page.getByRole('button', { name: 'Check the file' }).click();
    };
    await check('Name,Phone\nE2E One Row,12');
    await expect(page.locator('.im-bad')).toContainText('1 problem to fix in 1 row. Nothing was saved.');
    await check('');
    await expect(page.getByText('The file is empty.')).toBeVisible();
  });
});
