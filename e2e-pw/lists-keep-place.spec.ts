import { test, expect, Page } from '@playwright/test';
import { api, bookFree, iso, signInQuick, watch } from './helpers';

// UI-08, the rest: Invoices, Payments, Customers, Follow-ups and Confirmed events opened on their first tab with an empty search
// after Back or a reload. Quotes: quotes-list.spec.ts.

const a = api();
const guest = `E2E Place ${Date.now().toString().slice(-7)}`;
let eventsId: number;

test.beforeAll(async () => {
  const phone = () => `93${String(Date.now()).slice(-8)}`;
  const base = { personName: 'E2E Exec', guestName: guest, venueIds: '6', eventTypeId: 1, eventTimeIds: '1', eventFoodtypeId: 1, comment: 'e2e', guestCount: 80 };
  const booked = await bookFree(a, { ...base, eventDate: `${iso(560)}T00:00:00`, phonenumber: phone(), eventStatusId: 2 });
  eventsId = booked.eventsId;
  await a.post('/Settings/business', { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });
  const { quoteId } = await a.post('/Quotes', { eventsId, lines: [{ description: 'Hall rent', quantity: 1, unitPrice: 100000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' }] });
  await a.post(`/Quotes/${quoteId}/send`);
  await a.post(`/Quotes/${quoteId}/accept`);
  await a.post('/Invoices', { quoteId });
  const open = await bookFree(a, { ...base, eventDate: `${iso(565)}T00:00:00`, phonenumber: phone(), eventStatusId: 0 });
  await a.post('/FollowUps', { eventsId: open.eventsId, dueDate: iso(3), type: 'call', note: guest });
});

/** Leaves the list for the dashboard and comes back with the browser's Back, then reloads: it must look the same both times. */
async function stays(page: Page, address: RegExp, looks: () => Promise<void>): Promise<void> {
  await expect(page).toHaveURL(address);
  await looks();
  await page.goto('/#/dashboard');
  await expect(page.locator('app-dashboard')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(address);
  await looks();
  await page.reload();
  await looks();
}
const chosen = (page: Page, name: string | RegExp) => expect(page.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true');

test.beforeEach(async ({ page }) => { await signInQuick(page); });

test('Invoices keeps its tab and search, also after opening an invoice', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/#/invoices');
  await page.getByRole('tab', { name: 'Issued' }).click();
  await page.getByLabel('Search invoices').fill(guest);
  const looks = async () => {
    await expect(page.locator('tr.inv-row')).toHaveCount(1);
    await expect(page.getByLabel('Search invoices')).toHaveValue(guest);
    await chosen(page, 'Issued');
  };
  await stays(page, /invoices\?tab=Issued&q=E2E/, looks);
  await page.locator('tr.inv-row').click();
  await expect(page).toHaveURL(/invoices\/\d+$/);
  await page.goBack();
  await looks();
  expect(problems.failed, 'failed API calls').toEqual([]);
  expect(problems.errors, 'errors in the page').toEqual([]);
});

test('Payments keeps which bookings are listed and what was searched for', async ({ page }) => {
  await page.goto('/#/payments');
  await page.getByRole('button', { name: /^Unpaid/ }).click();
  await page.getByLabel('Find any booking').fill(guest);
  const found = page.getByRole('button', { name: new RegExp(guest) }).first();
  await stays(page, /payments\?tab=Unpaid&q=E2E/, async () => {
    await expect(page.getByLabel('Find any booking')).toHaveValue(guest);
    await expect(found).toBeVisible();
    await expect(page.getByRole('button', { name: /^Unpaid/ })).toHaveAttribute('aria-pressed', 'true');
  });
  await page.getByLabel('Find any booking').fill('');
  await expect(page).toHaveURL(/payments\?tab=Unpaid$/);
});

test('Customers keeps its search', async ({ page }) => {
  await page.goto('/#/customers');
  await page.getByLabel('Search customers').fill(guest);
  await stays(page, /customers\?q=E2E/, async () => {
    await expect(page.getByLabel('Search customers')).toHaveValue(guest);
    await expect(page.locator('tr.cu-row').first()).toContainText(guest);
    await expect(page.locator('tr.cu-row').filter({ hasNotText: guest })).toHaveCount(0);
  });
});

test('Follow-ups keeps its tab', async ({ page }) => {
  await page.goto('/#/follow-ups');
  await page.getByRole('tab', { name: /^Upcoming/ }).click();
  await stays(page, /follow-ups\?tab=upcoming/, () => chosen(page, /^Upcoming/));
  await page.getByRole('tab', { name: /^Today/ }).click();
  await expect(page).toHaveURL(/follow-ups$/);
});

test('Confirmed events keeps its search, hall and dates, and a list on another page opens on that page', async ({ page }) => {
  await page.goto('/#/confirmed-events');
  await page.locator('#ceFrom').fill(iso(500));
  await page.locator('#ceSearch').fill(guest);
  await stays(page, new RegExp(`confirmed-events\\?q=E2E.*from=${iso(500)}`), async () => {
    await expect(page.locator('#ceSearch')).toHaveValue(guest);
    await expect(page.locator('#ceFrom')).toHaveValue(iso(500));
    await expect(page.locator('tr.bk-row')).toHaveCount(1);
  });
  await page.goto('about:blank');
  await page.goto('/#/confirmed-events?page=999');   // a page that is no longer there: the last one
  await expect(page.locator('tr.bk-row').first()).toBeVisible();
  await expect(page).not.toHaveURL(/999/);
});

// Review of the release branch (28 Dec 2026): Quotes and the Daily report wrote their address when a late answer arrived, which brought
// a person back who had gone to another page in the meantime.
test.describe('a late answer leaves the person where they went', () => {
  /** Holds the answers to these requests until `open()`. */
  async function hold(page: Page, which: (url: URL) => boolean) {
    let open!: () => void;
    const wait = new Promise<void>(resolve => { open = resolve; });
    await page.route(which, async route => { await wait; await route.continue(); });
    return { open };
  }
  /** Goes to Payments inside the app (a page load would drop the request), lets the answer in, and must still be there. */
  async function staysOnPayments(page: Page, gate: { open: () => void }, answer: RegExp) {
    await page.evaluate(() => { location.hash = '#/payments'; });
    await expect(page.getByLabel('Find any booking')).toBeVisible();
    const answered = page.waitForResponse(r => answer.test(r.url()));
    gate.open();
    await (await answered).finished();
    await page.waitForTimeout(1500);   // nothing may happen, so there is nothing to wait for: the time in which it used to go back
    await expect(page).toHaveURL(/#\/payments/);
    await expect(page.getByLabel('Find any booking')).toBeVisible();
  }

  test('Quotes, after Re-price', async ({ page }) => {
    const n = Date.now().toString().slice(-7);
    const item = `E2E Late Hall ${n}`;
    const rate = await a.post('/RateItems', { name: item, category: 'Hall', unit: 'event', unitPrice: 50000, gstRate: 18, sacCode: '997212' });
    const booked = await bookFree(a, { personName: 'E2E Exec', guestName: `E2E Late ${n}`, venueIds: '6', eventTypeId: 1, eventTimeIds: '1', eventFoodtypeId: 1, comment: 'e2e',
      guestCount: 80, eventDate: `${iso(570)}T00:00:00`, phonenumber: `92${n.padStart(8, '0')}`, eventStatusId: 0 }, { keepDay: true });
    const q = await a.post('/Quotes', { eventsId: booked.eventsId, lines: [{ description: item, quantity: 1, unitPrice: 50000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' }] });
    await a.post('/Pricing/rules', { name: 'E2E late', startDate: `${iso(570)}T00:00:00`, endDate: `${iso(570)}T00:00:00`, percent: 10, rateItemId: rate.rateItemId });

    await page.goto('/#/quotes');
    await page.locator('.qt-stale').getByRole('button', { name: 'Review' }).click();
    const gate = await hold(page, u => u.pathname.endsWith('/reprice'));
    await page.locator('.qt-stale-row', { hasText: q.number }).getByRole('button', { name: 'Re-price' }).click();
    await page.keyboard.press('Escape');
    await staysOnPayments(page, gate, /\/reprice$/);
  });

  test('the Daily report, after a search by date', async ({ page }) => {
    await page.goto('/#/daily-report');
    await page.locator('#startDate').fill(iso(1));
    await page.locator('#endDate').fill(iso(90));
    const gate = await hold(page, u => u.searchParams.has('from'));
    await page.getByRole('button', { name: 'Search dates' }).click();
    await expect(page.getByRole('button', { name: 'Searching…' })).toBeVisible();
    await staysOnPayments(page, gate, /[?&]from=/);
  });
});
