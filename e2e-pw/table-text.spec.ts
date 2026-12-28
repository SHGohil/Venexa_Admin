import { test, expect, Page } from '@playwright/test';
import { api, bookFree, iso, signInQuick } from './helpers';

// UI-21, 22, 26, 27: the text of a list can be read: no split words or numbers, room for sentences, long names inside the screen.

const LONG = 'Venkatanarasimharajuvaripetaconstructions';   // one unbroken word, as wide as a name gets

/** A confirmed booking with an invoice, a payment, a credit note and an overdue instalment, and an open one with a follow-up. */
async function booked(guestName: string): Promise<number> {
  const a = api();
  const stamp = Date.now() % 100_000_000;
  const booking = {
    eventDate: `${iso(500 + stamp % 90)}T00:00:00`, personName: 'Krishnamurthy', guestName, phonenumber: `93${String(stamp).padStart(8, '0')}`,
    venueIds: '4', eventTypeId: 1, eventTimeIds: '2', eventFoodtypeId: 1, comment: 'e2e', guestCount: 250,
  };
  const open = await bookFree(a, { ...booking, eventStatusId: 1 });
  await a.post('/FollowUps', { eventsId: open.eventsId, dueDate: iso(0), type: 'call', note: 'First call: thank them, and ask about the date, the guests and the budget.' });
  const { eventsId } = await bookFree(a, { ...booking, eventStatusId: 2 });
  await a.post('/Settings/business', { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });
  const line = { description: 'Hall rent', quantity: 1, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' };
  const quote = await a.post('/Quotes', { eventsId, customerName: guestName, lines: [{ ...line, unitPrice: 1350000 }] });
  await a.post(`/Quotes/${quote.quoteId}/send`);
  await a.post(`/Quotes/${quote.quoteId}/accept`);
  const invoice = await a.post('/Invoices', { quoteId: quote.quoteId });
  await a.post('/CreditNotes', { invoiceId: invoice.invoiceId, reason: 'E2E goodwill', lines: [{ ...line, unitPrice: 1000 }] });
  const paymentModeId = (await a.get('/PaymentModes')).find((m: any) => m.isActive !== false).paymentModeId;
  await a.post('/Payments', { eventsId, paymentModeId, amount: 744785.4 });
  await a.put(`/Payments/event/${eventsId}/plan`, { instalments: [{ label: 'Advance', amount: 800000, dueDate: iso(-3) }, { label: 'Balance', amount: 700000, dueDate: iso(30) }] });
  return eventsId;
}

async function open(page: Page, path: string): Promise<void> {
  await page.goto(`/#${path}`);
  await page.waitForLoadState('networkidle');
  await expect(page.locator('.ui-skeleton')).toHaveCount(0);
  await expect(page.locator('.ui-table-wrap td').first(), path).toBeVisible();
}

/** The words that fit `like` and are drawn over more than one line. */
const broken = (page: Page, selector: string, like: RegExp) => page.evaluate(([sel, source]) => {
  const found = new Set<string>(); const range = document.createRange();
  document.querySelectorAll(sel).forEach(root => {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
      for (const word of n.data.matchAll(/\S+/g)) {
        if (!new RegExp(source).test(word[0])) continue;
        range.setStart(n, word.index!); range.setEnd(n, word.index! + word[0].length);
        const lines = Array.from(range.getClientRects()).filter(r => r.width > 0);
        if (lines.length > 1 && lines[lines.length - 1].top - lines[0].top > 4) found.add(word[0]);
      }
    }
  });
  return Array.from(found);
}, [selector, like.source] as [string, string]);

test('a document number and an amount stay on one line', async ({ page }) => {
  test.setTimeout(90_000);
  const id = await booked('E2E Numbers');
  await signInQuick(page);
  const problems: string[] = [];
  for (const path of ['/invoices', '/quotes', '/payments/received', '/credit-notes', `/payments/event/${id}`, `/bookings/${id}`]) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await (path.startsWith('/bookings') ? page.goto(`/#${path}`).then(() => expect(page.locator('.evc-stats dd').first()).toBeVisible()) : open(page, path));
    for (const width of [1440, 1366, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      const words = await broken(page, '.ui-table td, .ui-stats dd', /^(INV|QT|CN|RCPT)\/|^[₹−-]?₹?[\d,]+\.\d\d$/);
      if (words.length) problems.push(`${path} at ${width}: ${words.slice(0, 3).join(', ')}`);
    }
  }
  expect(problems).toEqual([]);
});

test('a name is not split in the Owner column, and a follow-up note has room', async ({ page }) => {
  await booked('E2E Room');
  await page.setViewportSize({ width: 1366, height: 768 });
  await signInQuick(page);
  await open(page, '/confirmed-events?q=E2E%20Room');   // the list has pages
  await expect(page.locator('.bk-owner').filter({ hasText: 'Krishnamurthy' }).first()).toBeVisible();
  expect(await broken(page, '.bk-owner', /^(Krishnamurthy|manager|admin)$/)).toEqual([]);

  await open(page, '/follow-ups');
  const note = page.locator('td.ui-td-text').filter({ hasText: 'First call: thank them' }).first();
  expect(await note.evaluate(td => td.clientWidth), 'the note is not a narrow column').toBeGreaterThanOrEqual(200);
});

test('on a phone the red line of an overdue instalment is beside the text', async ({ page }) => {
  const id = await booked('E2E Overdue');
  await page.setViewportSize({ width: 390, height: 844 });
  await signInQuick(page);
  await open(page, `/payments/event/${id}`);
  const row = page.locator('tr.pl-row-late');
  await expect(row).toHaveCount(1);
  const drawn = await row.evaluate(tr => ({ row: getComputedStyle(tr).boxShadow, cell: getComputedStyle(tr.cells[0]).boxShadow, space: tr.cells[0].getBoundingClientRect().left - tr.getBoundingClientRect().left }));
  expect(drawn.row, 'the line is on the whole row').toContain('inset');
  expect(drawn.cell, 'and not over the label').toBe('none');
  expect(drawn.space, 'the text starts after the line').toBeGreaterThan(3);
});

test('on a phone a very long name wraps, with the phone number under it', async ({ page }) => {
  const id = await booked(LONG);
  await page.setViewportSize({ width: 390, height: 844 });
  await signInQuick(page);
  for (const path of [`/bookings/${id}`, `/payments/event/${id}`]) {
    await page.goto(`/#${path}`);
    await expect(page.locator('h1')).toContainText(LONG);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${path} does not slide`).toBeLessThanOrEqual(0);
  }
  await open(page, '/payments');
  const cell = page.locator('td[data-label="Booking"]').filter({ hasText: LONG }).first();
  const name = (await cell.locator('b').boundingBox())!;
  const phone = (await cell.locator('span').boundingBox())!;
  expect(name.x + name.width, 'the name ends inside the screen').toBeLessThanOrEqual(390);
  expect(phone.y, 'the number is under the name').toBeGreaterThanOrEqual(name.y + name.height - 1);
  expect(phone.height, 'the number is on one line').toBeLessThan(30);
});
