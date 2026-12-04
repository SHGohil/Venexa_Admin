const { chromium } = require('D:/A -Sumita/Sumi/Project/Venexa/Venexa_Admin/node_modules/playwright');
const fs = require('fs'); const t = require('child_process').execSync('node tok.cjs').toString().trim();
const docs = [['/admin/quotes/23/print', 'quote'], ['/admin/invoices/19', 'invoice'], ['/admin/payments/22/receipt', 'receipt']];
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  await ctx.addInitScript(t => localStorage.setItem('user', JSON.stringify({ token: t, userdata: { userId: 29 } })), t);
  const p = await ctx.newPage();
  for (const [route, name] of docs) {
    await p.goto('http://localhost:4300/#' + route); await p.waitForLoadState('networkidle'); await p.waitForTimeout(800);
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }).catch(() => null), p.getByRole('button', { name: 'Download PDF' }).first().click()]);
    let info = 'no download';
    if (dl) { const f = `p8/after/${name}.pdf`; await dl.saveAs(f); const head = fs.readFileSync(f).subarray(0, 5).toString(); info = `${dl.suggestedFilename()} ${fs.statSync(f).size} bytes, starts ${head}`; }
    await p.emulateMedia({ media: 'print' });
    const barShown = await p.locator('.qp-actions').isVisible();
    const sidebar = await p.locator('app-sidebar, .ui-nav').first().isVisible().catch(() => false);
    await p.screenshot({ path: `p8/after/print-${name}.png`, fullPage: true });
    await p.emulateMedia({ media: 'screen' });
    console.log(name.padEnd(8), info, '| print: action bar visible', barShown, '| menu visible', sidebar);
  }
  // the agreement PDF, from the ledger of a booking with an agreement (if any in the preview data)
  await b.close();
})();
