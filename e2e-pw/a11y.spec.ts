import { test, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'fs';
import { ROUTES, api, bookFree, iso, signInQuick } from './helpers';
import { Finding, contrast, focusOutline } from './a11y';

// Backlog T38: every page in the menu, in the light and the dark theme, meets WCAG 2.2 AA contrast (text 4.5:1, large text and
// control borders 3:1) and shows a visible focus outline on the first stops of the Tab key. The findings go to test-results/a11y/.

for (const theme of ['light', 'dark']) {
  test(`contrast and focus, ${theme} theme`, async ({ page }) => {
    test.setTimeout(10 * 60_000);
    await page.addInitScript(t => { try { localStorage.setItem('theme', t); } catch { /* storage blocked: the default theme is fine */ } }, theme);
    await signInQuick(page);

    const all: (Finding & { route: string })[] = [];
    for (const route of ROUTES) {
      await page.goto(`/#${route}`);
      await page.waitForLoadState('networkidle');
      // a hash change does not reset the network-idle state, so the page's own first call may still be running: wait for its
      // loading placeholders to go too, so colours are measured on the page as people see it, not half-way through loading
      await page.locator('.ui-skeleton:not(.cal-hall-skel)').first().waitFor({ state: 'detached', timeout: 5_000 }).catch(() => {});
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(200);
      for (const f of await contrast(page)) all.push({ ...f, route });
      for (const f of await focusOutline(page)) all.push({ ...f, route });
    }

    // one line per colour pair, with where it was seen
    const groups = new Map<string, { f: Finding; routes: Set<string>; examples: Set<string> }>();
    for (const f of all) {
      const key = `${f.kind}|${f.fg}|${f.bg}|${f.ratio}`;
      const g = groups.get(key) ?? { f, routes: new Set<string>(), examples: new Set<string>() };
      g.routes.add(f.route);
      if (g.examples.size < 3) g.examples.add(f.what);
      groups.set(key, g);
    }
    const lines = [...groups.values()].sort((x, y) => x.f.ratio - y.f.ratio)
      .map(g => `| ${g.f.kind} | ${g.f.fg} on ${g.f.bg} | ${g.f.ratio} (needs ${g.f.need}) | ${g.routes.size} | ${[...g.examples].join('; ').replace(/\|/g, '/')} |`);
    mkdirSync('test-results/a11y', { recursive: true });
    writeFileSync(`test-results/a11y/${theme}.md`, `# Contrast and focus, ${theme} theme\n\n${all.length} findings, ${groups.size} distinct.\n\n| Kind | Colours | Ratio | Pages | Examples |\n|---|---|---|---|---|\n${lines.join('\n')}\n`);
    console.log(`${theme}: ${all.length} findings, ${groups.size} distinct`);

    expect(lines, `contrast or focus problems in the ${theme} theme (test-results/a11y/${theme}.md)`).toEqual([]);
  });
}

// Phase 10.1: the pages and dialogs the menu loop above does not reach: the sign-in page with its two password cards (signed
// out), and the settings dialogs, in both themes.
for (const theme of ['light', 'dark']) {
  test(`contrast and focus on sign-in and the settings dialogs, ${theme} theme`, async ({ page }) => {
    test.setTimeout(5 * 60_000);
    await page.addInitScript(t => { try { localStorage.setItem('theme', t); } catch { /* storage blocked: the default theme */ } }, theme);
    const all: (Finding & { where: string })[] = [];
    const check = async (where: string) => {
      await page.waitForTimeout(300);
      for (const f of await contrast(page)) all.push({ ...f, where });
      for (const f of await focusOutline(page)) all.push({ ...f, where });
    };

    await page.goto('/#/auth/login');
    await expect(page.locator('#email')).toBeVisible();
    await check('sign in');
    await page.getByRole('button', { name: 'Forgot password?' }).click();
    await check('forgot password');

    await signInQuick(page);
    await page.goto('/#/settings/users');
    await page.reload();   // the quick sign-in applies on a page load; the hash change above is not one
    await page.getByLabel('Search users').fill('e2e_admin');
    await page.getByRole('button', { name: /^Options for e2e_admin$/ }).click();
    await page.getByRole('menuitem', { name: 'Edit' }).click();
    await check('user dialog');
    await page.keyboard.press('Escape');
    await page.goto('/#/settings/roles');
    await page.getByRole('button', { name: '+ New role' }).click();
    await check('role editor');
    await page.keyboard.press('Escape');
    await page.goto('/#/settings/master-data');
    await page.getByRole('button', { name: /^\+ Add/ }).click();
    await check('master data dialog');

    const lines = [...new Set(all.map(f => `| ${f.where} | ${f.kind} | ${f.fg} on ${f.bg} | ${f.ratio} (needs ${f.need}) | ${f.what.replace(/\|/g, '/')} |`))];
    mkdirSync('test-results/a11y', { recursive: true });
    writeFileSync(`test-results/a11y/signin-dialogs-${theme}.md`, `# Sign-in and settings dialogs, ${theme} theme\n\n| Where | Kind | Colours | Ratio | Example |\n|---|---|---|---|---|\n${lines.join('\n')}\n`);
    expect(lines, `contrast or focus problems on sign-in or the dialogs, ${theme} theme`).toEqual([]);
  });
}

// Phase 12: the customer's pages (no staff sign-in): a booking's private page and the enquiry page, in both themes.
for (const theme of ['light', 'dark']) {
  test(`contrast and focus on the customer pages, ${theme} theme`, async ({ page }) => {
    test.setTimeout(3 * 60_000);
    await page.addInitScript(t => { try { localStorage.setItem('theme', t); } catch { /* storage blocked: the default theme */ } }, theme);
    const a = api();
    await a.post('/Settings/portal', { enabled: true, advancePercent: 25 });
    const venues: { venueId: number }[] = await a.get('/Venues');
    await a.post('/Settings/public', { enabled: true, venueIds: venues.map(v => v.venueId), intro: 'E2E intro', alertPhones: '' });
    let eventsId = 0;
    for (const venue of ['6', '5', '4', '3', '2']) {
      try {
        eventsId = (await a.post('/Events', { eventDate: `${iso(230)}T00:00:00`, eventEndDate: `${iso(230)}T00:00:00`, personName: 'E2E Exec', guestName: 'E2E A11y Customer',
          phonenumber: `95${String(Date.now() % 1e8).padStart(8, '0')}`, venueIds: venue, eventTypeId: 1, eventTimeIds: '1', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 50 })).eventsId;
        break;
      } catch (e) { if (!/already booked/i.test(String(e))) throw e; }
    }
    await a.post('/Settings/business', { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });
    const q = await a.post('/Quotes', { eventsId, lines: [{ description: 'Hall rent', quantity: 1, unitPrice: 100000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' }] });
    await a.post(`/Quotes/${q.quoteId}/send`);
    const link = await a.post('/PortalLinks', { eventsId });

    const all: (Finding & { where: string })[] = [];
    const check = async (where: string) => {
      await page.waitForTimeout(300);
      for (const f of await contrast(page)) all.push({ ...f, where });
      for (const f of await focusOutline(page)) all.push({ ...f, where });
    };
    await page.goto(`/#/portal/${link.token}`);
    await expect(page.locator('.pt-facts')).toBeVisible({ timeout: 15_000 });
    await check('customer page');
    await page.goto('/#/enquire');
    await page.reload();
    await expect(page.locator('.pe-venue').first()).toBeVisible({ timeout: 15_000 });
    await page.locator('.pe-venue').first().click();
    await expect(page.locator('.pe-day').first()).toBeVisible();
    await check('enquiry page');

    const lines = [...new Set(all.map(f => `| ${f.where} | ${f.kind} | ${f.fg} on ${f.bg} | ${f.ratio} (needs ${f.need}) | ${f.what.replace(/\|/g, '/')} |`))];
    mkdirSync('test-results/a11y', { recursive: true });
    writeFileSync(`test-results/a11y/customer-${theme}.md`, `# Customer pages, ${theme} theme` + '\n\n' + lines.join('\n') + '\n');
    expect(lines, `contrast or focus problems on the customer pages, ${theme} theme`).toEqual([]);
  });
}

test.describe('settings for screen readers (Phase 10.1)', () => {
  test('a settings switch is named by its setting and described by its effect; row menus say whose they are', async ({ page }) => {
    await signInQuick(page);
    await page.goto('/#/settings/automations');
    const sw = page.getByRole('switch', { name: 'Add a first follow-up to every new enquiry', exact: true });
    await expect(sw).toBeVisible({ timeout: 15_000 });
    await expect(sw).toHaveAttribute('aria-describedby', 'auFirst-d');
    await expect(page.locator('#auFirst-d')).toContainText('appears on Follow-ups');

    await page.goto('/#/settings/users');
    await expect(page.getByRole('button', { name: 'Options for e2e_admin', exact: true })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toContainText('All settings');
  });
});

// ---- keyboard and screen-reader behaviour (T38) ----------------------------------------------------------------------------------

test.describe('keyboard and screen readers', () => {
  test('the menu says where you are, opens and closes from the keyboard, and the account menu opens with a tap', async ({ page }) => {
    await signInQuick(page);
    await page.goto('/#/daily-report');
    await expect(page.locator('.ui-nav a[aria-current="page"]')).toHaveText(/Daily Report/);

    const account = page.getByRole('button', { name: 'Account menu' });
    await expect(account).toHaveAttribute('aria-expanded', 'false');
    await account.click();
    await expect(account).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(account).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeHidden();

    // on a phone the menu is a drawer: the button says whether it is open, and Esc closes it
    await page.setViewportSize({ width: 390, height: 844 });
    const menu = page.getByRole('button', { name: 'Menu', exact: true });
    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await expect(menu).toBeFocused();
  });

  test('tabs are one stop, say which is chosen, and the arrow keys move between them', async ({ page }) => {
    await signInQuick(page);
    await page.goto('/#/follow-ups');
    const tabs = page.getByRole('tab');
    await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('[role="tab"][tabindex="0"]')).toHaveCount(1);
    await tabs.first().focus();
    await page.keyboard.press('ArrowRight');
    await expect(tabs.nth(1)).toBeFocused();
    await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
    await expect(tabs.first()).toHaveAttribute('aria-selected', 'false');
    await page.keyboard.press('End');
    await expect(tabs.last()).toHaveAttribute('aria-selected', 'true');
  });

  test('the calendar is one stop moved with the arrows, and says what each day holds', async ({ page }) => {
    await signInQuick(page);
    await page.goto('/#/calendar');
    const cells = page.locator('td[data-cell]');
    await expect(cells.first()).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('td[data-cell][tabindex="0"]')).toHaveCount(1);
    await cells.first().focus();
    await page.keyboard.press('ArrowRight');
    await expect(cells.nth(1)).toBeFocused();
    await expect(cells.nth(1)).toHaveAttribute('aria-label', /: (nothing booked|confirmed booking|held|hold lapsed|enquiry|lost enquiry)$/);
  });

  test('a clickable row opens with Space, and the dialog it opens is named by its title', async ({ page }) => {
    await signInQuick(page);
    await page.goto('/#/customers');
    const row = page.locator('tr.ui-clickable').first();
    await expect(row).toBeVisible({ timeout: 15_000 });
    await row.focus();
    await page.keyboard.press('Space');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const titleId = await dialog.getAttribute('aria-labelledby');
    expect(titleId).toBeTruthy();
    await expect(page.locator(`[id="${titleId}"]`)).toBeVisible();
  });

  test('New Enquiry: venue before the slots, booked slots marked, and missing details said beside Save', async ({ page }) => {
    const a = api();
    // this test needs venue 8, slot 4 held on its day, so the day moves on when an earlier run already used it
    const { day } = await bookFree(a, {
      eventDate: `${iso(700 + (Date.now() % 40))}T00:00:00`, personName: 'E2E Exec', guestName: 'E2E Slot holder',
      phonenumber: `91${String(Date.now() % 100000000).padStart(8, '0')}`, venueIds: '8', eventTypeId: 1, eventTimeIds: '4', eventStatusId: 2, eventFoodtypeId: 1, comment: 'e2e', guestCount: 40,
    }, { fixedPlace: true });

    await signInQuick(page);
    await page.goto('/#/daily-query');

    // nothing filled in: said beside the button, and the cursor goes to the first field to fix
    await page.getByRole('button', { name: 'Save enquiry' }).click();
    await expect(page.locator('.aq-missing')).toContainText('Please add');
    await expect(page.locator('.swal2-popup')).toHaveCount(0);
    const focused = page.locator(':focus');
    await expect(focused).toHaveAttribute('aria-invalid', 'true');
    await expect(focused).toHaveAttribute('aria-describedby', /ui-err-/);

    // the order on the page: date, venue, then time
    const order = await page.locator('label[for="eventDate"], label[for="venueIds"], label[for="eventTimeIds"]').evaluateAll(ls => ls.map(l => l.getAttribute('for')));
    expect(order).toEqual(['eventDate', 'venueIds', 'eventTimeIds']);

    await page.locator('#eventDate').fill(day);
    await page.locator('#eventDate').dispatchEvent('change');
    const venues = await a.get('/Venues');
    await page.locator('#venueIds').click();
    await page.locator('.ng-dropdown-panel .ng-option', { hasText: venues.find((v: any) => v.venueId === 8).venueName }).first().click();
    await page.keyboard.press('Escape');
    await expect(page.getByText('Slots already booked on that date', { exact: false })).toBeVisible({ timeout: 10_000 });
    await page.locator('#eventTimeIds').click();
    await expect(page.locator('.ng-dropdown-panel .ng-option-disabled', { hasText: '(booked)' })).toHaveCount(1);
  });
});
