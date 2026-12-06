import { test, expect, Page } from '@playwright/test';
import { execSync } from 'child_process';
import { mkdirSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { API, adminToken, signInQuick } from './helpers';

// MEASUREMENT, not a regression test: how the Daily Report behaves as the bookings grow. Each tab fetches its whole list in one call
// (Events/{status}/status?exact=true&when=upcoming|past) and filters, orders and pages it in the browser, so the History tab, which
// holds every past booking, grows with every year of business.
//
// It copies the real bookings in the throwaway test database to about 5 and 10 times their number (only there, never in the real
// database), measures each tab's call (time, size, rows, the server's own milliseconds and database commands) and the screen (the
// click to the first row, the search keystroke, the Excel file), and writes test-results/perf/daily-report.md.
//
//   $env:E2E_SCALE = '1'; powershell -File e2e-pw\run-e2e.ps1 -Filter daily-report-scale      (about 5 minutes; skipped otherwise)

test.skip(!process.env.E2E_SCALE, 'a measurement: set E2E_SCALE=1 to run it');

const TABS = [
  { name: 'Enquiries', status: 0, when: 'upcoming' }, { name: 'On hold', status: 1, when: 'upcoming' },
  { name: 'Confirmed', status: 2, when: 'upcoming' }, { name: 'Lost', status: 3, when: 'upcoming' }, { name: 'History', status: 0, when: 'past' },
];

const sql = (query: string) => {
  const file = join(tmpdir(), `scale-${Date.now()}-${Math.random().toString(36).slice(2)}.sql`);
  writeFileSync(file, query);
  return execSync(`sqlcmd -S "localhost\\SQLEXPRESS" -E -C -I -d VenexaE2E -b -h -1 -W -i "${file}"`).toString().trim();
};

/** The Events columns a copy may carry: all but the identity and the row version. */
const COLUMNS = `DECLARE @cols nvarchar(max) = (SELECT STRING_AGG(CAST(QUOTENAME(COLUMN_NAME) AS nvarchar(max)), ',') FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'Events' AND COLUMN_NAME NOT IN ('EventsId', 'RowVersion'));`;

/** Copies the original past bookings `times` times (their dates unchanged: more history). */
function growHistory(baseMax: number, times: number) {
  for (let i = 0; i < times; i++) {
    sql(`SET NOCOUNT ON; ${COLUMNS} EXEC('INSERT INTO Events (' + @cols + ') SELECT ' + @cols + ' FROM Events WHERE EventsId <= ${baseMax}');`);
  }
}

/** Adds `count` bookings dated within the next year, copied from random original ones (more upcoming work, every status). */
function growUpcoming(baseMax: number, count: number) {
  sql(`SET NOCOUNT ON; ${COLUMNS}
    DECLARE @sel nvarchar(max) = (SELECT STRING_AGG(CASE WHEN COLUMN_NAME IN ('EventDate', 'EventEndDate') THEN 'd.dt' ELSE CAST(QUOTENAME(COLUMN_NAME) AS nvarchar(max)) END, ',') FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'Events' AND COLUMN_NAME NOT IN ('EventsId', 'RowVersion'));
    EXEC('INSERT INTO Events (' + @cols + ') SELECT TOP (${count}) ' + @sel + ' FROM Events CROSS APPLY (SELECT DATEADD(DAY, 1 + ABS(CHECKSUM(NEWID())) % 300, CAST(GETDATE() AS date)) AS dt) d WHERE EventsId <= ${baseMax} ORDER BY NEWID()');`);
}

const counts = () => ({
  total: Number(sql('SET NOCOUNT ON; SELECT COUNT(*) FROM Events')),
  upcoming: Number(sql('SET NOCOUNT ON; SELECT COUNT(*) FROM Events WHERE EventDate >= CAST(GETDATE() AS date)')),
});

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

/** One call, three times: the middle time, the size on the wire, the rows and the server's own figures. */
async function measureApi(tab: typeof TABS[number]) {
  const url = `${API}/Events/${tab.status}/status?exact=true&when=${tab.when}`;
  const times: number[] = [];
  let bytes = 0, rows = 0, serverMs = 0, dbCommands = 0;
  for (let i = 0; i < 3; i++) {
    const t0 = performance.now();
    const r = await fetch(url, { headers: { Authorization: `Bearer ${adminToken()}` } });
    const buf = Buffer.from(await r.arrayBuffer());
    times.push(performance.now() - t0);
    bytes = buf.length; rows = JSON.parse(buf.toString()).length;
    serverMs = Number(r.headers.get('X-Server-Ms') ?? 0); dbCommands = Number(r.headers.get('X-Db-Commands') ?? 0);
  }
  return { ms: Math.round(median(times)), kb: Math.round(bytes / 1024), rows, serverMs, dbCommands };
}

/** The screen: click a tab until its first row is drawn; then one keystroke in the search box; then the Excel file. */
async function measureScreen(page: Page, tab: typeof TABS[number]) {
  const response = page.waitForResponse(r => r.url().includes(`/Events/${tab.status}/status`) && r.url().includes(`when=${tab.when}`));
  const t0 = Date.now();
  await page.getByRole('tab', { name: tab.name }).click();
  await response;
  const tData = Date.now() - t0;
  const empty = page.locator('.ui-empty');
  await expect(page.locator('tr.bk-row').first().or(empty).first()).toBeVisible({ timeout: 60_000 });
  const tRows = Date.now() - t0;

  const rowCount = await page.locator('tr.bk-row').count();
  let searchMs = -1;
  if (rowCount > 0) {
    searchMs = await page.evaluate(async () => {
      const box = document.querySelector<HTMLInputElement>('#drSearch')!;
      const before = document.querySelector('tr.bk-row')?.textContent;
      const start = performance.now();
      box.value = 'z'; box.dispatchEvent(new Event('input', { bubbles: true }));
      while (performance.now() - start < 10_000) {
        await new Promise(r => requestAnimationFrame(() => r(null)));
        if (document.querySelector('tr.bk-row')?.textContent !== before) break;
      }
      const took = performance.now() - start;
      box.value = ''; box.dispatchEvent(new Event('input', { bubbles: true }));
      return Math.round(took);
    });
  }
  return { tData, tRows, searchMs };
}

async function measureExcel(page: Page) {
  const t0 = Date.now();
  const download = page.waitForEvent('download', { timeout: 120_000 });
  await page.getByRole('button', { name: 'Export to Excel' }).click();
  const file = await download;
  await file.path();
  return Date.now() - t0;
}

test('how the Daily Report copes as the bookings grow', async ({ browser }) => {
  test.setTimeout(30 * 60_000);
  const baseMax = Number(sql('SET NOCOUNT ON; SELECT MAX(EventsId) FROM Events'));
  const base = counts();
  const out: string[] = [];
  const scenarios = [
    { label: 'today', grow: () => { growUpcoming(baseMax, Math.round(base.total * 0.1)); } },
    { label: 'about 5 times', grow: () => { growHistory(baseMax, 4); growUpcoming(baseMax, Math.round(base.total * 0.4)); } },
    { label: 'about 10 times', grow: () => { growHistory(baseMax, 5); growUpcoming(baseMax, Math.round(base.total * 0.8)); } },
  ];

  for (const sc of scenarios) {
    sc.grow();
    const c = counts();
    out.push(`## ${sc.label}: ${c.total.toLocaleString('en-IN')} bookings (${c.upcoming.toLocaleString('en-IN')} dated today or later)\n`);
    out.push('| Tab | Rows | Size (KB) | Call (ms) | Server (ms) | DB commands | Click to data (ms) | Click to first row (ms) | Search keystroke (ms) |');
    out.push('|---|---|---|---|---|---|---|---|---|');

    const context = await browser.newContext({ viewport: { width: 1366, height: 800 } });
    const page = await context.newPage();
    await signInQuick(page);
    await page.goto('/#/daily-report');
    await page.waitForLoadState('networkidle');
    await page.getByRole('tab', { name: 'Confirmed' }).click();            // warm the page and the code
    await expect(page.locator('tr.bk-row').first().or(page.locator('.ui-empty').first())).toBeVisible({ timeout: 60_000 });

    for (const tab of TABS) {
      const api = await measureApi(tab);
      const ui = await measureScreen(page, tab);
      out.push(`| ${tab.name} | ${api.rows.toLocaleString('en-IN')} | ${api.kb.toLocaleString('en-IN')} | ${api.ms} | ${api.serverMs} | ${api.dbCommands} | ${ui.tData} | ${ui.tRows} | ${ui.searchMs < 0 ? 'n/a' : ui.searchMs} |`);
    }
    // the Excel file of the History tab (every row of the tab)
    await page.getByRole('tab', { name: 'History' }).click();
    await expect(page.locator('tr.bk-row').first()).toBeVisible({ timeout: 60_000 });
    out.push(`\nExcel export of the History tab: ${await measureExcel(page)} ms.\n`);
    await context.close();
  }

  mkdirSync('test-results/perf', { recursive: true });
  writeFileSync('test-results/perf/daily-report.md', `# Daily Report at three sizes\n\nMeasured ${new Date().toISOString()} on the throwaway test database (the real bookings copied up; nothing touches the real database).\n\n${out.join('\n')}\n`);
  console.log(out.join('\n'));
});
