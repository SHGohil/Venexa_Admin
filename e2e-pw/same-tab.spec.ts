import { Page, expect, test } from '@playwright/test';
import { api, bookFree, iso, signInQuick } from './helpers';

// UI-03 (23 Dec 2026): another record opened in the same tab (the number in the address changed, or a second customer's link pasted) left
// the first record on screen. Changing the address by hand is what `goTo` does: the page is not loaded again.
const a = api();
interface Booking { name: string; id: number; invoice: number; token: string }

async function booking(name: string, venue: string, days: number, phone: string): Promise<Booking> {
  const day = `${iso(days)}T00:00:00`;
  const { eventsId } = await bookFree(a, { eventDate: day, eventEndDate: day, personName: 'E2E Exec', guestName: name, phonenumber: phone, venueIds: venue, eventTypeId: 1, eventTimeIds: '1', eventStatusId: 2, eventFoodtypeId: 1, comment: 'e2e', guestCount: 100 });
  const q = await a.post('/Quotes', { eventsId, lines: [{ description: 'Hall rent', quantity: 1, unitPrice: 100000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' }] });
  await a.post(`/Quotes/${q.quoteId}/send`);
  await a.post(`/Quotes/${q.quoteId}/accept`);
  const { invoiceId } = await a.post('/Invoices', { quoteId: q.quoteId });
  await a.put(`/FunctionSheets/event/${eventsId}`, { kitchenNotes: `Notes for ${name}` });
  return { name, id: eventsId, invoice: invoiceId, token: (await a.post('/PortalLinks', { eventsId })).token };
}

const goTo = (page: Page, address: string) => page.evaluate(to => { location.hash = to; }, `#${address}`);
const named = (page: Page, b: Booking) => page.getByText(b.name).filter({ visible: true }).first();

test.describe('a second record in the same tab', () => {
  let first: Booking;
  let second: Booking;

  test.beforeAll(async () => {
    await a.post('/Settings/business', { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });
    await a.post('/Settings/portal', { enabled: true, advancePercent: 25 });
    const run = Date.now().toString().slice(-5);
    first = await booking(`Same Tab One ${run}`, '3', 640, `98110${run}`);
    second = await booking(`Same Tab Two ${run}`, '4', 641, `98220${run}`);
  });

  test('the invoice and the customer page show the record in the address, also after Back', async ({ page }) => {
    await signInQuick(page);
    for (const address of [(b: Booking) => `/invoices/${b.invoice}`, (b: Booking) => `/portal/${b.token}`]) {
      await page.goto(`/#${address(first)}`);
      await expect(named(page, first)).toBeVisible();
      await goTo(page, address(second));
      await expect(named(page, second)).toBeVisible();
      await expect(named(page, first)).toHaveCount(0);
      await page.goBack();
      await expect(named(page, first)).toBeVisible();
      await expect(named(page, second)).toHaveCount(0);
    }
  });

  test("a private link just made for one customer is not shown on the next one's payments page", async ({ page }) => {
    await signInQuick(page);
    await page.goto(`/#/payments/event/${first.id}`);
    await page.getByRole('button', { name: 'New link to copy' }).click();
    const link = page.getByRole('textbox', { name: 'Customer link' });
    await expect(link).toBeVisible();
    await goTo(page, `/payments/event/${second.id}`);
    await expect(named(page, second)).toBeVisible();
    await expect(link).toHaveCount(0);
  });

  test('a function sheet with unsaved text asks first, and saves to the sheet in the address', async ({ page }) => {
    await signInQuick(page);
    const kitchen = page.locator('#feKitchen');
    const saved = async (b: Booking) => (await a.get(`/FunctionSheets/event/${b.id}`)).draft.kitchenNotes;
    await page.goto(`/#/function-sheets/event/${first.id}`);
    await expect(kitchen).toHaveValue(`Notes for ${first.name}`);
    await kitchen.fill('Not saved yet');

    await goTo(page, `/function-sheets/event/${second.id}`);
    await page.getByRole('button', { name: 'Stay' }).click();
    await expect(page).toHaveURL(new RegExp(`/event/${first.id}$`));
    await expect(kitchen).toHaveValue('Not saved yet');

    await goTo(page, `/function-sheets/event/${second.id}`);
    await page.getByRole('button', { name: 'Leave without saving' }).click();
    await expect(kitchen).toHaveValue(`Notes for ${second.name}`);
    await kitchen.fill('Changed on the second');
    await page.getByRole('button', { name: 'Save draft' }).first().click();
    await expect.poll(() => saved(second)).toBe('Changed on the second');
    expect(await saved(first)).toBe(`Notes for ${first.name}`);
  });
});
