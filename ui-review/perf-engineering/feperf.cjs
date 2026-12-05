// usage: node feperf.cjs <label> <profile desktop|mobile> [runs]
// Cold load of key pages on the optimised build (4300, gzip, local API on 5097): LCP, CLS, INP (one real interaction), transfer, API calls,
// duplicate API calls, JS heap; then in-app route changes (hash navigation) timed until the network is idle and no skeleton shows.
const fs = require('fs'), path = require('path');
const { chromium } = require('D:/A -Sumita/Sumi/Project/Venexa/Venexa_Admin/node_modules/playwright');
const t = require('child_process').execSync(`node "${__dirname}/tok.cjs"`).toString().trim();
const ids = JSON.parse(fs.readFileSync(path.join(__dirname, 'ids13.json')));
const [label = 'run', profile = 'desktop', runs = '3'] = process.argv.slice(2);
const pages = [
  ['dashboard', '/admin/dashboard', false], ['calendar', '/admin/calendar', false], ['daily-report', '/admin/daily-report', false],
  ['payments', '/admin/payments', false], ['insights', '/admin/insights', false], ['operations', '/admin/operations', false],
  ['booking', `/admin/bookings/${ids.event}`, false], ['invoice', `/admin/invoices/${ids.invoice}`, false],
  ['portal', `/portal/${ids.tokenA}`, true], ['enquire', '/enquire', true], ['login', '/auth/login', true],
];
const navs = ['/admin/calendar', '/admin/daily-report', '/admin/customers', '/admin/payments', '/admin/quotes', '/admin/insights', '/admin/operations', '/settings/users', '/admin/dashboard'];
const med = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  const vp = profile === 'mobile' ? { width: 390, height: 844 } : { width: 1440, height: 900 };
  const out = { label, profile, pages: {}, nav: {} };
  for (const [name, route, anon] of pages) {
    const samples = [];
    for (let i = 0; i < Number(runs); i++) {
      const ctx = await b.newContext({ viewport: vp, isMobile: profile === 'mobile', hasTouch: profile === 'mobile' });
      await ctx.addInitScript(([tok, anon]) => {
        if (!anon) localStorage.setItem('user', JSON.stringify({ token: tok, userdata: { userId: 29 } }));
        window.__lcp = 0; window.__cls = 0; window.__inp = 0;
        new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
        new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
        new PerformanceObserver(l => { for (const e of l.getEntries()) if (e.interactionId) window.__inp = Math.max(window.__inp, e.duration); }).observe({ type: 'event', buffered: true, durationThreshold: 16 });
      }, [t, anon]);
      const p = await ctx.newPage();
      const cdp = await ctx.newCDPSession(p);
      if (profile === 'mobile') {
        await cdp.send('Network.enable');
        await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      }
      const api = []; let bytes = 0;
      p.on('response', async r => { if (r.url().includes('/api/')) api.push(r.request().method() + ' ' + r.url().replace(/^.*\/api/, '')); });
      p.on('requestfinished', async rq => { try { const s = await rq.sizes(); bytes += s.responseBodySize + s.responseHeadersSize; } catch {} });
      const t0 = Date.now();
      await p.goto('http://localhost:4300/#' + route, { waitUntil: 'load' });
      await p.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => {});
      await p.locator('.ui-skeleton').first().waitFor({ state: 'detached', timeout: 30000 }).catch(() => {});
      const ready = Date.now() - t0;
      // one real interaction for INP: the first tab, else the first button in the main area
      const target = p.locator('main [role=tab], .ui-main [role=tab], [role=tablist] [role=tab]').nth(1);
      const tgt = (await target.count()) ? target : p.locator('main button:visible, .pe button:visible, form button:visible').first();
      if (await tgt.count()) { await tgt.click({ timeout: 5000, trial: false }).catch(() => {}); await p.waitForTimeout(600); }
      const m = await p.evaluate(() => ({ lcp: window.__lcp, cls: window.__cls, inp: window.__inp, heap: performance.memory ? performance.memory.usedJSHeapSize : 0,
        nav: performance.getEntriesByType('navigation')[0]?.domContentLoadedEventEnd || 0 }));
      const dup = Object.entries(api.reduce((a, k) => (a[k] = (a[k] || 0) + 1, a), {})).filter(([, n]) => n > 1).map(([k, n]) => `${k} x${n}`);
      samples.push({ ...m, ready, apiCalls: api.length, dup, kb: Math.round(bytes / 1024) });
      await ctx.close();
    }
    const s = { lcp: Math.round(med(samples.map(x => x.lcp))), cls: +med(samples.map(x => x.cls)).toFixed(3), inp: Math.round(med(samples.map(x => x.inp))),
      ready: med(samples.map(x => x.ready)), apiCalls: med(samples.map(x => x.apiCalls)), kb: med(samples.map(x => x.kb)), heapMB: +(med(samples.map(x => x.heap)) / 1048576).toFixed(1), dup: samples[0].dup };
    out.pages[name] = s;
    console.log(`${name.padEnd(13)} LCP ${String(s.lcp).padStart(5)} ms  CLS ${s.cls.toFixed(3)}  INP ${String(s.inp).padStart(4)} ms  ready ${String(s.ready).padStart(5)} ms  api ${String(s.apiCalls).padStart(2)}  ${String(s.kb).padStart(5)} kB  heap ${s.heapMB} MB  ${s.dup.length ? 'dup: ' + s.dup.join('; ') : ''}`);
  }
  // in-app navigation, warm (after the dashboard loaded)
  const ctx = await b.newContext({ viewport: vp });
  await ctx.addInitScript(tok => localStorage.setItem('user', JSON.stringify({ token: tok, userdata: { userId: 29 } })), t);
  const p = await ctx.newPage();
  if (profile === 'mobile') { const cdp = await ctx.newCDPSession(p); await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 }); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); }
  await p.goto('http://localhost:4300/#/admin/dashboard'); await p.waitForLoadState('networkidle').catch(() => {});
  for (let round = 0; round < 2; round++) for (const r of navs) {
    const t0 = Date.now();
    await p.evaluate(r => { location.hash = '#' + r; }, r);
    await p.waitForTimeout(50);
    await p.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => {});
    await p.locator('.ui-skeleton').first().waitFor({ state: 'detached', timeout: 30000 }).catch(() => {});
    (out.nav[r] = out.nav[r] || []).push(Date.now() - t0);
  }
  out.heapAfterNavMB = +((await p.evaluate(() => performance.memory.usedJSHeapSize)) / 1048576).toFixed(1);
  for (const [r, a] of Object.entries(out.nav)) console.log(`nav ${r.padEnd(22)} first ${a[0]} ms, again ${a[1]} ms`);
  console.log('heap after 18 navigations', out.heapAfterNavMB, 'MB');
  fs.writeFileSync(`feperf-${label}-${profile}.json`, JSON.stringify(out, null, 1));
  await b.close();
})();
