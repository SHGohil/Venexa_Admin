import { test, expect } from '@playwright/test';
import { signInQuick } from './helpers';

// UI-11: in the package editor the GST box had room for one digit (18% showed as "1") and the item and description were cut.
test('a package line can be read: the GST rate, the price, the item and its description', async ({ page }) => {
  await signInQuick(page);
  await page.goto('/#/settings/pricing');
  await page.getByRole('tab', { name: /^Packages/ }).click();
  await page.getByRole('button', { name: /Add package/ }).first().click();
  await page.getByLabel('Description of line 1').fill('Hall rent for the Grand Ballroom');
  await page.getByLabel('Price of line 1').fill('1500000.50');
  await page.getByLabel('GST of line 1').selectOption({ label: '18%' });

  for (const [width, height] of [[1440, 900], [1024, 768], [390, 844]]) {
    await page.setViewportSize({ width, height });
    for (const label of ['Description of line 1', 'Price of line 1', 'GST of line 1']) {
      const spare = await page.getByLabel(label).evaluate(box => {
        const field = box as HTMLInputElement | HTMLSelectElement;
        const style = getComputedStyle(field);
        const pen = document.createElement('canvas').getContext('2d')!;
        pen.font = style.font;
        const text = field instanceof HTMLSelectElement ? field.selectedOptions[0].text.trim() : field.value;
        return field.offsetWidth - 2 * parseFloat(style.borderLeftWidth) - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - pen.measureText(text).width;
      });
      expect(spare, `${label} at ${width}`).toBeGreaterThanOrEqual(0);
    }
  }
});
