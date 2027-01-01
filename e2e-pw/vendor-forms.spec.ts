import { Page, expect, test } from '@playwright/test';
import { api, bookFree, iso, signInQuick } from './helpers';

// UI-12 (23 Dec 2026): the vendor form and the bill form marked no field, and said one thing at a time under the form.
const a = api();
const run = Date.now().toString().slice(-6);
const box = (page: Page) => page.locator('.cdk-dialog-container');

test.describe('the vendor forms', () => {
  test('a vendor: every mistake is said under its field, a refusal keeps the text, and closing with typed text asks', async ({ page }) => {
    await signInQuick(page);
    await page.goto('/#/vendors');
    await page.getByRole('button', { name: 'Add a vendor' }).click();
    await box(page).getByLabel('Email').fill('nope');
    await box(page).getByLabel('GSTIN').fill('123');
    await box(page).getByLabel('PAN').fill('xx');
    await box(page).getByRole('button', { name: 'Save' }).click();
    await expect(box(page).locator('.ui-err')).toHaveText(["Give the vendor's name.", 'Enter a valid email address.', '15 characters, like 27ABCDE1234F1Z5.', '10 characters, like ABCDE1234F.']);
    await expect(box(page).getByLabel('Name')).toBeFocused();

    await box(page).getByLabel('Name').fill(`E2E Vendor ${run}`);
    await box(page).getByLabel('Email').fill('vendor@tests.invalid');
    await box(page).getByLabel('GSTIN').fill('27abcde1234f1z5');
    await box(page).getByLabel('PAN').fill('');
    await box(page).getByRole('button', { name: 'Save' }).click();
    await expect(box(page)).toHaveCount(0);
    const saved = (await a.get(`/Vendors?search=E2E%20Vendor%20${run}`))[0];
    expect(saved).toMatchObject({ gstin: '27ABCDE1234F1Z5', pan: 'ABCDE1234F', email: 'vendor@tests.invalid' });

    await page.getByRole('button', { name: 'Add a vendor' }).click();
    await box(page).getByLabel('Name').fill(`E2E Vendor ${run}`);
    await box(page).getByRole('button', { name: 'Save' }).click();
    await expect(box(page).getByRole('alert')).toHaveText(`There is already a vendor called E2E Vendor ${run}.`);
    await expect(box(page).getByLabel('Name')).toHaveValue(`E2E Vendor ${run}`);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Leave without saving' }).click();
    await expect(box(page)).toHaveCount(0);
  });

  test("a vendor's bill and an advance: the mistakes together, then each is recorded once", async ({ page }) => {
    const day = `${iso(643)}T00:00:00`;
    const { eventsId } = await bookFree(a, { eventDate: day, eventEndDate: day, personName: 'E2E Exec', guestName: 'E2E Vendor Forms', phonenumber: `98550${run.slice(-5)}`, venueIds: '3', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 2, eventFoodtypeId: 1, comment: 'e2e', guestCount: 100 });
    const category = (await a.get('/Vendors/options')).categories[0];
    const { vendorId } = await a.post('/Vendors', { name: `E2E No GST ${run}`, category });
    const costs = () => a.get(`/Vendors/event/${eventsId}`);
    await signInQuick(page);
    await page.goto(`/#/bookings/${eventsId}`);

    await page.getByRole('button', { name: "Add a vendor's bill" }).click();
    await box(page).getByLabel('Bill date').fill('');
    await box(page).getByRole('button', { name: 'Record the bill' }).click();
    await expect(box(page).locator('.ui-err')).toHaveText(['Choose the vendor.', 'Give the date on the bill.', 'Give the bill number, or write "none" if it has none.', 'Give the value before GST.']);
    await box(page).locator('select[name=vendorId]').selectOption({ label: `E2E No GST ${run} · ${category}` });
    await expect(box(page).getByLabel('GST on the bill')).toBeDisabled();   // no GSTIN: nothing to claim
    await box(page).getByLabel('Bill date').fill(iso(-2));
    await box(page).getByLabel('Bill number').fill(`F-${run}`);
    await box(page).getByLabel('Value before GST').fill('12000.50');
    await expect(box(page).locator('.ui-err')).toHaveCount(0);   // each message goes as its field is put right
    await expect(box(page).locator('.evc-total')).toContainText('12,000.50');
    await box(page).getByRole('button', { name: 'Record the bill' }).click();
    await expect(box(page)).toHaveCount(0);
    expect((await costs()).bills).toMatchObject([{ vendorId, billNumber: `F-${run}`, taxable: 12000.5, gst: 0 }]);

    await page.getByRole('button', { name: 'Pay an advance' }).click();
    await box(page).getByRole('button', { name: 'Record the advance' }).click();
    await expect(box(page).locator('.ui-err')).toHaveText(['Choose the vendor.', 'Enter the total of the advance.']);
    await box(page).locator('select[name=vendorId]').selectOption({ label: `E2E No GST ${run} · ${category}` });
    await box(page).getByLabel('Total before TDS').fill('500');
    await box(page).getByRole('button', { name: 'Record the advance' }).click();
    await expect(box(page)).toHaveCount(0);
    expect((await costs()).advances).toMatchObject([{ vendorId, payment: { amount: 500, tdsAmount: 0 } }]);
  });
});
