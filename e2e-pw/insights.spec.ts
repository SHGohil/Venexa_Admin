import { test, expect, Page } from '@playwright/test';
import * as XLSX from 'xlsx';
import { readFileSync } from 'fs';
import { signInQuick, watch } from './helpers';

// Phase 11: Business reports. The page only arranges what api/Insights sends, so these tests read the page against the very
// response it received: the headline figures, every month of money, the table order, the quick periods, the 366-day limit and
// the Excel file.

const INT = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const inr = (v: number) => (v < 0 ? '−₹' : '₹') + INT.format(Math.round(Math.abs(v)));
const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

async function openYear(page: Page): Promise<any> {
  await signInQuick(page);
  await page.goto('/#/admin/insights');
  await expect(page.getByRole('button', { name: 'This year' })).toBeVisible({ timeout: 15_000 });
  const from = `${new Date().getFullYear()}-01-01`;
  const answer = page.waitForResponse(r => r.url().includes('/api/Insights?') && r.url().includes(`from=${from}`) && r.status() === 200);
  await page.getByRole('button', { name: 'This year' }).click();
  const report = await (await answer).json();
  await expect(page.getByRole('button', { name: 'This year' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.in-updating')).toHaveCount(0, { timeout: 15_000 });
  return report;
}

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
      await expect(rows.nth(i).locator('td').nth(1)).toHaveText(inr(r.months[i].billed));
      await expect(rows.nth(i).locator('td').nth(2)).toHaveText(inr(r.months[i].received));
    }
    await expect(rows.last()).toContainText(inr(r.totalBilled));
    await expect(rows.last()).toContainText(inr(r.totalReceived));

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
    await page.goto('/#/admin/insights');
    await expect(page.getByRole('button', { name: 'Last month' })).toBeVisible({ timeout: 15_000 });

    const now = new Date();
    await page.getByRole('button', { name: 'Last month' }).click();
    await expect(page.locator('#inFrom')).toHaveValue(iso(new Date(now.getFullYear(), now.getMonth() - 1, 1)));
    await expect(page.locator('#inTo')).toHaveValue(iso(new Date(now.getFullYear(), now.getMonth(), 0)));
    await expect(page.getByRole('button', { name: 'Last month' })).toHaveAttribute('aria-pressed', 'true');

    await page.locator('#inFrom').fill(iso(new Date(now.getFullYear() - 2, now.getMonth(), 1)));
    await page.locator('#inFrom').dispatchEvent('change');
    await expect(page.locator('.in-error')).toContainText('366 days', { timeout: 15_000 });
    await expect(page.locator('.swal2-popup'), 'said on the page, not in a pop-up').toHaveCount(0);

    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(page.locator('.in-error')).toHaveCount(0, { timeout: 15_000 });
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
    const book = XLSX.read(readFileSync(await file.path()), { type: 'buffer' });
    const summary: any[] = XLSX.utils.sheet_to_json(book.Sheets['Summary']);
    const value = (item: string) => summary.find(row => row.Item === item)?.Value;
    expect(value('Enquiries that arrived in the period')).toBe(r.funnel.enquiries);
    expect(value('Invoiced in the period, less credit notes (₹)')).toBe(r.totalBilled);
    expect(value('Received in the period, less refunds (₹)')).toBe(r.totalReceived);
    const months: any[] = XLSX.utils.sheet_to_json(book.Sheets['Money by month']);
    expect(months.length).toBe(r.months.length);
    expect(XLSX.utils.sheet_to_json(book.Sheets['Team']).length).toBe(Math.max(1, r.byExecutive.length));
  });
});
