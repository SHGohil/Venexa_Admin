import { test, expect } from '@playwright/test';
import { api, bookFree, iso, signInQuick, watch } from './helpers';

// UI-08: Quotes forgot its tab and search after Back or a reload. And on a phone the editor's Description box had no width left.

const a = api();

/** Two quotes for one name, one of them sent. */
async function twoQuotes(): Promise<{ name: string; draftId: number }> {
  await a.post('/Settings/business', { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });
  const name = `E2E List ${Date.now()}`;
  const ids: number[] = [];
  for (const n of [1, 2]) {
    const e = await bookFree(a, {
      eventDate: `${iso(540 + n)}T00:00:00`, personName: 'E2E Exec', guestName: `${name} ${n}`, phonenumber: `95${String((Date.now() + n) % 1e8).padStart(8, '0')}`,
      venueIds: '4', eventTypeId: 1, eventTimeIds: '3', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 80,
    });
    const line = { description: 'Hall rent for the Grand Ballroom', quantity: 1, unitPrice: 100000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' };
    ids.push((await a.post('/Quotes', { eventsId: e.eventsId, lines: [line] })).quoteId);
  }
  await a.post(`/Quotes/${ids[1]}/send`);
  return { name, draftId: ids[0] };
}

test('Quotes keeps its tab and search after Back and after a reload, and does not move while someone types', async ({ page }) => {
  const { name } = await twoQuotes();
  await page.setViewportSize({ width: 844, height: 390 });
  await signInQuick(page);
  const problems = watch(page);
  await page.goto('/#/quotes');
  const search = page.getByLabel('Search quotes');
  const rows = page.locator('tr.qt-row');
  const same = async () => {
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText(`${name} 2`);
    await expect(search).toHaveValue(name);
    await expect(page.getByRole('tab', { name: 'Sent' })).toHaveAttribute('aria-selected', 'true');
  };

  await page.getByRole('tab', { name: 'Sent' }).click();
  await search.evaluate(box => scrollTo(0, box.getBoundingClientRect().top + scrollY - 60));
  await search.fill(name);
  await same();
  await expect(page).toHaveURL(/tab=Sent&q=E2E/);
  await expect(search, 'the search box stays on the screen').toBeInViewport();

  await page.goto('/#/dashboard');
  await expect(page.locator('app-dashboard')).toBeVisible();
  await page.goBack();
  await same();
  await page.reload();
  await same();
  expect(problems.failed, 'failed API calls').toEqual([]);
});

test('a link to a quote opens it once, and its lines can be read on a phone', async ({ page }) => {
  const { draftId } = await twoQuotes();
  await page.setViewportSize({ width: 390, height: 844 });
  await signInQuick(page);
  await page.goto(`/#/quotes?open=${draftId}`);
  const description = page.locator('.qt-lines').getByLabel('Description');
  await expect(description).toHaveValue('Hall rent for the Grand Ballroom');
  await expect(page).toHaveURL(/#\/quotes$/);
  expect(await description.evaluate(box => box.scrollWidth <= box.clientWidth), 'the whole description shows').toBe(true);
  expect(await page.locator('.qt-lines').evaluate(t => t.closest('.ui-table-wrap')!.scrollWidth - t.closest('.ui-table-wrap')!.clientWidth)).toBe(0);
});
