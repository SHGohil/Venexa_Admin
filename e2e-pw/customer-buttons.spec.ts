import { test, expect, Page } from '@playwright/test';
import { api, bookFree, iso } from './helpers';

// UI-20 (24 Dec 2026): on the customer's own page the buttons were grey until everything was filled in, and nothing said what was missing.
// Each one now stays on: pressed too early it says what is missing under the field, goes there, and sends nothing.

const a = api();
let counter = 0;
const unique = (): number => (Date.now() % 100000) * 10 + (counter++ % 10);

async function customerLink(guest: string, accepted: boolean): Promise<string> {
  await a.post('/Settings/business', { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });
  await a.post('/Settings/portal', { enabled: true, advancePercent: 25 });
  const { eventsId } = await bookFree(a, {
    eventDate: `${iso(430)}T00:00:00`, personName: 'E2E Exec', guestName: guest, phonenumber: `92${String(unique()).padStart(8, '0')}`,
    venueIds: '5', eventTypeId: 1, eventTimeIds: '2', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 80,
  });
  const q = await a.post('/Quotes', { eventsId, lines: [{ description: 'Hall rent', quantity: 1, unitPrice: 100000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' }] });
  await a.post(`/Quotes/${q.quoteId}/send`);
  if (accepted) {
    await a.post(`/Quotes/${q.quoteId}/accept`);
    await a.post('/Agreements', { eventsId });
    await a.post(`/Agreements/${(await a.get(`/Agreements?eventId=${eventsId}`))[0].agreementId}/send`);
  }
  return (await a.post('/PortalLinks', { eventsId, days: 30 })).token;
}

/** Presses a button and checks that the form says exactly this, with the cursor in the first wrong field and nothing sent. */
async function refused(page: Page, form: string, button: string, says: string[], cursor: string): Promise<void> {
  const sent: string[] = [];
  const listen = (r: { method(): string; url(): string }) => { if (r.method() === 'POST') { sent.push(r.url()); } };
  page.on('request', listen);
  await page.locator(form).getByRole('button', { name: button, exact: true }).click();
  await expect(page.locator(form).locator('.ui-err')).toHaveText(says);
  const field = page.locator(cursor);
  await expect(field).toBeFocused();
  await expect(field).toBeInViewport();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(field).toHaveAccessibleDescription(new RegExp(says[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  await expect(page.locator(form).locator('.ui-err').first()).toBeInViewport();
  page.off('request', listen);
  expect(sent).toEqual([]);
}

test.use({ viewport: { width: 390, height: 844 } });

test('accepting, asking for changes and declining a quote say what is missing', async ({ page }) => {
  await page.goto(`/#/portal/${await customerLink(`E2E Buttons ${unique()}`, false)}`);

  await expect(page.locator('.pt-next')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'the page does not slide sideways').toBe(0);

  await refused(page, '#ptAcceptForm', 'Accept quote', ['Type your full name.', 'Tick the box to accept the quote.'], '#ptAcceptName');
  await page.locator('#ptAcceptName').fill('E2E Customer');
  await refused(page, '#ptAcceptForm', 'Accept quote', ['Tick the box to accept the quote.'], 'input[name=acceptAgree]');

  await page.getByRole('button', { name: 'Ask for changes' }).click();
  await expect(page.locator('#ptRespondForm .ui-err'), 'nothing is red before the button is pressed').toHaveCount(0);
  await page.locator('#ptRespondName').fill('');
  await refused(page, '#ptRespondForm', 'Send to the venue', ['Tell us what you would like changed.', 'Type your full name.'], '#ptRespondMessage');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Decline this quote' }).click();
  await expect(page.locator('#ptRespondForm .ui-err'), 'a form opened anew starts clean').toHaveCount(0);
  await page.locator('#ptRespondName').fill('');
  await refused(page, '#ptRespondForm', 'Decline the quote', ['Type your full name.'], '#ptRespondName');

  // and with everything filled in it is sent
  await page.locator('input[name=acceptAgree]').check();
  await expect(page.locator('#ptAcceptForm .ui-err')).toHaveCount(0);
  await page.getByRole('button', { name: 'Accept quote' }).click();
  await expect(page.locator('body')).toContainText('Accepted by E2E Customer');
});

test('signing and paying say what is missing', async ({ page }) => {
  await page.goto(`/#/portal/${await customerLink(`E2E Buttons ${unique()}`, true)}`);

  await refused(page, '#ptSignForm', 'Sign agreement', ['Type your full name.', 'Tick the box to sign the agreement.'], '#ptSignName');

  const amount = page.locator('#ptAmount');
  for (const [typed, says] of [
    ['', 'Enter the amount to pay.'], ['0', 'Enter an amount of at least ₹1.'], ['-500', 'Enter an amount of at least ₹1.'],
    ['9999999', 'That is more than the ₹1,18,000.00 still to pay.'], ['100.555', 'Use at most 2 digits after the point, like 100.50.'],
  ]) {
    await amount.fill(typed);
    await refused(page, '#pt-pay', 'Pay now', [says], '#ptAmount');
  }
  await page.locator('.pt-choice').first().click();
  await expect(page.locator('#pt-pay .ui-err'), 'an amount chosen is right').toHaveCount(0);
});
