const { chromium } = require('D:/A -Sumita/Sumi/Project/Venexa/Venexa_Admin/node_modules/playwright');
const t = require('child_process').execSync('node tok.cjs').toString().trim();
const cases = [
  ['Reverse payment', '/admin/payments/event/1777', async p => p.getByRole('button', { name: 'Reverse' }).first().click()],
  ['Delete draft', '/admin/quotes', async p => { await p.getByLabel('Search quotes').fill('QT/2026-27/0027'); await p.waitForTimeout(1200); await p.locator('.qt-row').first().click(); await p.waitForTimeout(1500); await p.getByRole('button', { name: 'Delete draft' }).click(); }],
  ['Delete rate item', '/settings/rate-card', async p => p.getByRole('button', { name: 'Delete' }).first().click()],
  ['Delete pricing rule', '/settings/pricing', async p => p.getByRole('button', { name: 'Delete' }).first().click()],
  ['Delete package', '/settings/pricing', async p => { await p.getByRole('tab', { name: /Packages/ }).click(); await p.waitForTimeout(500); await p.getByRole('button', { name: 'Delete' }).first().click(); }],
];
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  for (const [name, route, act] of cases) {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript(t => localStorage.setItem('user', JSON.stringify({ token: t, userdata: { userId: 29 } })), t);
    const p = await ctx.newPage();
    await p.goto('http://localhost:4300/#' + route); await p.waitForLoadState('networkidle'); await p.waitForTimeout(800);
    let res;
    try {
      await act(p); await p.waitForTimeout(700);
      const danger = await p.locator('.swal2-confirm.ui-swal-danger').count();
      const bg = danger ? await p.locator('.swal2-confirm').evaluate(e => getComputedStyle(e).backgroundColor) : '-';
      if (name === 'Reverse payment') await p.screenshot({ path: 'p8/danger-reverse.png' });
      await p.locator('.swal2-cancel').click();   // never confirm
      res = `danger class ${danger ? 'yes' : 'NO'}, button colour ${bg}`;
    } catch (e) { res = 'could not open: ' + e.message.split('\n')[0]; }
    console.log(name.padEnd(20), res);
    await ctx.close();
  }
  await b.close();
})();
