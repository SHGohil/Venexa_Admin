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

    await expect(page.locator('app-root'), 'the page is there for a screen reader again').not.toHaveAttribute('aria-hidden', 'true');
    await page.getByRole('button', { name: '+ Record payment' }).click();   // today needs no question
    await page.locator('#plAmount').fill('700');
    await page.locator('#plMode').selectOption({ index: 1 });
    await day.fill(iso(0));
    await save.click();
    await expect.poll(async () => (await ledger(id)).payments.length).toBe(2);
    await expect(question).toHaveCount(0);
  });
});

test.describe('the due dates of an instalment plan', () => {
  // PAY-04: due dates in 2016 and 2036 were saved without a word. They are pointed out, and can still be saved.
  test('in the past or after the event are warned about, with the year when it is far off', async ({ page }) => {
    const id = await owing('PAY04 Kapoor');
    await open(page, id, 'Plan instalments');
    const step = (i: number) => page.locator('.pl-step').nth(i), due = (i: number) => step(i).getByLabel('Due date'), warning = (i: number) => step(i).locator('.ui-warn');
    const save = page.getByRole('button', { name: 'Save plan' });
    for (const i of [0, 1]) { await step(i).getByLabel('Amount', { exact: true }).fill('5000'); }
    await due(0).fill(iso(-5));
    await due(1).fill(iso(EVENT_IN));
    await expect(warning(0)).toHaveText(/^\s*This day has passed, so the instalment is overdue at once/);
    await expect(warning(1)).toHaveCount(0);
    await due(1).fill(iso(EVENT_IN + 7));
    await expect(warning(1)).toHaveText(/^\s*This is after the event date \(/);

    await due(0).fill('2016-01-05');
    await due(1).fill('2099-01-05');
    await expect(warning(0)).toHaveText(/^Year 2016\. This day has passed/);
    await expect(warning(1)).toHaveText(/^Year 2099\. This is after the event date/);
    await save.click();
    await expect(page.locator('.toast-item')).toContainText('Instalment plan updated');
    expect((await ledger(id)).plan.map((p: any) => p.dueDate.slice(0, 10))).toEqual(['2016-01-05', '2099-01-05']);

    await a.post('/Payments', { eventsId: id, amount: 5000, paymentModeId: 2 });   // pays the first one
    await page.reload();
    await page.getByRole('button', { name: 'Edit plan' }).click();
    await expect(warning(1)).toContainText('Year 2099.');
    await expect(warning(0), 'paid: nothing left to check').toHaveCount(0);
  });
});

test.describe('the amount of an entry', () => {
  const amount = (page: Page) => page.locator('#plAmount'), tds = (page: Page) => page.locator('#plTdsAmount');

  // PAY-02: the TDS came on top of the balance that was filled in, and Save was refused as more than is owed.
  test('with TDS is the rest of what is owed, and can be saved as it is', async ({ page }) => {
    const id = await owing('PAY02 Kapoor');
    await open(page, id, '+ Record payment');
    const section = page.locator('#plTdsSection'), credited = page.locator('.ui-field', { hasText: 'Credited to the customer' });
    await expect(amount(page)).toHaveValue('118000');
    await page.locator('#plTds').check();
    await section.selectOption({ index: 1 });   // 194C, 2%
    await expect(amount(page)).toHaveValue('116000');
    await expect(tds(page)).toHaveValue('2000');
    await section.selectOption({ index: 3 });   // 194I(b), 10%
    await expect(amount(page)).toHaveValue('108000');
    await expect(tds(page)).toHaveValue('10000');
    await expect(credited).toContainText('₹1,18,000.00');
    await expect(page.getByText('₹1,18,000.00 still owed, less the TDS.')).toBeVisible();
    await tds(page).fill('9000');
    await expect(amount(page)).toHaveValue('109000');
    await page.locator('#plTds').uncheck();
    await expect(amount(page)).toHaveValue('118000');

    await amount(page).fill('58000');   // typed: what arrived
    await page.locator('#plTds').check();
    await section.selectOption({ index: 1 });
    await expect(amount(page)).toHaveValue('58000');
    await expect(tds(page)).toHaveValue('1000');
    await amount(page).fill('118000');
    await section.selectOption({ index: 3 });
    await expect(amount(page)).toHaveValue('108000');
    await page.locator('#plMode').selectOption({ index: 1 });
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.locator('.toast-item')).toContainText('Receipt');
    const l = await ledger(id);
    expect([l.payments[0].amount, l.payments[0].tdsAmount, l.balance]).toEqual([108000, 10000, 0]);
  });

  // PAY-03: the balance stayed in the box for a deposit, and one press on Save recorded it as one.
  test('is empty for a deposit, and the balance again for a payment', async ({ page }) => {
    const id = await owing('PAY03 Kapoor');
    await open(page, id, '+ Record payment');
    const kind = page.locator('#plKind'), save = page.getByRole('button', { name: 'Save', exact: true });
    await expect(amount(page)).toHaveValue('118000');
    for (const k of ['Deposit', 'Refund', 'DepositRefund']) {
      await kind.selectOption(k);
      await expect(amount(page)).toHaveValue('');
    }
    await expect(page.getByText('Enter an amount.')).toHaveCount(0);
    await kind.selectOption('Payment');
    await expect(amount(page)).toHaveValue('118000');

    await kind.selectOption('Deposit');
    await page.locator('#plMode').selectOption({ index: 1 });
    await save.click();
    await expect(page.getByText('Enter an amount.')).toBeVisible();
    expect((await ledger(id)).payments).toHaveLength(0);
    await amount(page).fill('5000');
    await kind.selectOption('Payment');
    await kind.selectOption('Deposit');
    await expect(amount(page), 'typed: it stays').toHaveValue('5000');
    await save.click();
    await expect(page.locator('.toast-item')).toContainText('Receipt');
    const l = await ledger(id);
    expect([l.depositHeld, l.balance]).toEqual([5000, 118000]);
  });
});

// PAY-05: the answers lay over the list until the text was removed.
test('the answers of "Find any booking" close when the person goes elsewhere, and the text stays', async ({ page }) => {
  await owing('PAY05 Kapoor');
  await signInQuick(page);
  await page.goto('/#/payments');
  const box = page.getByLabel('Find any booking'), answers = page.locator('.pay-choices'), all = page.getByRole('button', { name: /^All/ });
  await box.fill('PAY05');
  await expect(answers).toBeVisible();
  await page.getByRole('heading', { name: 'Payments', exact: true }).click();
  await expect(answers).toHaveCount(0);
  await expect(box).toHaveValue('PAY05');
  await box.click();
  await expect(answers).toBeVisible();

  const shown = await answers.getByRole('button').count();
  for (let i = 0; i < shown; i++) { await page.keyboard.press('Tab'); await expect(answers, 'the answers can be reached with Tab').toBeVisible(); }
  await page.keyboard.press('Tab');
  await expect(answers).toHaveCount(0);
  await box.click();
  await all.click();
  await expect(answers).toHaveCount(0);
  await expect(all).toHaveAttribute('aria-pressed', 'true');

  await box.fill('PAY05 nobody');
  const none = page.getByText('No booking matches');
  await expect(none).toBeVisible();
  await page.getByRole('heading', { name: 'Payments', exact: true }).click();
  await expect(none).toHaveCount(0);
  await box.fill('PAY05');
  await answers.getByRole('button').first().click();
  await expect(page).toHaveURL(/payments\/event\/\d+$/);
});
