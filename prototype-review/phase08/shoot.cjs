// usage: node shoot.cjs <outDir> <widths comma> <theme> route1=name1 route2=name2 ...
const path = require('path'); const fs = require('fs');
const { chromium } = require('D:/A -Sumita/Sumi/Project/Venexa/Venexa_Admin/node_modules/playwright');
const { execSync } = require('child_process');
const [OUT, widths, theme, ...pairs] = process.argv.slice(2);
fs.mkdirSync(OUT, { recursive: true });
const token = execSync(`node "${__dirname}/tok.cjs" 29`).toString().trim();
const report = [];
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  for (const w of widths.split(',').map(Number)) {
    const ctx = await b.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' });
    await ctx.addInitScript(t => localStorage.setItem('user', JSON.stringify({ token: t, userdata: { userId: 29, userName: 'e2e', roleId: 1 } })), token);
    const p = await ctx.newPage();
    let problems = [];
    p.on('pageerror', e => problems.push('script: ' + e.message.slice(0, 150)));
    p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push('console: ' + m.text().slice(0, 150)); });
    p.on('response', r => { if (r.url().includes('/api/') && r.status() >= 400) problems.push(`${r.status()} ${r.url().replace(/^.*\/api/, '')}`); });
    for (const pair of pairs) {
      const [route, name] = pair.split('=');
      problems = [];
      await p.goto('http://localhost:4300/#' + route);
      await p.evaluate(th => document.documentElement.setAttribute('data-theme', th), theme);
      await p.waitForLoadState('networkidle').catch(() => {});
      await p.waitForFunction(() => !document.querySelector('.ui-skeleton'), null, { timeout: 15000 }).catch(() => {});
      await p.waitForTimeout(700);
      const overflow = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      const swal = await p.locator('.swal2-popup').count();
      await p.screenshot({ path: path.join(OUT, `${name}-${w}${theme === 'dark' ? '-dark' : ''}.png`), fullPage: true });
      report.push({ name, w, theme, overflow, swal, problems: [...problems] });
      if (overflow || swal || problems.length) console.log('!', name, w, theme, 'overflow', overflow, 'swal', swal, problems.slice(0, 3).join(' | '));
    }
    await ctx.close();
  }
  await b.close();
  fs.writeFileSync(path.join(OUT, `report-${theme}.json`), JSON.stringify(report, null, 2));
  console.log('views', report.length, 'with problems', report.filter(r => r.overflow || r.swal || r.problems.length).length);
})();
