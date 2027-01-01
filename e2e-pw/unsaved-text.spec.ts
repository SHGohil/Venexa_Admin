import { Page, expect, test } from '@playwright/test';
import { api, bookFree, iso, signInQuick } from './helpers';

// UI-07 (23 Dec 2026): a notice typed on the Privacy page was lost by one click in the menu, and any half-filled window by the browser's
// Back, a typed address or a reload. Every way out asks now, and Stay keeps the text.
const a = api();
const box = (page: Page) => page.locator('.cdk-dialog-container');
const question = (page: Page) => page.locator('.swal2-popup', { hasText: 'Leave without saving?' });
const back = (page: Page) => page.evaluate(() => history.back());

async function stay(page: Page): Promise<void> {
  await expect(question(page)).toBeVisible();
  await page.getByRole('button', { name: 'Stay' }).click();
  await expect(question(page)).toHaveCount(0);
}

/** Reloads, and answers whether the browser asked; the page is kept. */
async function browserAsks(page: Page): Promise<boolean> {
  const asked = page.waitForEvent('dialog', { timeout: 4000 }).then(async d => { const type = d.type(); await d.dismiss(); return type === 'beforeunload'; }, () => false);
  await page.evaluate(() => { setTimeout(() => location.reload()); });
  return asked;
}

test.describe('typed text is not lost', () => {
  test('the Privacy notice: the menu, Back and a reload ask; once saved nothing does', async ({ page }) => {
    const before = await a.get('/Settings/privacy');
    await signInQuick(page);
    await page.goto('/#/customers');
    await page.goto('/#/settings/privacy');
    const notice = page.locator('#psNotice');
    const typed = `E2E unsaved ${Date.now()}`;
    await notice.click();
    await notice.fill(typed);
    await page.getByRole('link', { name: 'Dashboard' }).first().click();
    await stay(page);
    await back(page);
    await stay(page);
    expect(await browserAsks(page)).toBe(true);
    await expect(notice).toHaveValue(typed);
    await expect(page).toHaveURL(/settings\/privacy$/);

    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.locator('.toast-item')).toContainText('Saved');
    await page.getByRole('link', { name: 'Dashboard' }).first().click();
    await expect(page).toHaveURL(/dashboard/);
    await expect(question(page)).toHaveCount(0);
    await a.post('/Settings/privacy', { noticeText: before.noticeText, enquiryRetentionMonths: before.enquiryRetentionMonths, bookedRetentionYears: before.bookedRetentionYears });
  });

  test('a window: Back, a typed address and a reload ask, Leave goes, and one with nothing typed just closes', async ({ page }) => {
    const day = `${iso(644)}T00:00:00`;
    const { eventsId } = await bookFree(a, { eventDate: day, eventEndDate: day, personName: 'E2E Exec', guestName: 'E2E Unsaved', phonenumber: `98560${Date.now().toString().slice(-5)}`, venueIds: '3', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 2, eventFoodtypeId: 1, comment: 'e2e', guestCount: 100 });
    await signInQuick(page);
    await page.goto('/#/quotes');
    await page.goto('/#/customers');
    await page.goto(`/#/bookings/${eventsId}`);
    const addBill = page.getByRole('button', { name: "Add a vendor's bill" });
    await addBill.click();
    const number = box(page).getByLabel('Bill number');
    await number.click();
    await number.fill('F-77');
    await back(page);
    await expect(question(page)).toBeVisible();
    await back(page);   // pressed again while it asks: still one question
    await expect(page.locator('.swal2-popup')).toHaveCount(1);
    await stay(page);
    await page.evaluate(() => { location.hash = '#/calendar'; });
    await stay(page);
    expect(await browserAsks(page)).toBe(true);
    await expect(number).toHaveValue('F-77');
    await expect(page).toHaveURL(new RegExp(`bookings/${eventsId}$`));

    await page.evaluate(() => { location.hash = '#/customers'; });
    await page.getByRole('button', { name: 'Leave without saving' }).click();
    await expect(page).toHaveURL(/customers$/);
    await expect(box(page)).toHaveCount(0);

    await page.goto(`/#/bookings/${eventsId}`);
    await addBill.click();
    await expect(box(page)).toBeVisible();
    await back(page);
    await expect(page).toHaveURL(/customers$/);
    await expect(box(page)).toHaveCount(0);
    await expect(question(page)).toHaveCount(0);
  });

  test('the final guest count: Cancel, the menu, Back, Edit booking and a reload ask; untouched or saved nothing does', async ({ page }) => {
    const day = `${iso(0)}T00:00:00`;
    const { eventsId } = await bookFree(a, { eventDate: day, eventEndDate: day, personName: 'E2E Exec', guestName: 'E2E Final Count', phonenumber: `98570${Date.now().toString().slice(-5)}`, venueIds: '7', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 2, eventFoodtypeId: 1, comment: 'e2e', guestCount: 100 }, { keepDay: true });
    await a.post('/Settings/business', { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });
    const { quoteId } = await a.post('/Quotes', { eventsId, lines: [{ description: 'Veg plate', quantity: 100, unitPrice: 500, gstRate: 5, discountPercent: 0, unit: 'plate', sacCode: '996334' }] });
    await a.post(`/Quotes/${quoteId}/send`);
    await a.post(`/Quotes/${quoteId}/accept`);
    await a.post('/Invoices', { quoteId });
    await signInQuick(page);
    await page.goto('/#/customers');
    await page.goto(`/#/bookings/${eventsId}`);
    const record = page.getByRole('button', { name: 'Record the final count' });
    const form = page.getByRole('form', { name: 'Record the final count' });
    const served = page.getByLabel('Served: Veg plate');

    await record.click();
    await form.getByRole('button', { name: 'Cancel' }).click();   // nothing typed: no question
    await expect(form).toHaveCount(0);
    await expect(question(page)).toHaveCount(0);

    await record.click();
    await served.fill('90');
    await form.getByRole('button', { name: 'Cancel' }).click();
    await stay(page);
    await page.getByRole('link', { name: 'Dashboard' }).first().click();
    await stay(page);
    await back(page);
    await stay(page);
    for (const button of ['Edit booking', 'Edit booking…']) {   // at the top and beside the details
      await page.getByRole('button', { name: button, exact: true }).click();
      await stay(page);
    }
    await expect(box(page)).toHaveCount(0);
    expect(await browserAsks(page)).toBe(true);
    await expect(served).toHaveValue('90');
    await expect(page).toHaveURL(new RegExp(`bookings/${eventsId}$`));

    await page.getByRole('button', { name: 'Edit booking', exact: true }).click();
    await page.getByRole('button', { name: 'Leave without saving' }).click();
    await expect(box(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(box(page)).toHaveCount(0);
    await expect(form).toHaveCount(0);

    await record.click();
    await served.fill('90');
    await form.getByRole('button', { name: 'Save the count' }).click();
    await expect(form).toHaveCount(0);
    await page.getByRole('link', { name: 'Dashboard' }).first().click();
    await expect(page).toHaveURL(/dashboard/);
    await expect(question(page)).toHaveCount(0);
  });

  // CUST-03: both closed the window at once and the note was gone; only Cancel asked.
  test('a customer: New enquiry and a booking in the list ask too; with nothing typed they just open', async ({ page }) => {
    const stamp = Date.now().toString().slice(-7);
    const guest = `E2E Note ${stamp}`, day = `${iso(648)}T00:00:00`;
    const { eventsId } = await a.post('/Events', { eventDate: day, eventEndDate: day, personName: 'E2E Exec', guestName: guest, phonenumber: `985${stamp}`,
      venueIds: '2', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 40 });
    await signInQuick(page);
    const open = async () => {
      await page.goto('/#/dashboard');
      await page.goto(`/#/customers?q=${encodeURIComponent(guest)}`);
      await page.locator('tr.cu-row', { hasText: guest }).click();
      await expect(box(page)).toBeVisible();
    };
    const booking = box(page).locator('tr.ui-clickable'), enquiry = page.getByRole('button', { name: 'New enquiry for this customer' });
    const notes = page.locator('#cuNotes');

    await open();
    await notes.fill('Likes the lawn');
    for (const way of [enquiry, booking]) {
      await way.click();
      await stay(page);
      await expect(notes).toHaveValue('Likes the lawn');
    }
    await booking.click();
    await page.getByRole('button', { name: 'Leave without saving' }).click();
    await expect(page).toHaveURL(new RegExp(`bookings/${eventsId}$`));
    await expect(box(page)).toHaveCount(0);

    await open();
    await expect(notes, 'left without saving').toHaveValue('');
    await enquiry.click();
    await expect(page).toHaveURL(/daily-query\?name=/);
    await expect(question(page)).toHaveCount(0);
    await expect(box(page)).toHaveCount(0);
  });
});
