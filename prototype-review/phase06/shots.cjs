// usage: node shots.cjs <outDir>   (app on :4300, preview API on :5097)
const path = require('path');
const fs = require('fs');
const PROJ = 'D:/A -Sumita/Sumi/Project/Venexa/Venexa_Admin';
const { chromium } = require(PROJ + '/node_modules/playwright');
const { createHmac } = require('crypto');

const OUT = process.argv[2];
fs.mkdirSync(OUT, { recursive: true });
const APP = 'http://localhost:4300';
const KEY = 'e2e-throwaway-signing-key-0123456789-abcdef';
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
function token(id = 29) {
  const h = b64({ alg: 'HS256', typ: 'JWT' });
  const b = b64({ 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier': String(id), 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name': 'e2e', roleId: '1', exp: Math.floor(Date.now() / 1000) + 3000, iss: 'venexaConventionWebApiIssuer', aud: 'venexaConventionWebApiaAudience' });
  return `${h}.${b}.${createHmac('sha256', KEY).update(`${h}.${b}`).digest('base64url')}`;
}

const ROUTES = { enquiry: '/admin/daily-query', followups: '/admin/follow-ups', customers: '/admin/customers', assistant: '/admin/assistant', messages: '/admin/messages', notification: '/admin/notification' };
const WIDTHS = [1440, 1024, 768, 390, 360];
const report = { problems: [], overflow: [], payload: null };

async function settle(page) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForFunction(() => !document.querySelector('.ui-skeleton'), null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(500);
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  for (const theme of ['light', 'dark']) {
    for (const w of theme === 'dark' ? [1440, 390] : WIDTHS) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' });
      await ctx.addInitScript(([t, th]) => { localStorage.setItem('user', JSON.stringify({ token: t, userdata: { userId: 29, userName: 'e2e', roleId: 1 } })); localStorage.setItem('theme', th); }, [token(), theme]);
      const page = await ctx.newPage();
      page.on('pageerror', e => report.problems.push(`${w}/${theme} script: ${e.message}`));
      page.on('response', r => { if (r.url().includes('/api/') && r.status() >= 400 && !/by-phone/.test(r.url())) report.problems.push(`${w}/${theme} ${r.status()} ${r.url()}`); });
      for (const [name, route] of Object.entries(ROUTES)) {
        await page.goto(APP + '/#' + route);
        await page.evaluate(th => document.documentElement.setAttribute('data-theme', th), theme);
        await settle(page);
        const sx = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (sx > 0) report.overflow.push(`${name}@${w}/${theme}: ${sx}px`);
        await page.screenshot({ path: path.join(OUT, `${name}-${w}${theme === 'dark' ? '-dark' : ''}.png`), fullPage: true });
      }
      await ctx.close();
    }
  }

  // dialogs and states at 1440 and 390
  for (const w of [1440, 390]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' });
    await ctx.addInitScript(t => localStorage.setItem('user', JSON.stringify({ token: t, userdata: { userId: 29, userName: 'e2e', roleId: 1 } })), token());
    const page = await ctx.newPage();
    // messages: templates tab + edit dialog, settings tab
    await page.goto(APP + '/#/admin/messages'); await settle(page);
    await page.getByRole('tab', { name: 'What we say' }).click(); await settle(page);
    await page.screenshot({ path: path.join(OUT, `messages-templates-${w}.png`), fullPage: true });
    const edit = page.getByRole('button', { name: 'Edit' }).first();
    if (await edit.count()) { await edit.click(); await page.waitForTimeout(400); await page.screenshot({ path: path.join(OUT, `messages-dialog-${w}.png`) }); await page.keyboard.press('Escape'); }
    await page.getByRole('tab', { name: 'Settings' }).click(); await settle(page);
    await page.screenshot({ path: path.join(OUT, `messages-settings-${w}.png`), fullPage: true });
    // assistant: find a booking and open it
    await page.goto(APP + '/#/admin/assistant'); await settle(page);
    await page.locator('#asFind').fill('a'); await page.waitForTimeout(1200);
    const c = page.locator('.as-choice').first();
    if (await c.count()) { await c.click(); await settle(page); const ask = page.getByRole('button', { name: /Summarise and suggest/ }); if (await ask.count() && await ask.isEnabled()) { await ask.click(); await page.locator('.as-summary').waitFor({ timeout: 15000 }).catch(() => {}); } }
    await page.screenshot({ path: path.join(OUT, `assistant-open-${w}.png`), fullPage: true });
    // enquiry: empty save -> inline message
    await page.goto(APP + '/#/admin/daily-query'); await settle(page);
    await page.getByRole('button', { name: 'Save enquiry' }).click(); await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT, `enquiry-missing-${w}.png`), fullPage: true });
    // customers: open first row as drawer
    await page.goto(APP + '/#/admin/customers'); await settle(page);
    const row = page.locator('tbody tr.ui-clickable, tbody tr[tabindex]').first();
    if (await row.count()) { await row.click(); await page.waitForTimeout(700); await page.screenshot({ path: path.join(OUT, `customers-drawer-${w}.png`) }); }
    await ctx.close();
  }

  // the New Enquiry payload, with a fixed set of answers; the POST is answered here, not saved
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript(t => localStorage.setItem('user', JSON.stringify({ token: t, userdata: { userId: 29, userName: 'e2e', roleId: 1 } })), token());
    const page = await ctx.newPage();
    await page.route(/\/api\/Events$/, async r => { if (r.request().method() === 'POST') { report.payload = r.request().postDataJSON(); await r.fulfill({ status: 200, contentType: 'application/json', body: '{"eventsId":0}' }); } else await r.continue(); });
    await page.goto(APP + '/#/admin/daily-query'); await settle(page);
    await page.locator('#personName').fill('Payload Exec');
    await page.locator('#guestName').fill('Payload Guest');
    await page.locator('#phonenumber').fill('9000011111');
    await page.locator('#eventDate').fill('2027-09-14');
    await page.locator('#eventDate').dispatchEvent('change');
    await page.locator('#eventEndDate').fill('2027-09-15');
    await page.locator('#venueIds').click(); await page.locator('.ng-option').first().click(); await page.keyboard.press('Escape');
    await page.waitForTimeout(800);
    await page.locator('#eventTimeIds').click(); await page.locator('.ng-option:not(.ng-option-disabled)').first().click(); await page.keyboard.press('Escape');
    await page.locator('#eventTypeId').selectOption({ index: 1 });
    await page.locator('#guestCount').fill('120');
    await page.locator('#budget').fill('250000');
    await page.locator('#leadSourceId').selectOption({ index: 1 });
    await page.locator('#messageOptIn').check();
    if (await page.locator('#followUpDate').count()) await page.locator('#followUpDate').fill('2027-01-10');
    await page.locator('#comment').fill('Payload comment');
    await page.getByRole('button', { name: 'Save enquiry' }).click();
    await page.waitForTimeout(1500);
    await ctx.close();
  }
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ problems: report.problems.slice(0, 20), overflow: report.overflow, payload: report.payload }, null, 2));
})();
