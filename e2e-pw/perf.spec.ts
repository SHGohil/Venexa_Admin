import { test, expect } from '@playwright/test';
import { execSync } from 'child_process';
import { mkdirSync, writeFileSync } from 'fs';
import { API, ROUTES, adminToken, api, iso, signInQuick } from './helpers';
import { TAG, pilotLoad } from './perf-load';

// Backlog T37: how fast is every screen on the real data, with a pilot venue's bookings added (perf-load.ts). Opens each page in the
// menu, plus the detail pages of the busiest booking, and records every API call it makes: the time in the browser, the time in the server (X-Server-Ms), and how many database commands
// the server ran for it (X-Db-Commands, from QueryCounter; run-e2e.ps1 switches it on). Each page is opened once to warm up and then
// measured. The calls whose cost grows with the data (a whole year, every booking) are also timed directly. It fails when the
// slowest 5% of calls take 500 ms or more in the server (the T37 target), or a call runs 30 or more database commands (a list that
// queries once per row: its time grows with the venue's bookings even while it is still fast today). The results go to test-results/perf/ (perf.md for people, perf.json for comparing runs).
//
//   powershell -File e2e-pw\run-e2e.ps1 -AppPort 4300 -Filter perf

interface Call { page: string; method: string; path: string; status: number; browserMs: number; serverMs: number; dbCommands: number; dbMs: number; }

const sql = (query: string) => execSync(`sqlcmd -S "localhost\\SQLEXPRESS" -E -C -d VenexaE2E -h -1 -W -Q "SET NOCOUNT ON; ${query}"`).toString().trim().split(/\s+/)[0];

/** A booking of today's busy day, with tasks, staff and money behind it, so its detail pages are as heavy as they get. */
const busiestEvent = () => Number(sql(`SELECT TOP 1 e.EventsId FROM Events e WHERE e.GuestName LIKE '${TAG}%' ORDER BY (SELECT COUNT(*) FROM EventTasks t WHERE t.EventsId = e.EventsId) DESC, e.EventsId`));

/** Calls whose cost grows with the data, timed directly (three times, the middle one kept). */
function direct(): string[] {
  const now = new Date();
  return [
    `/Operations/day?date=${iso(0)}&mine=false`, '/EventNotifications', `/Insights?from=${iso(-364)}&to=${iso(0)}`, `/Calenderview/${now.getFullYear()}`,
    `/Calenderview/${now.getFullYear()}/${now.getMonth() + 1}`, '/Payments/outstanding', '/Events/2/status?page=1&pageSize=50', `/Analytics?year=${now.getFullYear()}`,
    `/Accounting/preview?from=${iso(-364)}&to=${iso(0)}`, '/Privacy/due', '/Customers?page=1&pageSize=50', '/FollowUps?view=upcoming&page=1&pageSize=50',
  ];
}

/** One row per endpoint shape, so /Events/1585 and /Events/12 count as the same call. */
const shape = (path: string) => path.replace(/\/\d+(?=\/|$|\?)/g, '/{id}').replace(/=\d{4}-\d{2}-\d{2}/g, '={date}').replace(/=\d+/g, '={n}');

test('every screen, timed on the real data', async ({ page }) => {
  test.setTimeout(20 * 60_000);
  if (Number(sql(`SELECT COUNT(*) FROM Events WHERE GuestName LIKE '${TAG}%'`)) === 0) await pilotLoad(api());
  const id = busiestEvent();
  const pages = [...ROUTES, `/admin/payments/event/${id}`, `/admin/operations/event/${id}`, `/admin/function-sheets/event/${id}`];
  await signInQuick(page);

  let current = '';
  let measuring = false;
  const calls: Call[] = [];
  const startedOn = new WeakMap<object, string>();   // the page a call was made from (it may finish after the next page opens)
  page.on('request', req => { if (measuring && req.url().includes('/api/')) startedOn.set(req, current); });
  page.on('requestfinished', async req => {
    const from = startedOn.get(req);
    if (from === undefined) return;
    const res = await req.response();
    if (!res) return;
    const h = await res.allHeaders();
    const t = req.timing();
    calls.push({
      page: from, method: req.method(), path: req.url().replace(/^.*?\/api/, ''), status: res.status(),
      browserMs: Math.round(t.responseEnd - t.requestStart), serverMs: Number(h['x-server-ms'] ?? -1), dbCommands: Number(h['x-db-commands'] ?? -1), dbMs: Number(h['x-db-ms'] ?? -1),
    });
  });

  for (const pass of ['warm', 'measure']) {
    measuring = pass === 'measure';
    for (const route of pages) {
      current = route;
      await page.goto(`/#${route}`);
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(300);
    }
  }

  await page.waitForTimeout(500);

  // the calls that grow with the data, straight to the API
  for (const path of direct()) {
    const runs: Call[] = [];
    for (let i = 0; i < 3; i++) {
      const started = Date.now();
      const r = await fetch(API + path, { headers: { Authorization: `Bearer ${adminToken()}` } });
      await r.arrayBuffer();
      runs.push({ page: '(direct)', method: 'GET', path, status: r.status, browserMs: Date.now() - started, serverMs: Number(r.headers.get('x-server-ms') ?? -1),
        dbCommands: Number(r.headers.get('x-db-commands') ?? -1), dbMs: Number(r.headers.get('x-db-ms') ?? -1) });
    }
    calls.push(runs.sort((x, y) => x.serverMs - y.serverMs)[1]);
  }

  mkdirSync('test-results/perf', { recursive: true });
  writeFileSync('test-results/perf/perf.json', JSON.stringify({ at: new Date().toISOString(), event: id, calls }, null, 2));

  const byServer = [...calls].sort((a, b) => b.serverMs - a.serverMs);
  const sorted = byServer.map(c => c.serverMs).sort((a, b) => a - b);
  const p = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
  const endpoints = new Map<string, { n: number; worstMs: number; worstCmds: number; pages: Set<string> }>();
  for (const c of calls) {
    const k = `${c.method} ${shape(c.path)}`;
    const e = endpoints.get(k) ?? { n: 0, worstMs: 0, worstCmds: 0, pages: new Set<string>() };
    e.n++; e.worstMs = Math.max(e.worstMs, c.serverMs); e.worstCmds = Math.max(e.worstCmds, c.dbCommands); e.pages.add(c.page);
    endpoints.set(k, e);
  }
  const rows = (list: [string, { n: number; worstMs: number; worstCmds: number; pages: Set<string> }][]) =>
    list.map(([k, e]) => `| ${k} | ${e.worstMs} | ${e.worstCmds} | ${e.n} | ${[...e.pages].join(', ')} |`).join('\n');
  const all = [...endpoints.entries()];
  const md = `# Screen timings (${new Date().toISOString().slice(0, 16)})\n\n` +
    `${calls.length} API calls over ${pages.length} pages. Server time: p50 ${p(0.5)} ms, p95 ${p(0.95)} ms, worst ${p(1)} ms.\n\n` +
    `## Slowest endpoints (server ms)\n\n| Endpoint | Worst ms | Worst db commands | Calls | Pages |\n|---|---|---|---|---|\n` +
    rows(all.sort((a, b) => b[1].worstMs - a[1].worstMs).slice(0, 30)) +
    `\n\n## Most database commands per call\n\n| Endpoint | Worst ms | Worst db commands | Calls | Pages |\n|---|---|---|---|---|\n` +
    rows(all.sort((a, b) => b[1].worstCmds - a[1].worstCmds).slice(0, 30)) + '\n';
  writeFileSync('test-results/perf/perf.md', md);
  console.log(md);

  expect(calls.filter(c => c.status >= 400).map(c => `${c.status} ${c.path}`), 'every call worked').toEqual([]);
  expect(p(0.95), 'p95 server time under 500 ms').toBeLessThan(500);
  expect(calls.filter(c => c.dbCommands >= 30).map(c => `${c.method} ${shape(c.path)}: ${c.dbCommands} commands`), 'no call queries once per row').toEqual([]);
});
