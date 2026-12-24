import { expect, test } from '@playwright/test';
import { signInQuick } from './helpers';
import { FormCase, PAGES, Seed, WINDOWS, formOf, seedForms } from './form-cases';

// UI-13 (24 Dec 2026): fields in prices, packages, instalments and four settings pages turned red without a word.
let at: Seed;
test.beforeAll(async () => { at = await seedForms(); });

for (const form of [...WINDOWS, ...PAGES] as FormCase[]) {
  test(`${form.name}: every field that is red says why`, async ({ page }) => {
    await signInQuick(page);
    await form.open(page, at);
    await form.spoil(page);
    await formOf(page).getByRole('button', { name: form.save, exact: true }).first().click();

    await expect(formOf(page).locator('.ui-err')).toHaveText(form.says);
    await expect(page.locator('.swal2-popup'), 'said on the form, not in a pop-up').toHaveCount(0);
    // for a screen reader too: each red field points at its own message
    const mute = await formOf(page).locator('[aria-invalid="true"]').evaluateAll(fields => fields
      .filter(f => !(f.getAttribute('aria-describedby') ?? '').split(' ').some(id => document.getElementById(id)?.matches('.ui-err')))
      .map(f => f.id || f.getAttribute('aria-label')));
    expect(mute).toEqual([]);
  });
}
