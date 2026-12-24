import { Page, expect, test } from '@playwright/test';
import { signInQuick } from './helpers';
import { FormCase, PAGES, Seed, WINDOWS, formOf, seedForms } from './form-cases';

// UI-05 (24 Dec 2026): on a phone the first wrong field could be above or below what a window shows, so Save seemed to do nothing.
let at: Seed;
test.beforeAll(async () => { at = await seedForms(); });

async function check(page: Page, form: FormCase, width: number, height: number): Promise<void> {
  await page.setViewportSize({ width, height });
  await signInQuick(page);
  await form.open(page, at);
  await form.spoil(page);
  // as a person reads it: down to the end, then Save
  await formOf(page).locator('input:visible, select:visible, textarea:visible').last().scrollIntoViewIfNeeded();
  await formOf(page).getByRole('button', { name: form.save, exact: true }).last().click();

  const first = form.first(page);
  await expect(first).toBeFocused();
  const box = first.locator('xpath=ancestor-or-self::*[self::td or contains(concat(" ", @class, " "), " ui-field ")][1]');
  await expect(box, 'the whole field, with its label').toBeInViewport({ ratio: 0.98 });   // goToFirstMistake allows 1px at the edge
  await expect(box.locator('.ui-err'), 'and why it is wrong').toBeInViewport({ ratio: 0.99 });
}

for (const form of [...WINDOWS, ...PAGES]) {
  test(`${form.name}: Save goes to the first mistake on a phone held sideways`, ({ page }) => check(page, form, 844, 390));
}
for (const form of WINDOWS.filter(w => /package|user|TDS|instalment|quote/.test(w.name))) {
  test(`${form.name}: Save goes to the first mistake on a phone held upright`, ({ page }) => check(page, form, 390, 844));
}
