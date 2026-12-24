import { test, expect, Locator, Page } from '@playwright/test';
import { PAGES, WINDOWS, formOf, seedForms } from './form-cases';
import { PASSWORD, api, bookFree, iso, signIn, signInQuick } from './helpers';

// UI-28, 29, 34, 36, 39: things that belong together stand level and have room. UI-31, 38: the page says what really happened.

const a = api();
const box = async (item: Locator) => (await item.boundingBox())!;

/** Boxes with a typed text wider than the box. */
const cutTexts = (page: Page, row: string) => page.locator(row).evaluateAll(rows => rows.flatMap(r =>
  Array.from(r.querySelectorAll<HTMLInputElement>('input:not([type=time]):not([type=number])')).filter(i => i.scrollWidth > i.clientWidth + 1).map(i => i.value)));

for (const form of [...WINDOWS, ...PAGES].filter(f => ['a seasonal price', 'a package', 'a payment', 'Accounting and calendar'].includes(f.name))) {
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

test('the texts of the run of show, the roster and the standard checklist fit in their boxes (UI-34)', async ({ page }) => {
  const stamp = Date.now() % 100_000_000;
  const { eventsId, day } = await bookFree(a, {
    eventDate: `${iso(300 + stamp % 90)}T00:00:00`, eventEndDate: `${iso(301 + stamp % 90)}T00:00:00`, personName: 'E2E Exec', guestName: `E2E Lines ${stamp}`,
    phonenumber: `94${String(stamp).padStart(8, '0')}`, venueIds: '4', eventTypeId: 1, eventTimeIds: '2', eventStatusId: 2, eventFoodtypeId: 1, comment: 'e2e', guestCount: 300,
  });
  await a.put(`/Operations/event/${eventsId}/run-of-show`, [{ day, startTime: '09:00', endTime: '10:30', title: 'Hall handover and stage setup', notes: 'Decorator brings the backdrop' }]);
  await a.put(`/Operations/event/${eventsId}/staff`, [{ name: 'Ramesh Kumar Yadav', roleLabel: 'Banquet manager', shiftStart: '08:00', shiftEnd: '18:00', notes: 'From the agency, 12 waiters' }]);
  await signInQuick(page);
  for (const width of [1440, 1366, 1024, 768]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/#/operations/event/${eventsId}`);
    await expect(page.locator('.oe-run')).toBeVisible();
    expect(await cutTexts(page, '.oe-run'), `run of show, ${width} wide`).toEqual([]);
    const who = page.getByLabel('Who looks after line 1');
    const need = await who.evaluate((s: HTMLSelectElement) => { const c = document.createElement('canvas').getContext('2d')!; c.font = getComputedStyle(s).font; return c.measureText('Nobody in particular').width; });
    expect((await box(who)).width - 48, `who, ${width} wide`).toBeGreaterThanOrEqual(need);
    await page.getByRole('tab', { name: /Roster/ }).click();
    await expect(page.locator('.oe-staff')).toBeVisible();
    expect(await cutTexts(page, '.oe-staff'), `roster, ${width} wide`).toEqual([]);
    await page.goto('/#/settings/checklist');
    await expect(page.locator('.cl-row').first()).toBeVisible();
    expect(await cutTexts(page, '.cl-row'), `checklist, ${width} wide`).toEqual([]);
    const [row, act] = [await box(page.locator('.cl-row').first()), await box(page.locator('.cl-row').first().getByRole('button', { name: /Remove/ }))];
    expect(act.x + act.width, `the last button, ${width} wide`).toBeLessThanOrEqual(row.x + row.width + 1);
  }
});

test("the venue's phone number and e-mail stand level on the customer's page (UI-36)", async ({ page }) => {
  const stamp = Date.now() % 100_000_000;
  await a.post('/Settings/portal', { enabled: true, advancePercent: 25 });
  const { eventsId } = await bookFree(a, {
    eventDate: `${iso(320 + stamp % 90)}T00:00:00`, personName: 'E2E Exec', guestName: `E2E Header ${stamp}`, phonenumber: `95${String(stamp).padStart(8, '0')}`,
    venueIds: '4', eventTypeId: 1, eventTimeIds: '2', eventStatusId: 2, eventFoodtypeId: 1, comment: 'e2e', guestCount: 80,
  });
  const link = await a.post('/PortalLinks', { eventsId });
  await page.setViewportSize({ width: 1440, height: 800 });
  // the venue's own details are one setting for all tests, so they are filled in here only for this page
  await page.route(`**/portal/${link.token}`, async route => {
    const answer = await route.fetch();
    await route.fulfill({ response: answer, json: { ...await answer.json(), phone: '9876543210', email: 'bookings@e2e-venue-hyderabad.example' } });
  });
  await page.goto(`/#/portal/${link.token}`);
  await expect(page.locator('.pt-contact a')).toHaveCount(2);
  const text = (nth: number) => page.locator('.pt-contact a').nth(nth).evaluate(el => { const r = document.createRange(); r.selectNodeContents(el); const b = r.getBoundingClientRect(); return b.top + b.height / 2; });
  expect(Math.abs(await text(0) - await text(1))).toBeLessThanOrEqual(1);
});

test('fields under each other in a window have the usual space between them (UI-39)', async ({ page }) => {
  const userName = `e2e_space_${Date.now() % 1e8}`;
  await a.post('/Users', { userName, password: PASSWORD, email: `${userName}@tests.invalid`, roleId: 2 });
  await signInQuick(page);
  await page.goto('/#/settings/users');
  await page.getByLabel('Search users').fill(userName);   // the list has pages
  await page.locator('tr', { hasText: userName }).getByRole('button', { name: /Options/ }).click();
  await page.getByRole('menuitem', { name: /Hand over/ }).click();
  const pane = page.locator('.ui-modal-pane').last();
  const gaps = () => pane.locator('.ui-modal-body').evaluate(body => {
    const parts = Array.from(body.children).map(c => c.getBoundingClientRect()).filter(r => r.height);
    return parts.slice(1).map((r, i) => Math.round(r.top - parts[i].bottom));
  });
  await expect(pane.locator('.ui-field')).toHaveCount(1);
  expect(await gaps()).toEqual([16]);

  // a window that spaces its parts itself (ui-stack) does not get the space twice
  await page.goto('/#/dashboard');
  await page.reload();
  await page.locator('.ui-account').click();
  await page.getByText('My details').click();
  await expect(pane.locator('.ui-field')).toHaveCount(3);
  expect(await gaps()).toEqual([16, 16]);
});

test('a vendor search that finds nothing says so, and can be cleared (UI-31)', async ({ page }) => {
  await a.post('/Vendors', { name: `E2E Search ${Date.now() % 1e8}`, category: 'Decor' });
  await signInQuick(page);
  await page.goto('/#/vendors');
  await expect(page.locator('main tbody tr').first()).toBeVisible();
  await page.getByLabel('Search vendors').fill('zzzz');
  await expect(page.getByText('No vendors match your search')).toBeVisible();
  await expect(page.getByText('No vendors yet')).toHaveCount(0);
  await page.getByRole('button', { name: 'Clear the search' }).click();
  await expect(page.locator('main tbody tr').first()).toBeVisible();
  await expect(page.getByLabel('Search vendors')).toHaveValue('');
});

test('someone who opens a page their role does not allow is told so, and the site address itself says nothing (UI-38)', async ({ page }) => {
  const stamp = Date.now() % 1e8;
  const role = await a.post('/Roles', { roleName: `E2E no dashboard ${stamp}`, permissions: [{ key: 'calendar.view', scope: 'all' }] });
  const userName = `e2e_door_${stamp}`;
  await a.post('/Users', { userName, password: PASSWORD, email: `${userName}@tests.invalid`, roleId: role.rolesId });
  await signIn(page, userName);
  await expect(page).toHaveURL(/#\/calendar/);
  const toast = page.locator('.toast-item');
  await page.goto('/#/no-such-page');   // home for this role is the calendar, not the dashboard
  await expect(page).toHaveURL(/#\/calendar/);
  await expect(toast).toHaveCount(0);
  await page.goto('/#/invoices');
  await expect(toast).toContainText('You do not have access to “Invoices”');
  await expect(page).toHaveURL(/#\/calendar/);
});

test('the details of an event use the whole width of their card', async ({ page }) => {
  const stamp = Date.now() % 100_000_000;
  const { eventsId } = await bookFree(a, {
    eventDate: `${iso(340 + stamp % 90)}T00:00:00`, personName: 'E2E Exec', guestName: `E2E Facts ${stamp}`, phonenumber: `96${String(stamp).padStart(8, '0')}`,
    venueIds: '4', eventTypeId: 1, eventTimeIds: '2', eventStatusId: 2, eventFoodtypeId: 1, comment: 'e2e', guestCount: 200,
  });
  await signInQuick(page);
  for (const width of [1920, 1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/#/operations/event/${eventsId}`);
    const facts = page.locator('.oe-facts > div');
    await expect(facts).toHaveCount(6);
    const [card, last] = [await box(page.locator('.oe-facts')), await box(facts.last())];
    expect(last.x + last.width, `${width} wide`).toBeLessThanOrEqual(card.x + card.width + 1);
    if (width >= 1440) { expect(card.x + card.width - last.x - last.width, `left over at the right, ${width} wide`).toBeLessThanOrEqual(1); }
  }
});
