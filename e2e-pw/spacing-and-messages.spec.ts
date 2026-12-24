import { test, expect, Locator, Page } from '@playwright/test';
import { PAGES, WINDOWS, formOf, seedForms } from './form-cases';
import { PASSWORD, api, bookFree, iso, signIn, signInQuick } from './helpers';

// UI-28, 29, 34, 36, 39: things that belong together stand level and have room. UI-31, 38: the page says what really happened.

const a = api();
const box = async (item: Locator) => (await item.boundingBox())!;

/** Boxes with a typed text wider than the box. */
const cutTexts = (page: Page, row: string) => page.locator(row).evaluateAll(rows => rows.flatMap(r =>
  Array.from(r.querySelectorAll<HTMLInputElement>('input:not([type=time]):not([type=number])')).filter(i => i.scrollWidth > i.clientWidth + 1).map(i => i.value)));

for (const form of [...WINDOWS, ...PAGES].filter(f => ['a seasonal price', 'a package', 'a payment', 'Accounting & Calendar'].includes(f.name))) {
  test(`${form.name}: fields beside each other stay level when one of them has a message (UI-28)`, async ({ page }) => {
    const seed = await seedForms();
    await signInQuick(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await form.open(page, seed);
    await form.spoil(page);
    await page.getByRole('button', { name: form.save, exact: true }).last().click();
    await expect(formOf(page).locator('.ui-field .ui-err').first()).toBeVisible();
    const uneven = await formOf(page).evaluate(el => {
      const fields = Array.from(el.querySelectorAll('.ui-field')).map(f => ({ f, top: f.getBoundingClientRect().top, control: f.querySelector('input, select, textarea')?.getBoundingClientRect() }));
      return fields.flatMap((x, i) => fields.slice(i + 1).filter(y => x.control?.height && y.control?.height && x.f.parentElement === y.f.parentElement
        && Math.abs(x.top - y.top) < 4 && Math.abs(x.control.top - y.control.top) > 1).map(y => `${x.f.textContent?.trim().slice(0, 30)} / ${y.f.textContent?.trim().slice(0, 30)}`));
    });
    expect(uneven).toEqual([]);
  });
}

test("the assistant's figures start in line with their title (UI-29)", async ({ page }) => {
  await signInQuick(page);
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/#/settings/assistant');
    const card = page.locator('.ast-usage');
    await expect(card.locator('dt').first()).toBeVisible();
    const [title, figure] = [await box(card.locator('h2, h3').first()), await box(card.locator('dt').first())];
    expect(Math.abs(title.x - figure.x), `${width} wide`).toBeLessThanOrEqual(1);
  }
});
