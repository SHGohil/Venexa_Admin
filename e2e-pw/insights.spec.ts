import { test, expect, Page } from '@playwright/test';
import { readXlsx, rows as sheetRows } from './xlsx-read';
import { readFileSync } from 'fs';
import { api, bookFree, iso as isoDay, signInQuick, watch } from './helpers';

// Phase 11: Business reports. The page only arranges what api/Insights sends, so these tests read the page against the very
// response it received: the headline figures, every month of money, the table order, the quick periods, the 366-day limit and
// the Excel file.

const INT = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const inr = (v: number) => (v < 0 ? '−₹' : '₹') + INT.format(Math.round(Math.abs(v)));
/** To the paisa, as the month table writes it. */
const inrExact = (v: number) => (v < 0 ? '−₹' : '₹') + Math.abs(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

async function openYear(page: Page): Promise<any> {
  await signInQuick(page);
  await page.goto('/#/insights');
  await expect(page.getByRole('button', { name: 'This year' })).toBeVisible({ timeout: 15_000 });
  const from = `${new Date().getFullYear()}-01-01`;
  const answer = page.waitForResponse(r => r.url().includes('/api/Insights?') && r.url().includes(`from=${from}`) && r.status() === 200);
  await page.getByRole('button', { name: 'This year' }).click();
  const report = await (await answer).json();
  await expect(page.getByRole('button', { name: 'This year' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.in-updating')).toHaveCount(0, { timeout: 15_000 });
  return report;
}

/**
 * "This year" has nothing in it on a database whose latest bookings, invoices and payments are older (the real local one), and the
 * page then draws an empty state instead of the month table. So the suite makes its own: an enquiry, an invoice and a payment dated
 * today, which makes these tests pass alone as well as after the specs that happen to create such records.
 */
async function seedThisYear(): Promise<void> {
  const a = api();
  const stamp = Date.now() % 100000;
  await a.post('/Settings/business', { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });
  const e = await bookFree(a, {
    eventDate: `${isoDay(340)}T00:00:00`, personName: 'E2E Exec', guestName: `E2E Report Seed ${stamp}`, phonenumber: `95${String(stamp).padStart(8, '0')}`,
    venueIds: '3', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 90,
  }, { keepDay: true });
  const q = await a.post('/Quotes', { eventsId: e.eventsId, lines: [{ description: 'Hall rent', quantity: 1, unitPrice: 50000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' }] });
  await a.post(`/Quotes/${q.quoteId}/send`);
  await a.post(`/Quotes/${q.quoteId}/accept`);
  await a.post('/Invoices', { quoteId: q.quoteId });
  const modes: any[] = await a.get('/PaymentModes');
  await a.post('/Payments', { eventsId: e.eventsId, paymentModeId: modes.find(m => m.isActive)!.paymentModeId, kind: 'Payment', amount: 10000 });
}

test.beforeAll(async () => { await seedThisYear(); });

test.describe('business reports', () => {
  test('every headline figure and every month is the one the API sent for the chosen period', async ({ page }) => {
    const problems = watch(page);
    const r = await openYear(page);

    const stat = (label: string) => page.locator('.in-stats > div', { has: page.locator('dt', { hasText: label }) }).locator('dd');
    await expect(stat('Enquiries')).toHaveText(INT.format(r.funnel.enquiries));
    await expect(stat('Conversion')).toHaveText(`${r.funnel.conversionPercent}%`);
    await expect(stat('Value of those confirmed')).toHaveAttribute('title', inr(r.funnel.revenue));
    await expect(stat('Invoiced, less credit notes')).toHaveAttribute('title', inr(r.totalBilled));
    await expect(stat('Received, less refunds')).toHaveAttribute('title', inr(r.totalReceived));
    await expect(page.locator('.in-mini', { hasText: 'Overdue now' }).locator('.in-big')).toHaveText(inr(r.overdueNow));

    // the table behind the chart: one row per month, the API's figures, and its totals
    await page.getByRole('button', { name: 'Table', exact: true }).click();
    const rows = page.locator('.in-money-table tbody tr');
    await expect(rows).toHaveCount(r.months.length + 1);
    for (let i = 0; i < r.months.length; i++) {
      await expect(rows.nth(i)).toContainText(r.months[i].label);
      await expect(rows.nth(i).locator('td').nth(1)).toHaveText(inrExact(r.months[i].billed));
      await expect(rows.nth(i).locator('td').nth(2)).toHaveText(inrExact(r.months[i].received));
    }
    await expect(rows.last()).toContainText(inrExact(r.totalBilled));
    await expect(rows.last()).toContainText(inrExact(r.totalReceived));

    // sources: one row each, highest value of confirmed first
    const sources = page.locator('.in-sortable tbody tr');
    await expect(sources).toHaveCount(Math.max(1, r.bySource.length));
    if (r.bySource.length) {
      const top = [...r.bySource].sort((a: any, b: any) => b.revenue - a.revenue)[0];
      await expect(sources.first()).toContainText(top.name);
    }
    expect(problems.failed).toEqual([]);
    expect(problems.errors).toEqual([]);
  });

  test('quick periods set the dates, and a period over 366 days is refused on the page in the API\'s words', async ({ page }) => {
    await signInQuick(page);
    await page.goto('/#/insights');
    await expect(page.getByRole('button', { name: 'Last month' })).toBeVisible({ timeout: 15_000 });

    const now = new Date();
    await page.getByRole('button', { name: 'Last month' }).click();
    await expect(page.locator('#inFrom')).toHaveValue(iso(new Date(now.getFullYear(), now.getMonth() - 1, 1)));
    await expect(page.locator('#inTo')).toHaveValue(iso(new Date(now.getFullYear(), now.getMonth(), 0)));
    await expect(page.getByRole('button', { name: 'Last month' })).toHaveAttribute('aria-pressed', 'true');

    await page.locator('#inFrom').fill(iso(new Date(now.getFullYear() - 2, now.getMonth(), 1)));
    await page.locator('#inFrom').dispatchEvent('change');
    const refused = page.getByRole('alert').filter({ hasText: 'The report could not be shown' });
    await expect(refused).toContainText('366 days', { timeout: 15_000 });
    await expect(refused.getByRole('button', { name: 'Try again' }), 'only other dates help').toHaveCount(0);
    await expect(page.locator('.swal2-popup'), 'said on the page, not in a pop-up').toHaveCount(0);

    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(refused).toHaveCount(0, { timeout: 15_000 });
    await expect(page.locator('.in-stats').first()).toBeVisible();
  });

  // INS-02 (1 Jan 2027): another page and Back, or a reload, went to Everyone, All venues and the usual period.
  test('Back and a reload show the report that was being read, and Reset goes back to the usual one', async ({ page }) => {
    const { venues, executives } = await api().get('/Insights/filters');
    const [venue, executive] = [venues[0], executives[0]];
    await signInQuick(page);
    await page.goto('/#/insights');
    await page.getByRole('button', { name: 'Last month' }).click();
    await page.getByLabel('Venue', { exact: true }).selectOption({ label: venue.name });
    await page.getByLabel('Executive', { exact: true }).selectOption(executive);
    await page.getByLabel('Compare with').selectOption({ label: 'Nothing' });
    await page.getByRole('tab', { name: 'Team' }).click();

    const same = async () => {
      await expect(page.locator('.in-period')).toContainText(venue.name, { timeout: 15_000 });
      await expect(page.locator('.in-period')).toContainText(executive);
      await expect(page.getByLabel('Venue', { exact: true }).locator('option:checked')).toHaveText(venue.name);
      await expect(page.getByLabel('Executive', { exact: true })).toHaveValue(executive);
      await expect(page.getByLabel('Compare with').locator('option:checked')).toHaveText('Nothing');
      await expect(page.getByRole('button', { name: 'Last month' })).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByRole('tab', { name: 'Team' })).toHaveAttribute('aria-selected', 'true');
    };
    await same();
    await page.goto('/#/payments');
    await expect(page.locator('app-insights')).toHaveCount(0);
    await page.goBack();
    await same();
    await page.reload();
    await same();

    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(page.locator('.in-period')).toContainText('All venues');
    await expect(page.getByLabel('Compare with').locator('option:checked')).toHaveText('The period before');
    await expect(page).toHaveURL(/#\/insights\?tab=team$/);
  });

  // INS-03 to INS-05 (1 Jan 2027)
  test('a missing or impossible date is asked for in plain words, and a change has an arrow but no sign', async ({ page }) => {
    await signInQuick(page);
    await page.goto('/#/insights');
    await expect(page.locator('.in-delta').first()).toBeVisible({ timeout: 15_000 });
    for (const text of await page.locator('.in-delta').allInnerTexts()) { expect(text).not.toMatch(/[-+−]\s*\d/); }

    const reset = page.getByRole('button', { name: 'Reset' });
    await expect(reset).toHaveCount(0);
    await page.getByLabel('Compare with').selectOption({ label: 'Same period last year' });
    await reset.click();
    await expect(page.getByLabel('Compare with').locator('option:checked')).toHaveText('The period before');
    await expect(reset).toHaveCount(0);

    const refused = page.getByRole('alert').filter({ hasText: 'The report could not be shown' });
    const again = refused.getByRole('button', { name: 'Try again' });
    await page.locator('#inFrom').fill('');
    await expect(refused).toContainText('Choose the first and last day.');
    await expect(again).toHaveCount(0);
    await page.locator('#inTo').fill('9999-12-31');
    await page.locator('#inFrom').fill('9999-12-01');
    await expect(refused).toContainText('Choose a period of up to 366 days that is not so far ahead.', { timeout: 15_000 });
    await expect(again).toHaveCount(0);
    await reset.click();
    await expect(refused).toHaveCount(0, { timeout: 15_000 });
    await expect(page.locator('.in-stats').first()).toBeVisible();
  });

  test('the team table sorts by a column, and the Excel file carries the same figures', async ({ page }) => {
    const r = await openYear(page);
    await page.getByRole('tab', { name: 'Team' }).click();
    const head = page.locator('th', { has: page.getByRole('button', { name: 'Enquiries' }) });
    await head.getByRole('button').click();
    await expect(head).toHaveAttribute('aria-sort', 'descending');
    const counts = (await page.locator('.in-sortable tbody tr td:nth-child(2)').allInnerTexts()).map(t => Number(t.replace(/,/g, '')));
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
    await head.getByRole('button').click();
    await expect(head).toHaveAttribute('aria-sort', 'ascending');

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export to Excel' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^Business_Report_\d{4}-01-01_to_\d{4}-\d{2}-\d{2}\.xlsx$/);
    const book = readXlsx(readFileSync(await file.path()));
    const summary: any[] = sheetRows(book, 'Summary');
    const value = (item: string) => summary.find(row => row.Item === item)?.Value;
    expect(value('Enquiries that arrived in the period')).toBe(r.funnel.enquiries);
    expect(value('Invoiced in the period, less credit notes (₹)')).toBe(r.totalBilled);
    expect(value('Received in the period, less refunds (₹)')).toBe(r.totalReceived);
    const months: any[] = sheetRows(book, 'Money by month');
    expect(months.length).toBe(r.months.length);
    expect(sheetRows(book, 'Team').length).toBe(Math.max(1, r.byExecutive.length));
  });
});
