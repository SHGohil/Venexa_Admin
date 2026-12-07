import { test, expect, Page } from '@playwright/test';
import { api, bookFree, iso, signInQuick } from './helpers';

// Screenshots of the screens changed on 07 Dec 2026, for a person to look at (not a check).
// Run with E2E_SCREENS=1: `$env:E2E_SCREENS=1; powershell -File e2e-pw\run-e2e.ps1 -Filter screens`. Pictures: ui-review/2026-12-07/.
test.skip(!process.env.E2E_SCREENS, 'pictures for a person: set E2E_SCREENS=1 to take them');

const a = api();
let counter = 0;
const unique = (): number => (Date.now() % 100000) * 10 + (counter++ % 10);
// kept outside test-results, which every run empties
const shot = (page: Page, name: string) => page.screenshot({ path: `ui-review/2026-12-07/${name}.png`, fullPage: true });

async function booking(guest: string, day: number, status: number): Promise<number> {
  const e = await bookFree(a, {
    eventDate: `${iso(day)}T00:00:00`, eventEndDate: `${iso(day)}T00:00:00`, personName: 'E2E Exec', guestName: guest,
    phonenumber: `88${String(unique()).padStart(8, '0')}`, venueIds: '6', eventTypeId: 1, eventTimeIds: '3', eventStatusId: status, eventFoodtypeId: 1, comment: 'e2e', guestCount: 120,
  }, { keepDay: true });
  return e.eventsId;
}

test('screens changed on 07 Dec 2026', async ({ page, browser }) => {
  test.setTimeout(180_000);
  await a.post('/Settings/business', { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });
  await a.post('/Settings/portal', { enabled: true, advancePercent: 25 });

  // a quote the customer asked to change, with money and a credit note today
  const guest = `Screens Guest ${unique()}`;
  const id = await booking(guest, 210, 0);
  const q = await a.post('/Quotes', { eventsId: id, lines: [{ description: 'Hall rent', quantity: 1, unitPrice: 100000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' }] });
  await a.post(`/Quotes/${q.quoteId}/send`);
  const link = await a.post('/PortalLinks', { eventsId: id, days: 30 });
  await fetch(`${process.env.E2E_API_URL ?? 'http://localhost:5096/api'}/portal/${link.token}/quote/respond`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ quoteId: q.quoteId, kind: 'changes', name: 'Asha Rao', message: 'Can we drop the stage decor and add 20 more plates?' }),
  });

  // the customer page with "Not quite right?" open
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const customer = await ctx.newPage();
  await customer.goto(`/#/portal/${link.token}`);
  await expect(customer.locator('.pt-answer')).toBeVisible();
  await customer.getByRole('button', { name: 'Ask for changes' }).click();
  await shot(customer, '01-portal-ask-for-changes-phone');
  await ctx.close();

  await signInQuick(page);
  await page.goto('/#/quotes');
  await page.getByLabel('Search quotes').fill(q.number);
  await page.locator('.qt-row', { hasText: q.number }).first().click();
  await page.locator('.qt-history summary').click();
  await page.waitForTimeout(800);
  await shot(page, '02-staff-quote-answer-and-history');
  await page.keyboard.press('Escape');

  await a.post(`/Quotes/${q.quoteId}/accept`);
  const inv = await a.post('/Invoices', { quoteId: q.quoteId });
  const modes: { paymentModeId: number }[] = await a.get('/PaymentModes');
  await a.post('/Payments', { eventsId: id, amount: 25000, paymentModeId: modes[0].paymentModeId, reference: 'UPI 4411' });
  await a.post('/CreditNotes', { invoiceId: inv.invoiceId, reason: 'Goodwill discount', lines: [{ description: 'Goodwill', quantity: 1, unitPrice: 2000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' }] });
  await page.goto('/#/payments/received');
  await page.getByRole('button', { name: 'Today' }).click();
  await expect(page.locator('tbody tr', { hasText: guest })).toBeVisible();
  await shot(page, '03-money-received');
  await page.goto('/#/credit-notes');
  await page.getByRole('button', { name: 'Today' }).click();
  await expect(page.locator('tbody tr', { hasText: guest })).toBeVisible();
  await shot(page, '04-credit-notes');

  // a roster clash
  const one = await booking(`Screens Roster A ${unique()}`, 215, 2);
  const two = await booking(`Screens Roster B ${unique()}`, 215, 2);
  await a.put(`/Operations/event/${one}/staff`, [{ name: 'Ravi Kumar', roleLabel: 'Captain', shiftStart: '16:00', shiftEnd: '23:00' }]);
  await a.put(`/Operations/event/${two}/staff`, [{ name: 'Ravi Kumar', roleLabel: 'Supervisor', shiftStart: '20:00', shiftEnd: '23:59' }]);
  await page.goto(`/#/operations/event/${one}`);
  await page.getByRole('tab', { name: /Roster/ }).click();
  await expect(page.locator('.oe-clashes')).toBeVisible();
  await shot(page, '05-roster-clash-warning');

  // the unsaved-changes prompt in the booking edit dialog
  await page.goto(`/#/bookings/${id}`);
  await page.getByRole('button', { name: /^Edit booking/ }).first().click();
  await page.locator('#ee-comment').fill('typed, not saved');
  await page.keyboard.press('Escape');
  await expect(page.locator('.swal2-popup')).toBeVisible();
  await shot(page, '06-unsaved-changes-prompt');
  await page.getByRole('button', { name: 'Leave without saving' }).click();

  // My details
  await expect(page.locator('.swal2-popup')).toHaveCount(0);
  await page.goto('/#/dashboard');
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('button', { name: 'My details' }).click();
  await page.locator('#maEmail').fill('new-address@example.com');
  await expect(page.locator('#maPassword')).toBeVisible();
  await shot(page, '07-my-details');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Leave without saving' }).click();

  // the calendar while loading (placeholders) and loaded, on a phone
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/Calenderview/**', async r => { await new Promise(res => setTimeout(res, 1500)); await r.continue(); });
  await page.goto('/#/calendar');
  await shot(page, '08-calendar-loading-phone');
  await expect(page.locator('.cal-summary[aria-label="This month"]')).toBeVisible({ timeout: 15_000 });
  await shot(page, '09-calendar-loaded-phone');

  // a wrong password on the sign-in card
  const fresh = await browser.newContext();
  const login = await fresh.newPage();
  await login.goto('/#/auth/login');
  await login.locator('#email').fill('nobody');
  await login.locator('#password').fill('not-a-password');
  await login.getByRole('button', { name: 'Sign in' }).click();
  await expect(login.locator('.lg-signin-err')).toBeVisible();
  await shot(login, '10-sign-in-wrong-password');
  await fresh.close();
});
