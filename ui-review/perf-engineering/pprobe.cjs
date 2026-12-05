// usage: node pprobe.cjs <seconds> <callers> <label>   steady load on the review API (throwaway DB); per-endpoint percentiles.
const t = require('child_process').execSync('node tok.cjs').toString().trim();
const fs = require('fs');
const API = 'http://localhost:5097/api';
const d = new Date(); const pad = n => String(n).padStart(2, '0'); const today = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const y0 = `${d.getFullYear()}-01-01`;
const paths = ['/me', '/Events/2/status?page=1&pageSize=50', `/Calenderview/${d.getFullYear()}/${d.getMonth() + 1}`, '/SpecialDates', `/Operations/day?date=${today}&mine=false`,
  '/Customers?page=1&pageSize=50', '/Assist/attention', `/Insights?from=${y0}&to=${today}`, '/Insights/filters', '/Payments/outstanding', '/EventNotifications', '/FollowUps?tab=today'];
const [secs = 240, callers = 4, label = 'run'] = process.argv.slice(2);
const end = Date.now() + Number(secs) * 1000; const all = [];
async function caller(i) {
  let k = i * 3;
  while (Date.now() < end) {
    const p = paths[k++ % paths.length]; const s = Date.now();
    try { const r = await fetch(API + p, { headers: { Authorization: 'Bearer ' + t } }); await r.arrayBuffer(); all.push({ p, ms: Date.now() - s, st: r.status }); }
    catch { all.push({ p, ms: Date.now() - s, st: 'ERR' }); }
    await new Promise(r => setTimeout(r, 200));
  }
}
const pct = (a, f) => a[Math.min(a.length - 1, Math.floor(a.length * f))];
(async () => {
  await Promise.all(Array.from({ length: Number(callers) }, (_, i) => caller(i)));
  const ms = all.map(x => x.ms).sort((a, b) => a - b);
  const out = { label, callers: Number(callers), secs: Number(secs), requests: all.length, errors: all.filter(x => x.st !== 200).length,
    p50: pct(ms, .5), p95: pct(ms, .95), p99: pct(ms, .99), max: ms[ms.length - 1], over2s: all.filter(x => x.ms >= 2000).length, endpoints: {} };
  for (const p of paths) { const a = all.filter(x => x.p === p).map(x => x.ms).sort((x, y) => x - y); if (a.length) out.endpoints[p] = { n: a.length, p50: pct(a, .5), p95: pct(a, .95), max: a[a.length - 1], status: [...new Set(all.filter(x => x.p === p).map(x => x.st))].join(',') }; }
  fs.writeFileSync(`pprobe-${label}.json`, JSON.stringify(out, null, 1));
  console.log(JSON.stringify({ ...out, endpoints: undefined }));
  for (const [p, e] of Object.entries(out.endpoints)) console.log(`  ${p.padEnd(46)} n=${String(e.n).padStart(4)} p50=${String(e.p50).padStart(5)} p95=${String(e.p95).padStart(6)} max=${String(e.max).padStart(6)} st=${e.status}`);
})();
