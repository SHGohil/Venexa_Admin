import { test, expect } from '@playwright/test';
import { api, iso, signInQuick, watch, bookFree } from './helpers';

// A seasonal price and a package, from the settings page to the quote editor.

const a = api();
let counter = 0;
const unique = (): number => (Date.now() % 100000) * 10 + (counter++ % 10);

test('a package goes onto a quote with the seasonal price and the booking\'s guest count', async ({ page }) => {
  const n = unique();
  const itemName = `E2E Season Hall ${n}`;
  const packageName = `E2E Gold ${n}`;
  const guest = `E2E Pricing Guest ${n}`;

  await a.post('/Settings/business', { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });
  const item = await a.post('/RateItems', { name: itemName, category: `E2E Cat ${n}`, unit: 'event', unitPrice: 80000, gstRate: 18, sacCode: '997212' });
  await a.post('/Pricing/rules', { name: `E2E Wedding season ${n}`, startDate: iso(320), endDate: iso(360), percent: 25, rateItemId: item.rateItemId });
  await a.post('/Pricing/packages', {
    name: packageName,
    description: 'Hall and dinner',
    lines: [
      { rateItemId: item.rateItemId, description: itemName, quantity: 1, unitPrice: 80000, gstRate: 18, unit: 'event', sacCode: '997212' },
      { description: 'E2E Gold dinner', quantity: 1, perGuest: true, unitPrice: 900, gstRate: 5, unit: 'plate', sacCode: '996331' },
    ],
  });
  const e = await bookFree(a, {
    eventDate: `${iso(340)}T00:00:00`, eventEndDate: `${iso(340)}T00:00:00`, personName: 'E2E Exec', guestName: guest, phonenumber: `94${String(n).padStart(8, '0')}`,
    venueIds: '3', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 120,
  }, { keepDay: true });
  await a.post('/Quotes', { eventsId: e.eventsId, customerName: guest, lines: [] });

  await signInQuick(page);
  const problems = watch(page);

  // the settings page lists both
  await page.goto('/#/settings/pricing');
  await expect(page.locator('app-pricing')).toContainText(`E2E Wedding season ${n}`);
  await expect(page.locator('app-pricing')).toContainText('+25%');
  await page.getByRole('tab', { name: /Packages/ }).click();
  await expect(page.locator('app-pricing')).toContainText(packageName);
  await expect(page.locator('app-pricing')).toContainText('per guest');

  // the quote editor takes the package priced for the booking's day
  await page.goto('/#/quotes');
  await page.getByLabel('Search quotes').fill(guest);
  await page.locator('.qt-row').first().click();
  await page.getByLabel('Add a package').selectOption({ label: packageName });
  await expect(page.getByLabel('Price').first()).toHaveValue('100000');          // 80,000 plus the 25% season
  await expect(page.getByLabel('Quantity').nth(1)).toHaveValue('120');            // one plate per guest
  await expect(page.getByLabel('Price').nth(1)).toHaveValue('900');
  expect(problems.failed).toEqual([]);
});
