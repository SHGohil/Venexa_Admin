import { test, expect } from '@playwright/test';
import { API, api, bookFree, iso, signInQuick, watch } from './helpers';

// The optional features chosen on 07 Dec 2026: re-pricing old drafts (G-19), report comparisons and the event-type breakdown (G-39),
// and the customer's other bookings and "Add to calendar" on the customer page (G-40).

const a = api();
let counter = 0;
const unique = (): number => (Date.now() % 100000) * 10 + (counter++ % 10);

async function enquiry(guest: string, day: number, phone: string): Promise<{ eventsId: number; day: string }> {
  return bookFree(a, {
    eventDate: `${iso(day)}T00:00:00`, personName: 'E2E Exec', guestName: guest, phonenumber: phone,
    venueIds: '4', eventTypeId: 1, eventTimeIds: '3', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 60,
  }, { keepDay: true });
}

test('a season added after a draft was priced shows the draft, and Re-price takes today\'s price (G-19)', async ({ page }) => {
  await a.post('/Settings/business', { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });
  const item = `E2E Reprice Hall ${unique()}`;
  const rate = await a.post('/RateItems', { name: item, category: 'Hall', unit: 'event', unitPrice: 50000, gstRate: 18, sacCode: '997212' });
  const e = await enquiry(`E2E Reprice ${unique()}`, 340, `97${String(unique()).padStart(8, '0')}`);
  const q = await a.post('/Quotes', { eventsId: e.eventsId, lines: [{ description: item, quantity: 1, unitPrice: 50000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' }] });
  await a.post('/Pricing/rules', { name: 'E2E peak', startDate: `${e.day}T00:00:00`, endDate: `${e.day}T00:00:00`, percent: 10, rateItemId: rate.rateItemId });

  await signInQuick(page);
  const problems = watch(page);
  await page.goto('/#/quotes');
  await page.locator('.qt-stale').getByRole('button', { name: 'Review' }).click();
  const row = page.locator('.qt-stale-row', { hasText: q.number });
  await expect(row).toContainText('₹55,000.00');
  await row.getByRole('button', { name: 'Re-price' }).click();
  await expect(page.locator('.toast-item', { hasText: 'now uses today\'s rate card' })).toBeVisible();
  expect((await a.get(`/Quotes/${q.quoteId}`)).lines[0].unitPrice).toBe(55000);
  expect(problems.failed).toEqual([]);
});

test('Business reports compare with an earlier period and break enquiries down by event type (G-39)', async ({ page }) => {
  await signInQuick(page);
  const problems = watch(page);
  await page.goto('/#/insights');
  await expect(page.locator('.in-stats').first()).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.in-delta').first()).toContainText('vs the period before');
  await page.locator('#inCompare').selectOption({ label: 'Same period last year' });
  await expect(page.locator('.in-delta').first()).toContainText('vs same period last year');
  await page.locator('#inCompare').selectOption({ label: 'Nothing' });
  await expect(page.locator('.in-delta')).toHaveCount(0);

  await page.getByRole('tab', { name: 'Event types' }).click();
  await expect(page.locator('.in-sortable th').first()).toContainText('Event type');
  expect(problems.failed).toEqual([]);
});

test('the customer page lists the customer\'s other bookings and adds this one to a calendar (G-40)', async ({ browser }) => {
  await a.post('/Settings/portal', { enabled: true, advancePercent: 25 });
  const phone = `96${String(unique()).padStart(8, '0')}`;
  const main = await enquiry(`E2E Account Main ${unique()}`, 350, phone);
  const otherName = `E2E Account Other ${unique()}`;
  await enquiry(otherName, 352, phone);
  const link = await a.post('/PortalLinks', { eventsId: main.eventsId, days: 30 });

  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const customer = await ctx.newPage();
  const problems = watch(customer);
  await customer.goto(`/#/portal/${link.token}`);
  await expect(customer.locator('#pt-others')).toContainText(otherName);
  await expect(customer.locator('#pt-others')).toContainText('Enquiry received');
  const cal = customer.getByRole('link', { name: 'Add to calendar' });
  await expect(cal).toHaveAttribute('href', `${API}/portal/${link.token}/calendar.ics`);
  const ics = await fetch(`${API}/portal/${link.token}/calendar.ics`);
  expect(ics.status).toBe(200);
  expect(await ics.text()).toContain('BEGIN:VEVENT');
  expect(problems.failed).toEqual([]);
  await ctx.close();
});
