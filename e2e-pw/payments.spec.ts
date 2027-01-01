import { Page, expect, test } from '@playwright/test';
import { api, bookFree, iso, signInQuick } from './helpers';

// The Payments module of the bug list (PAY-01 to PAY-05).

const a = api();
let n = Date.now() % 100000;
const EVENT_IN = 60;

/** An enquiry 60 days from now that owes ₹1,18,000 (an accepted quote). */
async function owing(guest: string): Promise<number> {
  const e = await bookFree(a, { eventDate: `${iso(EVENT_IN)}T00:00:00`, eventEndDate: `${iso(EVENT_IN)}T00:00:00`, personName: 'E2E Exec', guestName: guest,
    phonenumber: `9765${String(n++ % 1_000_000).padStart(6, '0')}`, venueIds: '1', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 0, guestCount: 40, comment: 'e2e' }, { keepDay: true });
  const q = await a.post('/Quotes', { eventsId: e.eventsId, lines: [{ description: 'Hall rent', quantity: 1, unitPrice: 100000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' }] });
  await a.post(`/Quotes/${q.quoteId}/send`);
  await a.post(`/Quotes/${q.quoteId}/accept`);
  return e.eventsId;
}
const ledger = (id: number) => a.get(`/Payments/event/${id}`);
async function open(page: Page, id: number, button: string): Promise<void> {
  await signInQuick(page);
  await page.goto(`/#/payments/event/${id}`);
  await page.getByRole('button', { name: button }).click();
}

test.describe('the day of a payment', () => {
  // PAY-01: a payment dated 2002 was saved without a question, with a receipt number of that year, and cannot be edited.
  test('of more than two years ago is refused, and an early one is asked about once', async ({ page }) => {
    const id = await owing('PAY01 Kapoor');
    await open(page, id, '+ Record payment');
    const day = page.locator('#plDate'), save = page.getByRole('button', { name: 'Save', exact: true }), field = page.locator('.ui-field', { has: day });
    const question = page.locator('.swal2-popup', { hasText: 'Is this the right date?' });
    for (const kind of ['Deposit', 'Payment']) {
      await page.locator('#plKind').selectOption(kind);
      await page.locator('#plAmount').fill('500');
      await page.locator('#plMode').selectOption({ index: 1 });
      await day.fill('2002-12-26');
      await save.click();
      await expect(field.locator('.ui-err')).toHaveText('This is more than 2 years ago. Please check the year.');
      await expect(day).toBeFocused();
    }
    await day.fill(iso(1));
    await expect(field.locator('.ui-err')).toHaveText('The date received cannot be in the future.');
    expect((await ledger(id)).payments).toHaveLength(0);

    await day.fill(iso(-20));
    await expect(field.locator('.ui-err')).toHaveCount(0);
    await save.click();
    await expect(question).toContainText('before the booking was made');
    await page.getByRole('button', { name: 'Change the date' }).click();
    await expect(question).toHaveCount(0);
    await expect(day).toBeFocused();
    await expect(page.locator('#plAmount')).toHaveValue('500');
    expect((await ledger(id)).payments).toHaveLength(0);

    const now = new Date(), lastYear = `${now.getFullYear() - (now.getMonth() < 3 ? 1 : 0)}-03-31`;   // the last day of the financial year before this one
    await day.fill(lastYear);
    await save.click();
    await expect(question, 'both reasons in one question').toContainText(/is in an earlier financial year \(\d{4}-\d{2}\), and before the booking was made/);
    await page.getByRole('button', { name: 'Yes, save it' }).click();
    await expect(page.locator('.toast-item')).toContainText('Receipt');
    await expect(question, 'asked only once').toHaveCount(0);
    const [saved] = (await ledger(id)).payments;
    expect([saved.amount, saved.receivedOn.slice(0, 10)]).toEqual([500, lastYear]);

    await page.getByRole('button', { name: '+ Record payment' }).click();   // today needs no question
    await page.locator('#plAmount').fill('700');
    await page.locator('#plMode').selectOption({ index: 1 });
    await day.fill(iso(0));
    await save.click();
    await expect.poll(async () => (await ledger(id)).payments.length).toBe(2);
    await expect(question).toHaveCount(0);
  });
});
