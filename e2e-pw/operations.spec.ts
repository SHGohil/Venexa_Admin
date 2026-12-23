import { test, expect } from '@playwright/test';
import { PASSWORD, api, iso, signIn, signInQuick, watch, bookFree } from './helpers';

// Phase 09: event operations. The screens only arrange what the Operations and FunctionSheets endpoints send; these tests read
// that the arrangement says the right thing (the clock's Now mark, unsaved changes, seats against guests, sheet groups).

const a = api();
let counter = 0;
const unique = (): number => (Date.now() % 100000) * 10 + (counter++ % 10);

/** A confirmed booking on the day; tries other halls and slots when one is already taken (other specs book the same days). */
async function confirmedEvent(guest: string, day: number, guestCount = 120): Promise<number> {
  let last: unknown;
  for (const venue of ['6', '5', '4', '3', '2']) {
    for (const slot of ['3', '1', '2', '4']) {
      try {
        const e = await bookFree(a, {
          eventDate: `${iso(day)}T00:00:00`, eventEndDate: `${iso(day)}T00:00:00`, personName: 'E2E Exec', guestName: guest,
          phonenumber: `93${String(unique()).padStart(8, '0')}`, venueIds: venue, eventTypeId: 1, eventTimeIds: slot, eventStatusId: 2, eventFoodtypeId: 1, comment: 'e2e', guestCount,
        }, { keepDay: true });
        return e.eventsId;
      } catch (e) { last = e; if (!/already booked/i.test(String(e))) { throw e; } }
    }
  }
  throw last;
}

test.describe('the day view', () => {
  test('marks the run of show line that is on now, by the clock, and counts the day', async ({ page }) => {
    const guest = `E2E Ops Day ${unique()}`;
    const id = await confirmedEvent(guest, 0);
    await a.put(`/Operations/event/${id}/run-of-show`, [{ day: iso(0), startTime: '00:00', endTime: '23:59', title: 'All-day line' }]);

    await signInQuick(page);
    const problems = watch(page);
    await page.goto('/#/operations');
    const card = page.locator('.od-event', { hasText: guest });
    await expect(card).toBeVisible({ timeout: 15_000 });
    await expect(card.locator('.od-now')).toContainText('All-day line');
    await expect(card.locator('.od-now .od-mark')).toHaveText('Now');
    await expect(card.locator('.od-clock')).toContainText('follow the clock');
    await expect(page.locator('.od-stats')).toContainText('Events');
    expect(problems.failed).toEqual([]);
  });
});

test.describe('progress and priority (G-20)', () => {
  test('the floor ticks run of show lines off on the day view, and high-priority tasks are marked and come first', async ({ page }) => {
    const guest = `E2E Ops Progress ${unique()}`;
    const id = await confirmedEvent(guest, 0);
    await a.put(`/Operations/event/${id}/run-of-show`, [
      { day: iso(0), startTime: '00:01', endTime: '00:02', title: 'Hall opens' },
      { day: iso(0), startTime: '23:58', title: 'Lights out' },
    ]);
    await a.post(`/Operations/event/${id}/tasks`, { title: 'E2E ordinary task', dueDate: iso(0) });
    await a.post(`/Operations/event/${id}/tasks`, { title: 'E2E urgent task', dueDate: iso(0), priority: 'High' });

    await signInQuick(page);
    const problems = watch(page);
    await page.goto('/#/operations');
    const card = page.locator('.od-event', { hasText: guest });
    await expect(card).toBeVisible({ timeout: 15_000 });
    await expect(card.locator('.od-progress')).toHaveText('0 of 2 done');
    await card.getByRole('button', { name: 'Mark done: Hall opens' }).click();
    await expect(card.locator('.od-progress')).toHaveText('1 of 2 done');
    await expect(card.locator('.od-step-done')).toContainText('Done by');
    expect((await a.get(`/Operations/event/${id}`)).runOfShow[0].done).toBe(true);

    // a high-priority task is marked and listed before an ordinary one due the same day
    const urgent = page.locator('.od-tasks li', { hasText: 'E2E urgent task' }).first();
    await expect(urgent.locator('.od-prio')).toHaveText('High priority');
    const titles = await page.locator('.od-tasks li b').allInnerTexts();
    expect(titles.indexOf('E2E urgent task')).toBeLessThan(titles.indexOf('E2E ordinary task'));

    // the event page lists the same task with its priority
    await page.goto(`/#/operations/event/${id}`);
    await page.getByRole('tab', { name: /Tasks/ }).click();
    await expect(page.locator('.oe-tasks li', { hasText: 'E2E urgent task' }).locator('.oe-prio')).toHaveText('High priority');
    expect(problems.failed).toEqual([]);
  });
});

test.describe('the event page', () => {
  test('says when a list has unsaved changes, warns of too few seats and asks before deleting a task', async ({ page }) => {
    const id = await confirmedEvent(`E2E Ops Event ${unique()}`, 5, 120);
    await a.post(`/Operations/event/${id}/tasks`, { title: 'E2E task to keep', dueDate: iso(4) });

    await signInQuick(page);
    const problems = watch(page);
    await page.goto(`/#/operations/event/${id}`);

    // run of show: a new line is unsaved until saved
    await page.getByRole('button', { name: '+ Add a line' }).click();
    await expect(page.locator('.oe-unsaved')).toBeVisible();
    await page.getByLabel('Start time for line 1').fill('18:00');
    await page.getByLabel('What happens in line 1').fill('Guests arrive');
    await page.getByRole('button', { name: 'Save run of show' }).click();
    await expect(page.locator('.oe-unsaved')).toHaveCount(0, { timeout: 10_000 });
    const pack = await a.get(`/Operations/event/${id}`);
    expect(pack.runOfShow.map((r: any) => r.title)).toEqual(['Guests arrive']);

    // layout: 5 tables of 10 for 120 guests
    await page.getByRole('tab', { name: /Layout/ }).click();
    await page.locator('#lyTables').fill('5');
    await page.locator('#lySeats').fill('10');
    await expect(page.locator('.oe-gap')).toContainText('70 seats fewer than the guests booked');
    await expect(page.locator('.oe-unsaved')).toBeVisible();

    // tasks: delete asks with a danger button, and Keep it keeps the task
    await page.getByRole('tab', { name: /Tasks/ }).click();
    await page.getByRole('button', { name: 'Delete E2E task to keep' }).click();
    await expect(page.locator('.swal2-confirm.ui-swal-danger')).toBeVisible();
    await page.getByRole('button', { name: 'Keep it' }).click();
    await expect(page.locator('.oe-tasks li', { hasText: 'E2E task to keep' })).toBeVisible();
    expect(problems.failed).toEqual([]);
  });
});

test.describe('function sheets', () => {
  test('the list groups sheets by state and the editor shows the state as a badge', async ({ page }) => {
    const guest = `E2E Sheet ${unique()}`;
    const id = await confirmedEvent(guest, 6);

    await signInQuick(page);
    await page.addInitScript(() => localStorage.setItem('vx.pageSize', '100'));   // earlier runs leave sheets behind: more than a 25-row page
    await page.goto('/#/function-sheets');
    const row = page.locator('.fs-row', { hasText: guest });
    await expect(row).toBeVisible({ timeout: 15_000 });
    await expect(row.locator('.ui-badge')).toHaveText('Not started');

    await page.getByRole('button', { name: /^Issued/ }).click();
    await expect(row).toHaveCount(0);
    await page.getByRole('button', { name: /^Needs attention/ }).click();
    await expect(row).toBeVisible();

    await row.click();
    await expect(page).toHaveURL(new RegExp(`function-sheets/event/${id}`));
    await expect(page.locator('.fe-state .ui-badge')).toHaveText('Not started', { timeout: 15_000 });
  });

  // GAP-20: the sheet gave floor staff the guest's number. They now get the on-the-day contact, and whoever issues a sheet without one is reminded.
  test('issuing without an on-the-day contact reminds, and floor staff see that contact but not the guest\'s number', async ({ page, browser }) => {
    const guest = `E2E Number ${unique()}`;
    const id = await confirmedEvent(guest, 7);
    const number = (await a.get(`/Events/${id}`)).phonenumber;
    await a.put(`/FunctionSheets/event/${id}`, { setupStyle: 'Theatre' });

    await signInQuick(page);
    await page.goto(`/#/function-sheets/event/${id}`);
    await page.getByRole('button', { name: /^Issue/ }).first().click();
    await expect(page.locator('.swal2-popup .ui-note')).toContainText('No on-the-day contact is filled in. Floor staff will have no number to call.');
    await page.locator('.swal2-cancel').click();

    await page.locator('#feContact').fill('E2E Hall Manager');
    await page.locator('#fePhone').fill('9811100000');
    await page.getByRole('button', { name: /^Issue/ }).first().click();
    await expect(page.locator('.swal2-popup')).toContainText('The team is told');
    await expect(page.locator('.swal2-popup .ui-note')).toHaveCount(0);
    await page.locator('.swal2-confirm').click();
    await expect(page.locator('.fe-state .ui-badge')).toHaveText('Issued');
    await page.goto(`/#/function-sheets/event/${id}/print`);
    await expect(page.locator('.fs-sheet'), 'someone who may open the booking still has the number').toContainText(number);

    const floor = (await a.get('/Roles/templates')).find((t: any) => t.key === 'floor-staff');
    const userName = `e2e_floor_number_${unique()}`;
    const role = await a.post('/Roles', { roleName: userName, permissions: floor.permissions });
    await a.post('/Users', { userName, password: PASSWORD, email: `${userName}@tests.invalid`, roleId: role.rolesId });
    const theirs = await (await browser.newContext()).newPage();
    await signIn(theirs, userName);
    await theirs.goto(`/#/function-sheets/event/${id}/print`);
    await expect(theirs.locator('.fs-sheet')).toContainText(guest);
    await expect(theirs.locator('.fs-sheet')).toContainText('9811100000');
    await expect(theirs.locator('.fs-sheet')).not.toContainText(number);
    await expect(theirs.locator('.ui-nav a', { hasText: 'Notifications' })).toHaveCount(0);
    await theirs.context().close();
  });

  test('the standard checklist says when it has unsaved changes', async ({ page }) => {
    await signInQuick(page);
    await page.goto('/#/settings/checklist');
    await expect(page.getByRole('button', { name: 'Save checklist' })).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('.cl-unsaved')).toHaveCount(0);
    await page.getByRole('button', { name: '+ Add a line' }).click();
    await expect(page.locator('.cl-unsaved')).toBeVisible();
    await page.locator('.cl-row').last().getByRole('button', { name: /^Remove task/ }).click();
    await expect(page.locator('.cl-unsaved')).toHaveCount(0);
  });
});
