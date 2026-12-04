const { chromium } = require('D:/A -Sumita/Sumi/Project/Venexa/Venexa_Admin/node_modules/playwright');
const t = require('child_process').execSync('node tok.cjs').toString().trim();
const shots = [
  ['/admin/payments/event/1777', '+ Record payment', 'dlg-record'],
  ['/admin/payments/event/1777', 'Edit plan', 'dlg-plan'],
  ['/admin/payments/event/1777', 'Cancel booking…', 'dlg-cancel'],
  ['/admin/invoices/19', 'Issue a credit note', 'dlg-credit'],
  ['/admin/invoices/19', 'Email to customer', 'dlg-email'],
];
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  for (const w of [1440, 390]) for (const [route, button, name] of shots) {
    const ctx = await b.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' });
    await ctx.addInitScript(t => localStorage.setItem('user', JSON.stringify({ token: t, userdata: { userId: 29 } })), t);
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message)); p.on('response', r => { if (r.url().includes('/api/') && r.status() >= 400) errs.push(r.status() + ' ' + r.url()); });
    await p.goto('http://localhost:4300/#' + route); await p.waitForLoadState('networkidle'); await p.waitForTimeout(800);
    const btn = p.getByRole('button', { name: button }).first();
    if (!(await btn.count())) { console.log(name, w, 'no button'); await ctx.close(); continue; }
    await btn.click(); await p.waitForTimeout(1500);
    await p.screenshot({ path: `p8/after/${name}-${w}.png` });
    console.log(name, w, 'ok', errs.join(' | '));
    await ctx.close();
  }
  await b.close();
})();
