const { chromium } = require('D:/A -Sumita/Sumi/Project/Venexa/Venexa_Admin/node_modules/playwright');
const t = require('child_process').execSync(`node "${__dirname}/tok.cjs"`).toString().trim();
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  for (const route of (process.argv[2] || '/admin/payments,/admin/dashboard').split(',')) {
    const ctx = await b.newContext(); await ctx.addInitScript(tok => localStorage.setItem('user', JSON.stringify({ token: tok, userdata: { userId: 29 } })), t);
    const p = await ctx.newPage(); const rows = [];
    p.on('requestfinished', async rq => { const s = await rq.sizes().catch(() => null); const r = await rq.response(); rows.push({ u: rq.url().replace('http://localhost:4300/', '').replace(/^http:\/\/localhost:5097\/api/, 'API').slice(0, 70), kb: s ? (s.responseBodySize / 1024) : 0, ms: r ? Math.round(rq.timing().responseEnd) : 0, type: rq.resourceType(), enc: r ? (await r.allHeaders())['content-encoding'] || '' : '' }); });
    await p.goto('http://localhost:4300/#' + route); await p.waitForLoadState('networkidle'); await p.waitForTimeout(500);
    const by = {}; for (const r of rows) by[r.type] = (by[r.type] || 0) + r.kb;
    console.log(route, Object.entries(by).map(([k, v]) => `${k} ${v.toFixed(0)}kB`).join(', '));
    rows.sort((a, b) => b.kb - a.kb).slice(0, 9).forEach(r => console.log(`   ${r.kb.toFixed(1).padStart(7)} kB ${r.enc.padEnd(5)} ${r.type.padEnd(10)} ${r.u}`));
    await ctx.close();
  }
  await b.close();
})();
