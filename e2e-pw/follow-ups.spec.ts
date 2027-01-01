import { Locator, Page, test, expect } from '@playwright/test';
import { api, iso, signInQuick, watch } from './helpers';

// FU-01: a follow-up could be planned for a wrong year (2207, 2062) in every place where one is planned, and nobody was reminded. A day more
// than two years ahead is refused beside the box, and a day after the event is pointed out but can be saved.

const a = api();
let n = Date.now() % 100000;
const YEAR = 'Choose a day within the next 2 years. Please check the year.';
const AFTER = /^This is after the event date \(\d{2} \w{3} \d{4}\)\. Please check the date\.$/;
const EVENT_IN = 60;

/** An enquiry 60 days from now with a follow-up due today. */
async function enquiry(guest: string): Promise<number> {
  const e = await a.post('/Events', { eventDate: `${iso(EVENT_IN)}T00:00:00`, eventEndDate: `${iso(EVENT_IN)}T00:00:00`, personName: 'E2E Exec', guestName: guest,
    phonenumber: `9766${String(n++ % 1_000_000).padStart(6, '0')}`, venueIds: '1', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 0, guestCount: 40, comment: 'e2e' });
  const first: any[] = await a.get(`/FollowUps/event/${e.eventsId}`);
  if (!first.length) { await a.post('/FollowUps', { eventsId: e.eventsId, dueDate: iso(0), type: 'call' }); }
  return e.eventsId;
}
const days = async (id: number): Promise<string[]> => (await a.get(`/FollowUps/event/${id}`)).filter((f: any) => !f.doneAt).map((f: any) => f.dueDate.slice(0, 10)).sort();
async function row(page: Page, guest: string): Promise<Locator> {
  await signInQuick(page);
  await page.addInitScript(() => localStorage.setItem('vx.pageSize', '100'));
  await page.goto('/#/follow-ups');
  return page.locator('tr', { hasText: guest }).first();
}
/** Wrong year: refused beside the box. After the event: a note, and it can be saved. */
async function check(page: Page, box: Locator, save: () => Promise<void>): Promise<void> {
  const field = box.locator('xpath=ancestor::*[contains(@class,"ui-field")][1]');
  await box.fill('2207-01-05');
  await expect(field.locator('.ui-err')).toHaveText(YEAR);
  await expect(box).toHaveAttribute('aria-invalid', 'true');
  await box.fill(iso(EVENT_IN + 1));
  await expect(field.locator('.ui-err')).toHaveCount(0);
  await expect(page.locator('.ui-note.ui-warn').filter({ hasText: AFTER })).toBeVisible();
  await box.fill(iso(EVENT_IN));
  await expect(page.locator('.ui-note.ui-warn').filter({ hasText: AFTER })).toHaveCount(0);
  await box.fill(iso(EVENT_IN + 1));
  await save();
}

test.describe('the day of a follow-up', () => {
  test('Reschedule refuses a wrong year, and warns about a day after the event', async ({ page }) => {
    const guest = `E2E Far Move ${n}`, id = await enquiry(guest);
    const line = await row(page, guest);
    const problems = watch(page);
    await line.getByRole('button', { name: /Reschedule/ }).click();
    const dialog = page.getByRole('dialog');
    await page.locator('#fuDueDate').fill('2207-01-05');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog, 'nothing is saved').toBeVisible();
    await check(page, page.locator('#fuDueDate'), () => dialog.getByRole('button', { name: 'Save' }).click());
    await expect(dialog).toHaveCount(0);
    expect(await days(id)).toEqual([iso(EVENT_IN + 1)]);
    expect(problems.failed, 'the server was not asked for a wrong day').toEqual([]);
  });

  test('"Plan the next follow-up" does the same', async ({ page }) => {
    const guest = `E2E Far Next ${n}`, id = await enquiry(guest);
    await (await row(page, guest)).getByRole('button', { name: /^Done/ }).click();
    const dialog = page.getByRole('dialog');
    await page.locator('#fuPlanNext').check();
    await check(page, page.locator('#fuNextDate'), () => dialog.getByRole('button', { name: 'Save' }).click());
    await expect(dialog).toHaveCount(0);
    expect(await days(id)).toEqual([iso(EVENT_IN + 1)]);
  });

  test('so do both boxes on the booking page', async ({ page }) => {
    const id = await enquiry(`E2E Far Booking ${n}`);
    await signInQuick(page);
    await page.goto(`/#/bookings/${id}`);
    const panel = page.locator('app-event-followups');
    await check(page, page.getByLabel('Follow-up day', { exact: true }), () => panel.getByRole('button', { name: 'Add', exact: true }).click());
    await expect.poll(() => days(id)).toEqual([iso(0), iso(EVENT_IN + 1)]);
    await panel.getByRole('button', { name: 'Done, plan next' }).first().click();
    await check(page, page.getByLabel('Next follow-up day'), () => panel.getByRole('button', { name: 'Save', exact: true }).click());
    await expect.poll(() => days(id)).toEqual([iso(EVENT_IN + 1), iso(EVENT_IN + 1)]);
  });

  test('and the day of a next step in the assistant', async ({ page }) => {
    await a.post('/Settings/assist', { enabled: true });
    const guest = `E2E Far Step ${n}`, id = await enquiry(guest);
    await signInQuick(page);
    await page.goto('/#/assistant');
    await page.locator('#asFind').fill(guest);
    await page.locator('.as-choice', { hasText: guest }).click();
    await page.getByRole('button', { name: 'Summarise and suggest' }).click();
    const step = page.locator('.as-step').first(), box = step.locator('.as-date'), add = step.getByRole('button', { name: 'Add as follow-up' });
    await box.fill('2207-01-05');
    await expect(step.locator('.ui-err')).toHaveText(YEAR);
    await expect(add).toBeDisabled();
    await box.fill(iso(EVENT_IN + 1));
    await expect(step.locator('.ui-note')).toHaveText(AFTER);
    await add.click();
    await expect(step.getByRole('button', { name: 'Added' })).toBeVisible();
    expect(await days(id)).toEqual([iso(0), iso(EVENT_IN + 1)]);
  });
});
