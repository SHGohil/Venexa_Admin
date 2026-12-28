import { test, expect, Page } from '@playwright/test';
import { api, bookFree, iso, signInQuick } from './helpers';

// UI-04: on a tablet, and in a narrow column on a laptop, a list shows every amount and every button of its rows.

const LONG = 'Venkatanarasimharajuvaripetaconstructions';   // one unbroken word, as wide as a name gets

/** A confirmed booking with an invoice and three kinds of payment, an open one with a follow-up, and a cancelled one. */
async function longName(): Promise<number> {
  const a = api();
  const stamp = Date.now() % 100_000_000;
  const booking = {
    eventDate: `${iso(620 + stamp % 90)}T00:00:00`, personName: 'E2E Exec', guestName: LONG, phonenumber: `94${String(stamp).padStart(8, '0')}`,
    venueIds: '4', eventTypeId: 1, eventTimeIds: '2', eventStatusId: 1, eventFoodtypeId: 1, comment: 'e2e', guestCount: 250,
  };
  const open = await bookFree(a, booking);
  await a.post('/FollowUps', { eventsId: open.eventsId, dueDate: iso(0), type: 'call', note: 'First call: thank them, and ask about the date, the guests and the budget.' });
  const cancelled = await bookFree(a, { ...booking, eventStatusId: 2 });
  await a.post(`/Cancellations/event/${cancelled.eventsId}`, { reason: 'The family moved the wedding to another city.', chargePercent: 25 });
  const { eventsId } = await bookFree(a, { ...booking, eventStatusId: 2 });
  await a.post('/Settings/business', { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });
  const quote = await a.post('/Quotes', { eventsId, customerName: LONG, lines: [{ description: 'Hall rent', quantity: 1, unitPrice: 1350000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' }] });
  await a.post(`/Quotes/${quote.quoteId}/send`);
  await a.post(`/Quotes/${quote.quoteId}/accept`);
  const paymentModeId = (await a.get('/PaymentModes')).find((m: any) => m.isActive !== false).paymentModeId;
  await a.post('/Payments', { eventsId, paymentModeId, amount: 744785.4, reference: 'NEFT-HDFCN52026122400981234441230045' });
  await a.post('/Payments', { eventsId, paymentModeId, amount: 100000, tdsAmount: 10000, tdsSection: '194C' });
  await a.post('/Payments', { eventsId, paymentModeId, amount: 50000, kind: 'Deposit' });
  await a.post('/Invoices', { quoteId: quote.quoteId });
  return eventsId;
}

/** What a person cannot see without sliding: text or buttons of a row past the right-hand edge of its table. */
const outOfSight = (page: Page) => page.evaluate(() => Array.from(document.querySelectorAll('.ui-table-wrap')).filter(w => w.getClientRects().length).flatMap(wrap => {
  const edge = Math.min(wrap.getBoundingClientRect().right, window.innerWidth) + 1;
  const cells = Array.from(wrap.querySelectorAll('td, td button, td a')).filter(e => e.getClientRects().length && e.getBoundingClientRect().right > edge);
  return [...cells.map(e => (e.textContent ?? '').trim().slice(0, 30)), ...(wrap.scrollWidth > wrap.clientWidth + 1 ? [`slides ${wrap.scrollWidth - wrap.clientWidth}px`] : [])];
}));

test('on a tablet every amount and button of a list shows, also beside a very long name', async ({ page }) => {
  test.setTimeout(90_000);
  const id = await longName();
  await signInQuick(page);
  const problems: string[] = [];
  for (const path of ['/dashboard', '/follow-ups', '/daily-report', '/invoices', '/payments', '/payments/received', '/cancellations', '/settings/approvals', `/payments/event/${id}`]) {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto(`/#${path}`);
    await page.waitForLoadState('networkidle');
    await expect(page.locator('.ui-skeleton')).toHaveCount(0);
    if (path !== '/settings/approvals') await expect(page.locator('.ui-table-wrap td').first(), path).toBeVisible();   // no request may be waiting
    for (const [width, height] of [[1024, 768], [844, 390], [768, 1024]]) {
      await page.setViewportSize({ width, height });
      const hidden = await outOfSight(page);
      if (hidden.length) problems.push(`${path} at ${width}: ${hidden.slice(0, 4).join(', ')}`);
    }
  }
  expect(problems).toEqual([]);
});

test('on a laptop the entries of a booking show their buttons, and a list that fits stays a table', async ({ page }) => {
  const id = await longName();
  await page.setViewportSize({ width: 1366, height: 768 });
  await signInQuick(page);
  await page.goto(`/#/payments/event/${id}`);
  await expect(page.getByRole('button', { name: 'Add certificate' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reverse' })).toHaveCount(3);
  expect(await outOfSight(page)).toEqual([]);

  await page.goto('/#/follow-ups');
  await expect(page.getByRole('columnheader', { name: 'What to do' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reschedule' }).first()).toBeVisible();
  expect(await outOfSight(page)).toEqual([]);
});

test('Follow-ups fits a laptop with the widest words and dates it can show', async ({ page }) => {
  // September is written with four letters, so its dates are the widest; a due date, "WhatsApp" and a long name beside it
  const a = api();
  const year = new Date().getFullYear() + 1;
  const { eventsId } = await bookFree(a, {
    eventDate: `${year + 1}-09-01T00:00:00`, personName: 'E2E Exec', guestName: LONG, phonenumber: `94${String(Date.now() % 100_000_000).padStart(8, '0')}`,
    venueIds: '4', eventTypeId: 1, eventTimeIds: '2', eventStatusId: 1, eventFoodtypeId: 1, comment: 'e2e', guestCount: 250,
  });
  await a.post('/FollowUps', { eventsId, dueDate: `${year}-09-28`, type: 'whatsapp', note: 'First call: thank them, and ask about the date, the guests and the budget.' });
  await signInQuick(page);
  await page.goto('/#/follow-ups?tab=upcoming');
  await expect(page.getByRole('row', { name: LONG }).getByText(`28 Sept ${year}`).first()).toBeVisible();
  const slides: string[] = [];
  for (const width of [1280, 1366, 1440, 1536]) {
    await page.setViewportSize({ width, height: 768 });
    const px = await page.locator('.fu-table').evaluate(t => t.parentElement!.scrollWidth - t.parentElement!.clientWidth);
    if (px > 0) slides.push(`${px}px at ${width}`);
  }
  expect(slides).toEqual([]);
});

test('a table that still does not fit keeps its buttons in sight and shades its edge until the end', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await signInQuick(page);
  await page.goto('/#/settings/rate-card');
  const wrap = page.locator('.ui-table-wrap').first();
  const cell = wrap.locator('td.ui-actions-cell').first();
  await expect(cell).toBeVisible();
  const shade = () => cell.evaluate(c => getComputedStyle(c, '::before').backgroundImage);
  expect(await shade(), 'no shade while the table fits').toBe('none');

  await page.addStyleTag({ content: 'html.vx-luxe .ui-table { min-width: 1500px }' });
  await expect.poll(shade).toContain('gradient');
  const edges = await cell.evaluate(c => [c.getBoundingClientRect().right, c.closest('.ui-table-wrap')!.getBoundingClientRect().right]);
  expect(Math.abs(edges[0] - edges[1]), 'the buttons are at the edge').toBeLessThanOrEqual(1);
  await wrap.evaluate(w => { w.scrollLeft = w.scrollWidth; });
  await expect.poll(shade, 'nothing more to the right').toBe('none');
});
