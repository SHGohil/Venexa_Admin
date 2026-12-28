import { test, expect, Page } from '@playwright/test';
import { signInQuick } from './helpers';

// UI-06: the Save bar that stays at the bottom of the screen covered the field reached with Tab.

/** Tabs from the first field to Save; the fields that were completely covered or off the screen when they were reached. */
async function hiddenFields(page: Page, first: string): Promise<string[]> {
  await page.locator(first).focus();
  const hidden: string[] = [];
  for (let i = 0; i < 60; i++) {
    const at = await page.evaluate(() => {
      const field = document.activeElement as HTMLElement;
      const { left, top, width, height } = field.getBoundingClientRect();
      const seen = [.1, .5, .9].some(x => [.12, .5, .88].some(y => {
        const there = document.elementFromPoint(left + width * x, top + height * y);
        return !!there && (field.contains(there) || !!(field as HTMLInputElement).labels?.[0]?.contains(there));
      }));
      return { id: field.id || field.textContent?.trim(), seen, save: field.matches('.ui-savebar .ui-btn-primary') };
    });
    if (at.save) { return hidden; }
    if (!at.seen) { hidden.push(`${at.id}`); }
    await page.keyboard.press('Tab');
    await page.waitForTimeout(30);
  }
  throw new Error('Tab never reached Save');
}

for (const { width, height } of [{ width: 390, height: 844 }, { width: 844, height: 390 }, { width: 1440, height: 900 }]) {
  test(`every field of Business Profile and New Enquiry stays clear of the Save bar at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await signInQuick(page);
    await page.goto('/#/settings/business');
    await expect(page.locator('#bsLegal')).toBeVisible({ timeout: 15_000 });
    expect(await hiddenFields(page, '#bsLegal')).toEqual([]);

    await page.goto('/#/daily-query');
    await page.locator('.aq-more-toggle').click();
    expect(await hiddenFields(page, '#phonenumber')).toEqual([]);

    // the bar is taller while it says what is missing
    await page.locator('.ui-savebar .ui-btn-primary').click();
    await expect(page.locator('.aq-missing')).toBeVisible();
    expect(await hiddenFields(page, '#phonenumber')).toEqual([]);
  });
}

test('"Back to the top" does not sit on Save, and reaching Save does not move the page', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signInQuick(page);
  await page.goto('/#/settings/business');
  await expect(page.locator('#bsLegal')).toBeVisible({ timeout: 15_000 });
  await page.waitForLoadState('networkidle');   // a part that arrives later moves the page by itself
  await page.evaluate(() => scrollTo(0, 900));
  const up = await page.locator('.tap-top').boundingBox();
  const bar = await page.locator('.ui-savebar').boundingBox();
  expect(up!.y + up!.height).toBeLessThanOrEqual(bar!.y);

  const before = await page.evaluate(() => scrollY);
  await page.locator('.ui-savebar .ui-btn-primary').focus();
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => scrollY)).toBe(before);
});
