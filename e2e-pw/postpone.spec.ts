import { test, expect } from '@playwright/test';
import { api, iso, signIn, signInQuick, watch } from './helpers';

// Backlog T36: a booking moves to another date in one step from its payments page. The dialog says whether the new date is free,
// shows the payment plan before and after, refuses a date another confirmed booking holds, and the move takes the instalments with it.
// GAP-03: a seller whose edits wait for approval asks for the move from the same dialog, and approving it in Approvals makes the move.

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
  await page.goto(`/#/payments/event/${id}`);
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

test('a seller asks for a move, the booking stays until it is approved, and approving it moves the booking and its plan', async ({ page, browser }) => {
  test.setTimeout(120_000);
  const day = 700 + (Date.now() % 50);
  const id = await confirmedBooking(day, '6');
  const guest = (await a.get(`/Events/${id}`)).guestName as string;

  await signIn(page, 'e2e_seller');   // events.edit.request: their changes wait for approval
  const problems = watch(page);
  await page.goto(`/#/bookings/${id}`);
  await page.getByRole('button', { name: 'Request a move…' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('.ui-note.ui-warn').first()).toContainText('goes for approval');
  await dialog.getByLabel('New first day').fill(iso(day + 10));
  await expect(dialog.getByText('The new date is free.')).toBeVisible({ timeout: 15_000 });
  await dialog.getByLabel(/Why is the date changing/).fill('The family asked for a later date');
  await dialog.getByRole('button', { name: 'Send for approval' }).click();
  await expect(page.locator('.toast-item', { hasText: 'Sent for approval' })).toBeVisible();

  expect(String((await a.get(`/Events/${id}`)).eventDate).slice(0, 10), 'the booking stays on its date until approved').toBe(iso(day));
  const pending = await a.get('/EventChangeRequests?status=pending');
  const request = pending.pending.find((r: any) => r.eventsId === id);
  expect(request?.kind, 'a move request waits').toBe('Move');
  expect(problems.failed).toEqual([]);

  // someone who decides requests approves it on the approvals screen
  const context = await browser.newContext();
  const admin = await context.newPage();
  await signInQuick(admin);
  await admin.goto('/#/settings/approvals');
  const row = admin.locator('tr.cr-row', { hasText: guest });
  await expect(row.locator('.cr-kind')).toHaveText('Move');
  await row.click();
  const review = admin.getByRole('dialog');
  await expect(review.getByRole('heading', { name: /Move requested/ })).toBeVisible();
  await expect(review.locator('.cr-move')).toContainText('The family asked for a later date');
  await review.getByRole('button', { name: 'Approve the move' }).click();
  await expect(admin.locator('.toast-item', { hasText: 'Approved' })).toBeVisible();
  await context.close();

  expect(String((await a.get(`/Events/${id}`)).eventDate).slice(0, 10)).toBe(iso(day + 10));
  const ledger = await a.get(`/Payments/event/${id}`);
  expect(String(ledger.plan.find((p: any) => p.label === 'Balance').dueDate).slice(0, 10), 'the plan moved with it').toBe(iso(day + 3));
  expect(problems.errors).toEqual([]);
});
