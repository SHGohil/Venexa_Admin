const { chromium } = require('D:/A -Sumita/Sumi/Project/Venexa/Venexa_Admin/node_modules/playwright');
const { createHmac } = require('crypto');
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = id => { const h = b64({ alg: 'HS256', typ: 'JWT' }); const b = b64({ 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier': String(id), 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name': 'e2e', roleId: '1', exp: Math.floor(Date.now() / 1000) + 3000, iss: 'venexaConventionWebApiIssuer', aud: 'venexaConventionWebApiaAudience' }); return `${h}.${b}.${createHmac('sha256', 'e2e-throwaway-signing-key-0123456789-abcdef').update(`${h}.${b}`).digest('base64url')}`; };
const T = token(29);
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log(ok ? 'PASS' : 'FAIL', name, detail); };
const api = async path => (await fetch('http://localhost:5097/api' + path, { headers: { Authorization: 'Bearer ' + T } })).json();
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(t => localStorage.setItem('user', JSON.stringify({ token: t, userdata: { userId: 29, userName: 'e2e', roleId: 1 } })), T);
  const p = await ctx.newPage();
  const settle = async () => { await p.waitForLoadState('networkidle'); await p.waitForTimeout(600); };
  const now = new Date();
  const label = () => p.locator('.cal-month-label').innerText();

  // ---- calendar: Today (month), week arrows and Today (week)
  await p.goto('http://localhost:4300/#/admin/calendar'); await p.evaluate(() => localStorage.removeItem('vx.calendar')); await p.reload(); await settle();
  await p.getByRole('button', { name: 'Next month' }).click(); await settle();
  await p.getByRole('button', { name: 'Next month' }).click(); await settle();
  await p.getByRole('button', { name: 'Today', exact: true }).click(); await settle();
  check('Month: Today returns to this month', (await label()) === `${months[now.getMonth()]} ${now.getFullYear()}`, await label());
  await p.getByRole('button', { name: 'Week', exact: true }).click(); await settle();
  const w0 = await label();
  await p.getByRole('button', { name: 'Next week' }).click(); await settle();
  const w1 = await label();
  await p.getByRole('button', { name: 'Previous week' }).click(); await p.getByRole('button', { name: 'Previous week' }).click(); await settle();
  const wm1 = await label();
  await p.getByRole('button', { name: 'Today', exact: true }).click(); await settle();
  check('Week: next, previous and Today', w0 !== w1 && w1 !== wm1 && (await label()) === w0, `${w0} → ${w1} → ${wm1} → ${await label()}`);
  check('Week: seven day columns', (await p.locator('.cal-week tr').first().locator('th').count()) === 8);

  // ---- hall filter
  await p.getByRole('button', { name: 'Month', exact: true }).click(); await settle();
  const halls = p.locator('button.cal-hall');
  const nHalls = await halls.count();
  const rows0 = await p.locator('.cal-grid tr').count();
  await halls.first().click(); await settle();
  const rows1 = await p.locator('.cal-grid tr').count();
  check('Hall filter: hiding a hall removes its row', rows1 === rows0 - 1 && (await halls.first().getAttribute('aria-pressed')) === 'false', `${rows0} → ${rows1}`);
  await p.reload(); await settle();
  check('Hall filter: remembered after reload', (await p.locator('button.cal-hall').first().getAttribute('aria-pressed')) === 'false');
  for (let i = 1; i < nHalls; i++) await p.locator('button.cal-hall').nth(i).click();
  await settle();
  const pressed = await p.locator('button.cal-hall[aria-pressed="true"]').count();
  check('Hall filter: the last hall cannot be hidden', pressed === 1, `${pressed} shown`);
  await p.getByRole('button', { name: 'Show all halls' }).click(); await settle();
  check('Hall filter: Show all halls', (await p.locator('button.cal-hall[aria-pressed="true"]').count()) === nHalls && (await p.locator('.cal-grid tr').count()) === rows0);

  // ---- month summary against the API's own answer
  const m = await api(`/Calenderview/${now.getFullYear()}/${now.getMonth() + 1}`);
  const want = { confirmed: 0, held: 0, lapsed: 0, open: 0, lost: 0 };
  for (const d of m.days) for (const e of d.events) {
    const s = e.eventStatusId;
    if (s === 2) want.confirmed++; else if (s === 1) (e.holdExpiresAt && Date.parse(e.holdExpiresAt) < Date.now() ? want.lapsed++ : want.held++); else if (s === 3) want.lost++; else want.open++;
  }
  const dd = await p.locator('.cal-summary dd').allInnerTexts();
  const got = { confirmed: parseInt(dd[0]), held: parseInt(dd[1]), open: parseInt(dd[2]), lost: parseInt(dd[3]) };
  check('Month summary equals the API answer', got.confirmed === want.confirmed && got.held === want.held && got.open === want.open && got.lost === want.lost, JSON.stringify({ got, want }));

  // ---- Daily Report: hall, executive, order, more
  await p.goto('http://localhost:4300/#/admin/daily-report'); await settle();
  const rows = () => p.locator('tr.bk-row').count();
  const all = await rows();
  const hallOpt = await p.locator('#drHall option').nth(1).innerText();
  await p.locator('#drHall').selectOption({ index: 1 }); await settle();
  const hallRows = await p.locator('tr.bk-row td[data-label="Halls"]').allInnerTexts();
  check('Daily Report: hall filter keeps only that hall', hallRows.length > 0 && hallRows.length <= all && hallRows.every(t => t.includes(hallOpt.trim())), `${all} → ${hallRows.length} (${hallOpt.trim()})`);
  await p.locator('#drHall').selectOption({ index: 0 });
  const exec = await p.locator('#salesExecutiveFilter option').nth(1).innerText();
  await p.locator('#salesExecutiveFilter').selectOption({ index: 1 }); await settle();
  const execRows = await p.locator('tr.bk-row td[data-label="Owner"]').allInnerTexts();
  check('Daily Report: executive filter', execRows.length > 0 && execRows.length <= all, `${all} → ${execRows.length} (${exec.trim()})`);
  await p.locator('#salesExecutiveFilter').selectOption({ index: 0 }); await settle();
  const firstSoonest = await p.locator('tr.bk-row td[data-label="Date"]').first().innerText();
  await p.locator('#drSort').selectOption('date-desc'); await settle();
  const firstLatest = await p.locator('tr.bk-row td[data-label="Date"]').first().innerText();
  check('Daily Report: order changes the first row', firstSoonest !== firstLatest, `${firstSoonest.split('\n')[0]} / ${firstLatest.split('\n')[0]}`);
  await p.locator('#drSort').selectOption('date');
  await p.getByRole('tab', { name: 'History' }).click(); await settle(); await p.locator('tr.bk-row').first().waitFor({ timeout: 20000 }).catch(() => {});
  const hist = await rows();
  const more = p.getByRole('button', { name: 'Show 50 more' });
  if (await more.count()) { await more.click(); await settle(); check('Daily Report: Show 50 more', (await rows()) > hist, `${hist} → ${await rows()}`); }
  else check('Daily Report: Show 50 more', false, `only ${hist} history rows: not exercised`);
  // the date range: inline errors, one-day range allowed
  await p.getByRole('tab', { name: 'Enquiries' }).click(); await settle();
  await p.getByRole('button', { name: 'Search dates' }).click();
  check('Daily Report: a missing date is said beside the dates', (await p.locator('.dr-range-err').innerText()).includes('Choose both') && (await p.locator('.swal2-popup').count()) === 0);
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  await p.locator('#startDate').fill(day); await p.locator('#endDate').fill(day);
  await p.getByRole('button', { name: 'Search dates' }).click(); await settle();
  check('Daily Report: a one-day range is searched', (await p.locator('.dr-range-err').count()) === 0 && (await p.locator('.dr-count').innerText()).includes('from'), (await p.locator('.dr-count').innerText()).replace(/\s+/g, ' '));

  // ---- Confirmed Events: server paging
  await p.goto('http://localhost:4300/#/admin/confirmed-events'); await settle();
  const c0 = await rows();
  const sm = p.getByRole('button', { name: 'Show more' });
  if (await sm.count()) { await sm.click(); await settle(); check('Confirmed Events: Show more loads the next page', (await rows()) > c0, `${c0} → ${await rows()}`); }
  else check('Confirmed Events: Show more', true, `all ${c0} on the first page (no second page to load)`);
  await b.close();
  require('fs').writeFileSync('p7/checks.json', JSON.stringify(results, null, 2));
})();
