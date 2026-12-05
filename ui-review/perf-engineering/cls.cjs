const { chromium } = require('D:/A -Sumita/Sumi/Project/Venexa/Venexa_Admin/node_modules/playwright');
const fs=require('fs'),path=require('path');
const t = require('child_process').execSync(`node "${__dirname}/tok.cjs"`).toString().trim();
const ids = JSON.parse(fs.readFileSync(path.join(__dirname, 'ids13.json')));
(async () => { const b = await chromium.launch({ channel: 'chrome' });
  for (const r of (process.argv[2]||`/admin/bookings/${ids.event},/admin/invoices/${ids.invoice},/admin/calendar,/admin/payments,/admin/operations`).split(',')) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await ctx.addInitScript(tok => { localStorage.setItem('user', JSON.stringify({ token: tok, userdata: { userId: 29 } })); window.__s = [];
      new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__s.push({ v: +e.value.toFixed(3), t: Math.round(e.startTime), src: (e.sources || []).map(s => { const n = s.node; if (!n || !n.tagName) return '#text'; return n.tagName.toLowerCase() + (n.className && typeof n.className === 'string' ? '.' + n.className.trim().split(/\s+/).slice(0, 3).join('.') : '') + ` ${s.previousRect.y}->${s.currentRect.y} h${s.previousRect.height}->${s.currentRect.height}`; }) }); }).observe({ type: 'layout-shift', buffered: true }); }, t);
    const p = await ctx.newPage(); const cdp = await ctx.newCDPSession(p);
    await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 2e5, uploadThroughput: 9e4 }); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await p.goto('http://localhost:4300/#' + r); await p.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => {}); await p.waitForTimeout(1500);
    const s = await p.evaluate(() => window.__s);
    console.log(r, 'CLS', s.reduce((a, x) => a + x.v, 0).toFixed(3)); s.filter(x => x.v >= 0.01).forEach(x => console.log(`   ${x.v} @${x.t}ms  ${x.src.slice(0, 3).join(' | ')}`));
    await ctx.close(); }
  await b.close(); })();
