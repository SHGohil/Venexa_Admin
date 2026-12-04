const { chromium } = require('D:/A -Sumita/Sumi/Project/Venexa/Venexa_Admin/node_modules/playwright');
const { execSync } = require('child_process');
const ROUTES = (require('fs').readFileSync('fin-routes.txt', 'utf8').trim().split(/\s+/)).map(p => p.split('='));
const ROLES = { 'Sales Executive': 64, 'Sales Manager': 63, 'Accounts': 65, 'Operations': 66, 'Floor staff': 67 };
const out = [];
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  for (const [role, id] of Object.entries(ROLES)) {
    const t = execSync(`node tok.cjs ${id}`).toString().trim();
    for (const [route, name] of ROUTES) {
      const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
      await ctx.addInitScript(([t, id]) => localStorage.setItem('user', JSON.stringify({ token: t, userdata: { userId: id } })), [t, id]);
      const p = await ctx.newPage(); const failed = [];
      p.on('response', r => { if (r.url().includes('/api/') && r.status() >= 400) failed.push(`${r.status()} ${r.url().replace(/^.*\/api/, '')}`); });
      await p.goto('http://localhost:4300/#' + route); await p.waitForLoadState('networkidle'); await p.waitForTimeout(900);
      const opened = p.url().includes(route) ? 'opened' : 'redirected';
      const swal = await p.locator('.swal2-popup').count();
      const btns = opened === 'opened' ? (await p.locator('main button, main a.ui-btn, .page-body button, .page-body a.ui-btn').allInnerTexts()).map(s => s.trim()).filter(s => /Record|Reverse|Cancel|Issue|Email|Plan|Edit|Delete|New|Send|Write|Download|Add/.test(s)) : [];
      out.push({ role, name, opened, swal, failed, actions: [...new Set(btns)] });
      console.log(role.padEnd(16), name.padEnd(14), opened.padEnd(10), 'swal', swal, failed.slice(0, 2).join(' '), '|', [...new Set(btns)].slice(0, 8).join(', '));
      await ctx.close();
    }
  }
  await b.close();
  require('fs').writeFileSync('p8/roles8.json', JSON.stringify(out, null, 2));
})();
