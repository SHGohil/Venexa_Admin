// usage: node peek.cjs <route> <out.png> [width=1440] [theme=light] [steps.json]
// steps: [{"click": "selector"}, {"fill": ["selector","value"]}, {"wait": 800}, {"store": {"key":"value"}}]
const PROJ = 'D:/A -Sumita/Sumi/Project/Venexa/Venexa_Admin';
const { chromium } = require(PROJ + '/node_modules/playwright');
const { createHmac } = require('crypto');
const fs = require('fs');
const [route, out, width = '1440', theme = 'light', stepsFile] = process.argv.slice(2);
const KEY = 'e2e-throwaway-signing-key-0123456789-abcdef';
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
function token(id = 29) {
  const h = b64({ alg: 'HS256', typ: 'JWT' });
  const b = b64({ 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier': String(id), 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name': 'e2e', roleId: '1', exp: Math.floor(Date.now() / 1000) + 3000, iss: 'venexaConventionWebApiIssuer', aud: 'venexaConventionWebApiaAudience' });
  return `${h}.${b}.${createHmac('sha256', KEY).update(`${h}.${b}`).digest('base64url')}`;
}
(async () => {
  const steps = stepsFile ? JSON.parse(fs.readFileSync(stepsFile, 'utf8')) : [];
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const ctx = await browser.newContext({ viewport: { width: Number(width), height: 900 }, reducedMotion: 'reduce' });
  const store = Object.assign({}, ...steps.filter(s => s.store).map(s => s.store));
  await ctx.addInitScript(([t, st]) => { localStorage.setItem('user', JSON.stringify({ token: t, userdata: { userId: 29, userName: 'e2e', roleId: 1 } })); for (const [k, v] of Object.entries(st)) localStorage.setItem(k, v); }, [token(), store]);
  const page = await ctx.newPage();
  const problems = [];
  page.on('pageerror', e => problems.push('script: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push('console: ' + m.text().slice(0, 200)); });
  page.on('response', r => { if (r.url().includes('/api/') && r.status() >= 400 && !/by-phone/.test(r.url())) problems.push(`${r.status()} ${r.url().replace(/^.*\/api/, '/api')}`); });
  await page.goto('http://localhost:4300/#' + route);
  await page.evaluate(th => document.documentElement.setAttribute('data-theme', th), theme);
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForFunction(() => !document.querySelector('.ui-skeleton'), null, { timeout: 15000 }).catch(() => {});
  for (const s of steps) {
    if (s.click) await page.locator(s.click).first().click();
    if (s.fill) await page.locator(s.fill[0]).first().fill(s.fill[1]);
    if (s.wait) await page.waitForTimeout(s.wait);
    if (s.eval) { await page.evaluate(s.eval); await page.waitForTimeout(300); }
    if (s.click || s.fill) { await page.waitForLoadState('networkidle').catch(() => {}); await page.waitForTimeout(400); }
  }
  await page.waitForTimeout(500);
  const sx = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  await page.screenshot({ path: out, fullPage: !steps.some(s => s.viewportOnly) });
  console.log(JSON.stringify({ overflow: sx, problems }));
  await browser.close();
})();
