import { Page, expect, test } from '@playwright/test';
import { api, bookFree, iso, signInQuick } from './helpers';

const a = api();
const box = (page: Page) => page.locator('.cdk-dialog-container');
const hall = { description: 'Hall rent', quantity: 1, unitPrice: 50000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' };

/** A draft quote with one line, for a booking of its own. */
async function draft(day: number): Promise<{ quoteId: number; eventsId: number; number: string }> {
  await a.post('/Settings/business', { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });
  const { eventsId } = await bookFree(a, {
    eventDate: `${iso(day)}T00:00:00`, personName: 'E2E Exec', guestName: `E2E Editor ${Date.now()}`, phonenumber: `94${String(Date.now() % 1e8).padStart(8, '0')}`,
    venueIds: '4', eventTypeId: 1, eventTimeIds: '3', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 80,
  });
  const { quoteId, number } = await a.post('/Quotes', { eventsId, lines: [hall] });
  return { quoteId, eventsId, number };
}

// QUO-02 (31 Dec 2026): the later save removed the other person's lines, and nobody was told.
test('a draft someone else changed meanwhile is not saved over: stay and keep what was typed, or load theirs', async ({ page }) => {
  const { quoteId, eventsId } = await draft(610);
  await signInQuick(page);
  await page.goto(`/#/quotes?open=${quoteId}`);
  const price = box(page).getByLabel('Price', { exact: true });
  await price.fill('45000');
  await a.post(`/Quotes/${quoteId}`, { eventsId, notes: 'From a colleague', lines: [hall, { ...hall, description: 'Colleague decor', unitPrice: 20000 }] });

  const save = box(page).getByRole('button', { name: 'Save', exact: true });
  const question = page.locator('.swal2-popup', { hasText: 'Changed by someone else' });
  await save.click();
  await expect(question).toBeVisible();
  await page.getByRole('button', { name: 'Stay here' }).click();
  await expect(question).toHaveCount(0);
  await expect(price).toHaveValue('45000');
  expect((await a.get(`/Quotes/${quoteId}`)).lines).toHaveLength(2);

  await save.click();
  await page.getByRole('button', { name: 'Load the latest' }).click();
  await expect(box(page).getByLabel('Description')).toHaveCount(2);
  await expect(box(page).getByLabel('Description').nth(1)).toHaveValue('Colleague decor');
  await expect(page.locator('#qtNotes')).toHaveValue('From a colleague');
  await price.first().fill('45000');
  await save.click();
  await expect(page.locator('.toast-item')).toContainText('Saved');
  const saved = await a.get(`/Quotes/${quoteId}`);
  expect(saved.lines.map((l: any) => l.unitPrice)).toEqual([45000, 20000]);

  await price.first().fill('44000');   // and on with the same window
  await save.click();
  await expect.poll(async () => (await a.get(`/Quotes/${quoteId}`)).lines[0].unitPrice).toBe(44000);
  await expect(question).toHaveCount(0);
});

// QUO-03 (31 Dec 2026): "Issue invoice" was offered again and refused only after the question.
test('an accepted quote offers Issue invoice once, then a link to its invoice', async ({ page }) => {
  const { quoteId } = await draft(614);
  await a.post(`/Quotes/${quoteId}/send`);
  await a.post(`/Quotes/${quoteId}/accept`);
  await signInQuick(page);
  await page.goto(`/#/quotes?open=${quoteId}`);
  const issue = box(page).getByRole('button', { name: 'Issue invoice' });
  await issue.click();
  await page.locator('.swal2-popup').getByRole('button', { name: 'Issue invoice' }).click();
  await expect(page).toHaveURL(/invoices\/\d+$/);
  const invoice = page.url();

  await page.goto(`/#/quotes?open=${quoteId}`);
  const link = box(page).getByRole('link', { name: /^Open invoice INV\// });
  await expect(link).toBeVisible();
  await expect(issue).toHaveCount(0);
  await link.click();
  await expect(page).toHaveURL(invoice);
  await expect(box(page)).toHaveCount(0);
});

// QUO-01 (1 Jan 2027): the box shows capitals, so the number that was called wrong looked right.
test("a customer's GST number typed in small letters is taken, and saved in capitals", async ({ page }) => {
  const { quoteId } = await draft(618);
  await signInQuick(page);
  await page.goto(`/#/quotes?open=${quoteId}`);
  await page.locator('#qtGstin').fill('27abcde1234f1z5');
  await expect(box(page).locator('.ui-err')).toHaveCount(0);
  await box(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('.toast-item')).toContainText('Saved');
  expect((await a.get(`/Quotes/${quoteId}`)).customerGstin).toBe('27ABCDE1234F1Z5');
});

// QUO-04 (1 Jan 2027): the list could be changed on a quote that is sent or accepted, and nothing was saved.
test('the place of supply can be chosen on a draft only', async ({ page }) => {
  const { quoteId } = await draft(622);
  const place = page.locator('#qtPlace');
  await signInQuick(page);
  await page.goto(`/#/quotes?open=${quoteId}`);
  await place.selectOption({ label: 'Gujarat' });
  await box(page).getByRole('button', { name: 'Save and mark as sent' }).click();
  await expect(box(page)).toHaveCount(0);

  await page.goto('/#/invoices');
  await page.goto(`/#/quotes?open=${quoteId}`);
  await expect(place).toBeDisabled();
  await expect(place.locator('option:checked')).toHaveText('Gujarat');
  await box(page).getByRole('button', { name: 'Revise' }).click();
  await expect(box(page)).toContainText('v2');
  await expect(place).toBeEnabled();   // the new version is a draft again
});

// QUO-06 and QUO-09 (1 Jan 2027): a pop-up named one mistake and no box was marked; "abc!!" was saved as an HSN/SAC code.
test('every wrong line and a day that has passed are said at their boxes, all at once', async ({ page }) => {
  const { quoteId } = await draft(626);
  await signInQuick(page);
  await page.goto(`/#/quotes?open=${quoteId}`);
  const wrong = box(page).locator('.ui-err');
  await box(page).getByRole('button', { name: '+ Custom line' }).click();
  await expect(wrong, 'a new line is not wrong before anyone typed in it').toHaveCount(0);

  const code = box(page).getByLabel('HSN or SAC code, line 1');
  await code.fill('abc!!');
  await expect(wrong, 'not while it is being typed').toHaveCount(0);
  await code.press('Tab');
  await expect(wrong).toHaveText(['4, 6 or 8 digits.']);

  await page.locator('#qtValid').fill(iso(-30));
  await box(page).getByLabel('Description').first().fill('  ');
  await box(page).getByLabel('Quantity').first().fill('0');
  await box(page).getByLabel('Price', { exact: true }).first().fill('-5');
  await box(page).getByLabel('Discount percent').first().fill('150');
  const save = box(page).getByRole('button', { name: 'Save', exact: true });
  await save.click();
  await expect(wrong).toHaveText(['Choose today or a later day.', 'Describe the line.', '4, 6 or 8 digits.', 'Above 0.', '0 or more.', '0 to 100.', 'Describe the line.']);
  await expect(page.locator('.swal2-popup')).toHaveCount(0);
  await expect(page.locator('#qtValid')).toBeFocused();
  const red = box(page).locator('[aria-invalid="true"]');
  await expect(red).toHaveCount(7);
  const mute = await red.evaluateAll(fields => fields.filter(f => !document.getElementById(f.getAttribute('aria-describedby') ?? '')?.matches('.ui-err')).length);
  expect(mute, 'each red box points at its own message').toBe(0);
  expect((await a.get(`/Quotes/${quoteId}`)).lines).toHaveLength(1);

  // the line that is right now stops being red, also after another one was removed
  await page.locator('#qtValid').fill(iso(20));
  await box(page).getByRole('button', { name: /^Remove line 1/ }).click();
  await expect(wrong).toHaveText(['Describe the line.']);
  await box(page).getByLabel('Description').fill('Decor');
  await box(page).getByLabel('HSN or SAC code, line 1').fill('9985');
  await expect(wrong).toHaveCount(0);
  await save.click();
  await expect(page.locator('.toast-item')).toContainText('Saved');
  expect((await a.get(`/Quotes/${quoteId}`)).lines.map((l: any) => [l.description, l.sacCode])).toEqual([['Decor', '9985']]);
});

// QUO-05 (1 Jan 2027): a Lost booking was in the list like any other, and only the customer's yes was refused.
test('a new quote: a Lost booking is in the list, marked, and cannot be chosen', async ({ page }) => {
  const guestName = `E2E Choice ${Date.now()}`, phonenumber = `93${String(Date.now() % 1e8).padStart(8, '0')}`;
  const booking = (day: number) => bookFree(a, {
    eventDate: `${iso(day)}T00:00:00`, personName: 'E2E Exec', guestName, phonenumber,
    venueIds: '4', eventTypeId: 1, eventTimeIds: '3', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 80,
  });
  const open = await booking(630), lost = await booking(634);
  await a.post(`/Events/${lost.eventsId}`, { ...lost, eventStatusId: 3, lostReasonId: 1 });
  await a.post('/Settings/business', { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });
  await signInQuick(page);
  await page.goto('/#/quotes');
  await page.getByRole('button', { name: '+ New quote' }).click();
  await box(page).getByLabel('Find an enquiry').fill(`+91 ${phonenumber.slice(0, 5)} ${phonenumber.slice(5)}`);
  const choices = box(page).locator('.qt-choices li');
  await expect(choices).toHaveCount(2);
  await expect(choices.nth(1)).toContainText('Lost');
  await expect(choices.nth(1).getByRole('button')).toBeDisabled();
  await expect(choices.first()).not.toContainText('Lost');
  await choices.first().getByRole('button').click();
  await expect(box(page)).toContainText('Customer and tax');
  expect((await a.get(`/Quotes?search=${encodeURIComponent(guestName)}`)).map((q: any) => q.eventsId)).toEqual([open.eventsId]);
});

// QUO-07 and QUO-08 (1 Jan 2027): a slip in the year, or a price left at 0, went to the customer without a word.
test('a quote that outlives its event, or comes to nothing, is sent only after a question', async ({ page }) => {
  const { quoteId } = await draft(638);
  const quote = () => a.get(`/Quotes/${quoteId}`);
  await signInQuick(page);
  await page.goto(`/#/quotes?open=${quoteId}`);
  const send = box(page).getByRole('button', { name: 'Save and mark as sent' });
  const question = page.locator('.swal2-popup', { hasText: 'Send this quote anyway?' });

  await box(page).getByLabel('Price', { exact: true }).fill('0');
  await page.locator('#qtValid').fill('2099-12-31');
  await send.click();
  await expect(question).toContainText('The total of this quote is 0.');
  await expect(question).toContainText(/It stays valid until 31 Dec 2099, after the event on \d\d \w+ \d{4}\./);
  await question.getByRole('button', { name: 'Not yet' }).click();
  await expect(question).toHaveCount(0);
  await expect(send, 'still open, to be put right').toBeEnabled();
  expect((await quote()).status).toBe('Draft');

  await box(page).getByLabel('Price', { exact: true }).fill('50000');
  await send.click();
  await expect(question).toContainText('31 Dec 2099');
  await expect(question).not.toContainText('The total');
  await question.getByRole('button', { name: 'Send anyway' }).click();
  await expect(box(page)).toHaveCount(0);
  expect((await quote()).status).toBe('Sent');
});
