// Phase 07 sweep against the preview stack (app :4300, API :5097). usage: node sweep7.cjs <outDir> <confirmedId> <heldId>
const path = require('path'); const fs = require('fs');
const { chromium } = require('D:/A -Sumita/Sumi/Project/Venexa/Venexa_Admin/node_modules/playwright');
const { createHmac } = require('crypto');
const [OUT, CONF, HELD] = process.argv.slice(2);
fs.mkdirSync(OUT, { recursive: true });
const KEY = 'e2e-throwaway-signing-key-0123456789-abcdef';
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = id => { const h = b64({ alg: 'HS256', typ: 'JWT' }); const b = b64({ 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier': String(id), 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name': 'e2e', roleId: '1', exp: Math.floor(Date.now() / 1000) + 3000, iss: 'venexaConventionWebApiIssuer', aud: 'venexaConventionWebApiaAudience' }); return `${h}.${b}.${createHmac('sha256', KEY).update(`${h}.${b}`).digest('base64url')}`; };

const ROUTES = {
  'cal-month': ['/admin/calendar', { view: 'month' }], 'cal-week': ['/admin/calendar', { view: 'week' }], 'cal-agenda': ['/admin/calendar', { view: 'agenda' }],
  'daily-report': ['/admin/daily-report'], 'todays': ['/admin/todays-events'], 'confirmed': ['/admin/confirmed-events'],
  'booking-confirmed': [`/admin/bookings/${CONF}`], 'booking-held': [`/admin/bookings/${HELD}`], 'approvals': ['/settings/approvals'], 'specials': ['/settings/specials'],
  'enquiry-prefill': ['/admin/daily-query?date=2027-03-10&venue=1'],
};
const report = { views: [], roles: [] };

async function open(browser, userId, w, theme, route, cal) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' });
  await ctx.addInitScript(([t, id, cal]) => {
    localStorage.setItem('user', JSON.stringify({ token: t, userdata: { userId: id, userName: 'e2e', roleId: 1 } }));
    if (cal) localStorage.setItem('vx.calendar', JSON.stringify({ view: cal.view, hidden: [] })); else localStorage.removeItem('vx.calendar');
  }, [token(userId), userId, cal ?? null]);
  const page = await ctx.newPage();
  const p = { failed: [], errors: [] };
  page.on('response', r => { if (r.url().includes('/api/') && r.status() >= 400 && !/by-phone|EventHistory\/by-event/.test(r.url())) p.failed.push(`${r.status()} ${r.request().method()} ${r.url().replace(/^.*\/api/, '/api')}`); });
  page.on('pageerror', e => p.errors.push('script: ' + e.message.slice(0, 160)));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) p.errors.push('console: ' + m.text().slice(0, 160)); });
  await page.goto('http://localhost:4300/#' + route);
  await page.evaluate(th => document.documentElement.setAttribute('data-theme', th), theme);
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForFunction(() => !document.querySelector('.ui-skeleton'), null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(700);
  return { ctx, page, p };
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  // 1. every view at six widths (light) and two in dark, as the Admin
  for (const theme of ['light', 'dark']) for (const w of theme === 'dark' ? [1440, 390] : [1440, 1280, 1024, 768, 390, 360]) {
    for (const [name, [route, cal]] of Object.entries(ROUTES)) {
      const { ctx, page, p } = await open(browser, 29, w, theme, route, cal);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      const swal = await page.locator('.swal2-popup').count();
      if (w === 1440 || w === 390 || w === 768) await page.screenshot({ path: path.join(OUT, `${name}-${w}${theme === 'dark' ? '-dark' : ''}.png`), fullPage: true });
      report.views.push({ name, w, theme, overflow, swal, ...p });
      await ctx.close();
    }
  }
  // 2. each standard role on each route: allowed pages must not raise a refused call or a pop-up
  const ROLES = { 'Sales Executive': 64, 'Sales Manager': 63, 'Accounts': 65, 'Operations': 66, 'Floor staff': 67, 'Calendar only': 52, 'Seller (approval)': 53 };
  for (const [role, id] of Object.entries(ROLES)) for (const [name, [route, cal]] of Object.entries(ROUTES)) {
    const { ctx, page, p } = await open(browser, id, 1440, 'light', route, cal);
    const url = page.url();
    const landed = url.includes(route.split('?')[0]) ? 'opened' : 'redirected';
    const swal = await page.locator('.swal2-popup').count();
    const text = landed === 'opened' && name.startsWith('booking') ? (await page.locator('app-booking-detail').innerText().catch(() => '')).slice(0, 2000) : '';
    report.roles.push({ role, name, landed, swal, money: /Money/.test(text), cancel: /Cancel booking/.test(text), edit: /Edit booking|Request a change/.test(text), ...p });
    if (landed === 'opened' && name === 'booking-confirmed') await page.screenshot({ path: path.join(OUT, `role-${role.replace(/\W+/g, '-')}-booking.png`), fullPage: true });
    await ctx.close();
  }
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'sweep.json'), JSON.stringify(report, null, 2));
  const bad = report.views.filter(v => v.overflow > 0 || v.swal || v.failed.length || v.errors.length);
  console.log('views', report.views.length, 'with problems', bad.length);
  for (const b of bad) console.log(' ', b.name, b.w, b.theme, 'overflow', b.overflow, 'swal', b.swal, b.failed.slice(0, 3), b.errors.slice(0, 2));
  for (const r of report.roles) console.log(' ', r.role.padEnd(18), r.name.padEnd(18), r.landed.padEnd(10), 'swal', r.swal, 'money', r.money, 'cancel', r.cancel, 'edit', r.edit, r.failed.slice(0, 3).join(' '), r.errors.slice(0, 1).join(' '));
})();
