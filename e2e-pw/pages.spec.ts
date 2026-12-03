import { test, expect } from '@playwright/test';
import { signInQuick, watch } from './helpers';

// Every page in the menu, opened as an admin at a desktop width and at a phone width. A page passes when it shows content, makes no
// failed API call, throws no script error and does not scroll sideways.
const ROUTES = [
  '/admin/dashboard', '/admin/daily-query', '/admin/todays-events', '/admin/daily-report', '/admin/insights', '/admin/confirmed-events', '/admin/calendar',
  '/admin/operations', '/admin/function-sheets', '/admin/follow-ups', '/admin/customers', '/admin/assistant', '/admin/messages', '/admin/quotes',
  '/admin/invoices', '/admin/payments', '/admin/accounting', '/admin/cancellations', '/admin/notification',
  '/settings/rate-card', '/settings/pricing', '/settings/master-data', '/settings/assistant', '/settings/checklist', '/settings/accounting', '/settings/portal', '/settings/cancellation', '/settings/privacy', '/settings/import', '/settings/setup',
  '/settings/documents', '/settings/public-enquiry', '/settings/rooms', '/settings/business', '/settings/specials', '/settings/users', '/settings/roles', '/settings/approvals', '/settings/audit',
];

const SIZES = [{ name: 'desktop', width: 1366, height: 800 }, { name: 'phone', width: 390, height: 844 }];

for (const size of SIZES) {
  test.describe(`pages at ${size.name} width`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    for (const route of ROUTES) {
      test(route, async ({ page }) => {
        await signInQuick(page);
        const problems = watch(page);
        await page.goto(`/#${route}`);
        await page.waitForLoadState('networkidle');
        await expect(page.locator('.ui-skeleton')).toHaveCount(0, { timeout: 15_000 });

        const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
        expect(text.length, 'the page shows something').toBeGreaterThan(40);
        await expect(page.locator('h1, h2, h3, .ui-card, .ui-empty').first(), 'a heading or a card is visible').toBeVisible();
        expect(new URL(page.url()).hash, 'stayed on the page (not bounced elsewhere)').toBe(`#${route}`);
        await expect(page.locator('.swal2-popup')).toHaveCount(0);

        // sideways scrolling is the usual phone-layout failure; name the widest offenders if it happens
        const overflow = await page.evaluate(() => {
          const limit = window.innerWidth;
          if (document.documentElement.scrollWidth <= limit + 1) return [];
          return [...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > limit + 1 && getComputedStyle(e).position !== 'fixed')
            .slice(0, 5).map(e => `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]}`);
        });
        expect(overflow, 'no sideways scrolling').toEqual([]);

        expect(problems.failed, 'failed API calls').toEqual([]);
        expect(problems.errors, 'script or console errors').toEqual([]);
      });
    }
  });
}
