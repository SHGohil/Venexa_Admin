import { test, expect, Browser } from '@playwright/test';
import { api, bookFree, iso, signInQuick, watch } from './helpers';

// Documents: emailing a quote, and the booking agreement from writing it to the customer signing it on their phone.

const a = api();
let counter = 0;
const unique = (): number => (Date.now() % 100000) * 10 + (counter++ % 10);

async function accepted(guest: string, day: number, slot: string): Promise<{ eventId: number; quoteId: number; invoiceId: number }> {
  await a.post('/Settings/business', { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });
  const e = await bookFree(a, {
    eventDate: `${iso(day)}T00:00:00`, eventEndDate: `${iso(day)}T00:00:00`, personName: 'E2E Exec', guestName: guest, phonenumber: `95${String(unique()).padStart(8, '0')}`,
    venueIds: '2', eventTypeId: 1, eventTimeIds: slot, eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 150,
  }, { keepDay: true });
  const q = await a.post('/Quotes', { eventsId: e.eventsId, lines: [{ description: 'Hall rent', quantity: 1, unitPrice: 100000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' }] });
  await a.post(`/Quotes/${q.quoteId}/send`);
  await a.post(`/Quotes/${q.quoteId}/accept`);
  const inv = await a.post('/Invoices', { quoteId: q.quoteId });
  return { eventId: e.eventsId, quoteId: q.quoteId, invoiceId: inv.invoiceId };
}

test.describe('emailing a document', () => {
  test('a quote is emailed from its page with the address and wording shown first', async ({ page }) => {
    await a.post('/Settings/documents', { emailEnabled: true, emailFromName: 'E2E Sales' });
    const { eventId, quoteId } = await accepted(`E2E Mail Guest ${unique()}`, 300, '1');

    await signInQuick(page);
    const problems = watch(page);
    await page.goto(`/#/quotes/${quoteId}/print`);
    await page.getByRole('button', { name: 'Email to customer' }).click();
    await expect(page.locator('#daSubject')).toHaveValue(/^Quotation QT\//);
    await expect(page.locator('#daMessage')).toHaveValue(/Please find attached our quotation/);
    await page.locator('#daTo').fill('e2e.customer@example.com');
    await page.getByRole('button', { name: 'Send email' }).click();
    await expect(page.locator('.da-ok')).toContainText('Sent');

    const log = await a.get(`/Documents/log?eventId=${eventId}`);
    expect(log[0].to).toBe('e2e.customer@example.com');
    expect(log[0].kind).toBe('quote');
    expect(log[0].status).toBe('Sent');
    expect(problems.failed).toEqual([]);
  });

  test('a bad address is stopped before sending and a switched-off mailbox says so', async ({ page }) => {
    await a.post('/Settings/documents', { emailEnabled: true });
    const { quoteId } = await accepted(`E2E Mail Bad ${unique()}`, 310, '2');
    await signInQuick(page);
    await page.goto(`/#/quotes/${quoteId}/print`);
    await page.getByRole('button', { name: 'Email to customer' }).click();
    await page.locator('#daTo').fill('nobody');
    await expect(page.getByRole('button', { name: 'Send email' })).toBeDisabled();
    await page.locator('#daTo').fill('someone@example.com');
    await expect(page.getByRole('button', { name: 'Send email' })).toBeEnabled();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Leave without saving' }).click();   // the address was typed (G-24)

    await a.post('/Settings/documents', { emailEnabled: false });
    await page.getByRole('button', { name: 'Email to customer' }).click();
    await expect(page.locator('.da-warn')).toContainText('Email is switched off');
    await expect(page.getByRole('button', { name: 'Send email' })).toBeDisabled();
    await a.post('/Settings/documents', { emailEnabled: true });
  });
});

test.describe('the booking agreement', () => {
  test('staff write and send it, the customer signs on their phone, and signing completes the booking', async ({ page, browser }: { page: any; browser: Browser }) => {
    await a.post('/Settings/portal', { enabled: true, advancePercent: 25 });
    await a.post('/Settings/documents', { requireAgreement: true });
    const { eventId } = await accepted(`E2E Agreement Guest ${unique()}`, 320, '3');

    await signInQuick(page);
    const problems = watch(page);
    await page.goto(`/#/payments/event/${eventId}`);

    // staff: write it from the template, send it
    await page.getByRole('button', { name: 'Write the agreement' }).click();
    await expect(page.locator('.ed-row')).toContainText('Draft');
    await page.getByRole('button', { name: 'Send to customer' }).click();
    await page.locator('.swal2-confirm').click();
    await expect(page.locator('.ed-row')).toContainText('Sent');

    await page.screenshot({ path: 'test-results/shots/ledger-agreement.png', fullPage: true });

    // and the link the customer opens
    await page.getByRole('button', { name: 'New link' }).click();
    const link: string = await page.locator('input[aria-label="Customer link"]').inputValue();

    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const customer = await context.newPage();
    const customerProblems = watch(customer);
    await customer.goto(link);
    await expect(customer.locator('.pt-agreement')).toContainText('E2E Venue');
    await customer.screenshot({ path: 'test-results/shots/portal-agreement-phone.png', fullPage: true });

    // pays first: held back until the agreement is signed
    await customer.getByRole('button', { name: 'Pay now' }).click();
    await expect(customer.locator('body')).toContainText('your payment has been received', { timeout: 20_000 });
    expect((await a.get(`/Events/${eventId}`)).eventStatusId, 'not confirmed while the agreement is unsigned').toBe(0);

    // then signs
    await customer.locator('input[name=signName]').fill('E2E Customer');
    await customer.locator('input[name=signAgree]').check();
    await customer.getByRole('button', { name: 'Sign agreement' }).click();
    await expect(customer.locator('body')).toContainText('Signed by E2E Customer');
    expect((await a.get(`/Events/${eventId}`)).eventStatusId, 'signing confirms it').toBe(2);

    // the files open for the customer
    const href = await customer.locator('.pt-pdf').first().getAttribute('href');
    const file = await customer.request.get(href!);
    expect(file.status()).toBe(200);
    expect(file.headers()['content-type']).toContain('application/pdf');
    expect((await file.body()).subarray(0, 5).toString()).toBe('%PDF-');
    expect(customerProblems.failed).toEqual([]);
    await context.close();

    // staff see it signed
    await page.reload();
    await expect(page.locator('.ed-row')).toContainText('signed by E2E Customer');
    expect(problems.failed).toEqual([]);
  });
});
