import { test, expect } from '@playwright/test';
import { api, iso, signInQuick, watch } from './helpers';

// Backlog T36: a booking moves to another date in one step from its payments page. The dialog says whether the new date is free,
// shows the payment plan before and after, refuses a date another confirmed booking holds, and the move takes the instalments with it.

const a = api();

async function confirmedBooking(dayOffset: number, venue: string) {
  await a.post('/Settings/business', { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });
  const n = Date.now() % 100000;
  const e = await a.post('/Events', {
    eventDate: `${iso(dayOffset)}T00:00:00`, eventEndDate: `${iso(dayOffset)}T00:00:00`, personName: 'E2E Exec', guestName: `E2E Move ${n}`,
    phonenumber: `95${String(Date.now() % 100000000).padStart(8, '0')}`, venueIds: venue, eventTypeId: 1, eventTimeIds: '1', eventStatusId: 2, eventFoodtypeId: 1, comment: 'e2e', guestCount: 120,
  });
  const q = await a.post('/Quotes', { eventsId: e.eventsId, lines: [{ description: 'Hall rent', quantity: 1, unit: 'event', unitPrice: 100000, gstRate: 18, discountPercent: 0 }] });
  await a.post(`/Quotes/${q.quoteId}/send`);
  await a.post(`/Quotes/${q.quoteId}/accept`);
  await a.put(`/Payments/event/${e.eventsId}/plan`, { instalments: [
    { label: 'Advance', amount: 30000, dueDate: `${iso(1)}T00:00:00` },
    { label: 'Balance', amount: 88000, dueDate: `${iso(dayOffset - 7)}T00:00:00` },
  ] });
  return e.eventsId as number;
}

test('a booking moves to another date with its payment plan, and a taken date is refused', async ({ page }) => {
  test.setTimeout(120_000);
  const day = 600 + (Date.now() % 50);
  const id = await confirmedBooking(day, '6');
  const blocker = await a.post('/Events', {
    eventDate: `${iso(day + 3)}T00:00:00`, eventEndDate: `${iso(day + 3)}T00:00:00`, personName: 'E2E Exec', guestName: 'E2E Already there',
    phonenumber: `94${String(Date.now() % 100000000).padStart(8, '0')}`, venueIds: '6', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 2, eventFoodtypeId: 1, comment: 'e2e', guestCount: 50,
  });
  expect(blocker.eventsId).toBeGreaterThan(0);

  await signInQuick(page);
  const problems = watch(page, [/400 .*\/postpone$/]);
  await page.goto(`/#/admin/payments/event/${id}`);
  await page.getByRole('button', { name: 'Move to another date…' }).click();
  const dialog = page.getByRole('dialog');

  // a date another confirmed booking holds: said, and the move cannot be pressed
  await dialog.getByLabel('New first day').fill(iso(day + 3));
  await expect(dialog.locator('.ui-err').first()).toBeVisible({ timeout: 15_000 });
  await expect(dialog.getByRole('button', { name: 'Move the booking' })).toBeDisabled();

  // a free date: the plan shows both dates for the balance, the advance (not paid, due tomorrow) moves only as far as it can
  await dialog.getByLabel('New first day').fill(iso(day + 10));
  await expect(dialog.getByText('The new date is free.')).toBeVisible({ timeout: 15_000 });
  await expect(dialog.getByText('10 days later', { exact: false })).toBeVisible();
  const balance = dialog.locator('tr', { hasText: 'Balance' });
  await expect(balance.locator('td.mb-changed')).toBeVisible();
  await dialog.getByLabel(/Why is the date changing/).fill('Family asked for a later date');
  await dialog.getByRole('button', { name: 'Move the booking' }).click();
  await expect(page.locator('.toast-item', { hasText: 'Booking moved' })).toBeVisible();

  const moved = await a.get(`/Events/${id}`);
  expect(String(moved.eventDate).slice(0, 10)).toBe(iso(day + 10));
  const ledger = await a.get(`/Payments/event/${id}`);
  const balanceDue = ledger.plan.find((p: any) => p.label === 'Balance');
  expect(String(balanceDue.dueDate).slice(0, 10)).toBe(iso(day + 3));
  // the page reloads with the new date in its heading (dd MMM yyyy)
  const [y, m, d] = iso(day + 10).split('-');
  // en-IN writes September as "Sept"
  const month = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept?', 'Oct', 'Nov', 'Dec'][Number(m) - 1];
  await expect(page.getByText(new RegExp(`event on ${d} ${month} ${y}`))).toBeVisible();

  expect(problems.failed).toEqual([]);
  expect(problems.errors).toEqual([]);
});
