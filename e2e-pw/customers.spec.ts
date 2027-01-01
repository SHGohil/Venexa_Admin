import { expect, test } from '@playwright/test';
import { api, bookFree, iso, signInQuick } from './helpers';

const a = api();
const stamp = () => Date.now().toString().slice(-7);

/** A confirmed booking of this customer over these days (days from today). */
const confirmed = (guestName: string, phonenumber: string, first: number, last: number) => bookFree(a, {
  eventDate: `${iso(first)}T00:00:00`, eventEndDate: `${iso(last)}T00:00:00`, personName: 'E2E Exec', guestName, phonenumber,
  venueIds: '6', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 2, eventFoodtypeId: 1, comment: 'e2e', guestCount: 60,
}, { keepDay: true });

// CUST-01 (31 Dec 2026): "+91 98…" and "098…" found nobody, because the numbers are stored as their ten digits.
test('a customer is found by phone number in every usual form', async ({ page }) => {
  const n = stamp(), name = `E2E Prefix ${n}`, phone = `986${n}`;
  await a.post('/Customers', { name, phone });
  await signInQuick(page);
  await page.goto('/#/customers');
  const search = page.getByLabel('Search customers'), rows = page.locator('tr.cu-row');
  for (const typed of [`+91 ${phone}`, `0${phone}`, `91${phone}`, `+91-${phone.slice(0, 5)}-${phone.slice(5)}`, phone]) {
    await search.fill('nobody at all');
    await expect(rows).toHaveCount(0);
    await search.fill(typed);
    await expect(rows, typed).toHaveCount(1);
    await expect(rows).toContainText(name);
  }
});

// CUST-02 (31 Dec 2026): it read "Completed" from its second day on, as the window was not told the last day.
test('a booking of several days reads Confirmed until its last day is over', async ({ page }) => {
  const n = stamp(), name = `E2E Expo ${n}`, phone = `987${n}`;
  await confirmed(name, phone, -4, -2);
  await confirmed(name, phone, -1, 1);
  await signInQuick(page);
  await page.goto(`/#/customers?q=${encodeURIComponent(name)}`);
  await page.locator('tr.cu-row', { hasText: name }).click();
  const box = page.locator('.cdk-dialog-container');
  await expect(box.locator('tr.ui-clickable app-status-badge')).toHaveText(['Confirmed', 'Completed']);

  // the same in the list of bookings that still have the old number
  await page.locator('#cuPhone').fill(`988${n}`);
  await box.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(box.locator('.cu-old app-status-badge')).toHaveText(['Confirmed']);
});
