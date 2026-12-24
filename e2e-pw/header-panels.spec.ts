import { test, expect } from '@playwright/test';
import { signInQuick } from './helpers';

// UI-09: the header's panels hung from their own button and ran off the left side of a phone.
test('the notification, help and account panels are whole on phones', async ({ page }) => {
  await signInQuick(page);
  await page.goto('/#/settings/business');
  for (const width of [320, 375, 390, 414, 640, 641]) {
    await page.setViewportSize({ width, height: 844 });
    for (const name of [/^Notifications/, 'Help and support', 'Account menu']) {
      const button = page.getByRole('banner').getByRole('button', { name });
      await button.click();
      const panel = page.locator('.ui-dd-open > .ui-dd-panel');
      await expect(panel).toBeVisible();
      const box = (await panel.boundingBox())!;
      expect(box.x, `${name} at ${width}`).toBeGreaterThanOrEqual(8);
      expect(box.x + box.width, `${name} at ${width}`).toBeLessThanOrEqual(width - 8);
      await page.keyboard.press('Escape');
      await expect(panel).toHaveCount(0);
    }
  }
});
