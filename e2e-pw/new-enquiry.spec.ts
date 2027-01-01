import { Locator, Page, test, expect } from '@playwright/test';
import { api, bookFree, iso, signInQuick, watch } from './helpers';

// The redesigned New Enquiry page: the executive is already filled in, the side panel shows which halls are free on the chosen date
// (a free slot can be clicked to choose it), a live summary says what is still needed, and the optional details are shut until wanted.

const a = api();
let n = Date.now() % 100000;
const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const phone = () => `9777${String(n++ % 1_000_000).padStart(6, '0')}`;
const fieldOf = (box: Locator) => box.locator('xpath=ancestor::*[contains(@class,"ui-field")][1]');

/** The page with a correct enquiry typed in, ready to save, and "More details" open. */
async function fillIn(page: Page, guest: string, number = phone()): Promise<void> {
  await page.goto('/#/daily-query');
  await page.locator('#phonenumber').fill(number);
  await page.locator('#guestName').fill(guest);
  await page.locator('#eventDate').fill(iso(2100 + (Date.now() % 300)));
  await page.locator('#eventDate').dispatchEvent('change');
  await page.locator('.aq-slot:not([disabled])').first().click();
  await page.locator('#aq-more-toggle').click();
  await expect(page.locator('.aq-ready')).toHaveText('Ready to save.');
}

test.describe('new enquiry page', () => {
  test('the executive is already the person signed in, and "More details" is shut until wanted', async ({ page }) => {
    await signInQuick(page);
    await page.goto('/#/daily-query');

    await expect(page.locator('#personName'), 'the signed-in person is the attending executive').toHaveValue('e2e');
    await expect(page.locator('#guestCount'), 'optional details start shut').toHaveCount(0);
    const toggle = page.locator('#aq-more-toggle');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#guestCount')).toBeVisible();
    await expect(page.locator('#budget')).toBeVisible();
    await expect(page.locator('#comment')).toBeVisible();
  });

  test('a wrong optional field opens "More details" on save, with the field to fix on screen', async ({ page }) => {
    await signInQuick(page);
    await page.goto('/#/daily-query');
    await page.locator('#phonenumber').fill(phone());
    await page.locator('#guestName').fill('E2E Shut Details');
    await page.locator('#aq-more-toggle').click();
    await page.locator('#guestCount').fill('0');
    await page.locator('#aq-more-toggle').click();               // shut again with the mistake inside
    await expect(page.locator('#guestCount')).toHaveCount(0);

    await page.getByRole('button', { name: 'Save enquiry' }).click();

    await expect(page.locator('.aq-missing')).toContainText('guest count');
    await expect(page.locator('#guestCount'), 'opened so it can be fixed').toBeVisible();
    await expect(page.locator('#guestCount')).toHaveAttribute('aria-invalid', 'true');
  });

  test('the panel shows a booked slot as taken and a free one as clickable; clicking chooses it and the summary follows', async ({ page }) => {
    const venues: any[] = await a.get('/Venues');
    const slots: any[] = await a.get('/EventTimes');
    const venue = venues.find(v => v.venueId === 1) ?? venues[0];
    const [taken, free] = slots.filter(s => s.isActive !== false);
    // a far day with venue 1 slot (first) held, moved on by bookFree when an earlier run used it
    const held = await bookFree(a, {
      eventDate: `${iso(1300 + (Date.now() % 200))}T00:00:00`, personName: 'E2E Exec', guestName: `E2E Panel Holder ${n}`, phonenumber: phone(),
      venueIds: String(venue.venueId), eventTypeId: 1, eventTimeIds: String(taken.eventTimeId), eventStatusId: 2, eventFoodtypeId: 1, comment: 'e2e', guestCount: 40,
    }, { fixedPlace: true });

    await signInQuick(page);
    const problems = watch(page);
    await page.goto('/#/daily-query');
    await expect(page.getByText('Pick a date to see which halls are free that day.')).toBeVisible();

    await page.locator('#eventDate').fill(held.day);
    await page.locator('#eventDate').dispatchEvent('change');

    const takenChip = page.getByRole('button', { name: `${taken.eventTimeName} at ${venue.venueName}, booked` });
    await expect(takenChip, 'the held slot is shown as booked').toBeVisible({ timeout: 15_000 });
    await expect(takenChip).toBeDisabled();

    const freeChip = page.getByRole('button', { name: `${free.eventTimeName} at ${venue.venueName}, free` });
    await expect(freeChip).toBeEnabled();
    await freeChip.click();
    await expect(freeChip).toHaveAttribute('aria-pressed', 'true');

    // the two lists on the form follow the click, and so does the summary
    await expect(page.locator('#venueIds')).toContainText(venue.venueName);
    await expect(page.locator('#eventTimeIds')).toContainText(free.eventTimeName);
    const summary = page.locator('.aq-sum');
    await expect(summary).toContainText(venue.venueName);
    await expect(summary).toContainText(free.eventTimeName);

    // a second click takes the slot off again
    await freeChip.click();
    await expect(freeChip).toHaveAttribute('aria-pressed', 'false');
    await expect(summary).not.toContainText(free.eventTimeName);
    expect(problems.failed, 'failed API calls').toEqual([]);
  });

  test('the summary says what is still needed, then "Ready to save", and a slot chosen in the panel saves as an enquiry', async ({ page }) => {
    const venues: any[] = await a.get('/Venues');
    const slots: any[] = await a.get('/EventTimes');
    const venue = venues[venues.length - 1];
    const slot = slots.filter(s => s.isActive !== false)[0];
    const day = iso(1600 + (Date.now() % 300));
    const guest = `E2E Panel Guest ${n}`;

    await signInQuick(page);
    await page.goto('/#/daily-query');
    await expect(page.locator('.aq-need')).toContainText('phone number');
    await expect(page.locator('.aq-need')).toContainText('guest name');
    await expect(page.locator('.aq-need')).toContainText('at least one venue');

    await page.locator('#phonenumber').fill(phone());
    await page.locator('#guestName').fill(guest);
    await page.locator('#eventDate').fill(day);
    await page.locator('#eventDate').dispatchEvent('change');
    await expect(page.locator('.aq-need')).toContainText('at least one venue');

    // any free slot at the last hall; when this day is taken at that hall the test would say so below
    const chip = page.getByRole('button', { name: new RegExp(`^${esc(slot.eventTimeName)} at ${esc(venue.venueName)}, free$`) });
    await expect(chip).toBeVisible({ timeout: 15_000 });
    await chip.click();
    await expect(page.locator('.aq-ready')).toHaveText(/Ready to save/);

    await page.getByRole('button', { name: 'Save enquiry' }).click();

    await expect.poll(async () => (await a.get(`/Assist/find?term=${encodeURIComponent(guest)}`)).length, { timeout: 15_000 }).toBeGreaterThan(0);
    const [saved] = await a.get(`/Assist/find?term=${encodeURIComponent(guest)}`);
    const event = await a.get(`/Events/${saved.eventsId}`);
    expect(String(event.venueIds), 'the hall clicked in the panel was saved').toBe(String(venue.venueId));
    expect((event.eventTimeIdslist ?? []).map((t: any) => t.eventTimeId), 'and its slot').toEqual([slot.eventTimeId]);
    expect(event.personName, 'attended by the person signed in').toBe('e2e');
    await expect(page.locator('#guestName'), 'the form is empty again').toHaveValue('');
    await expect(page.locator('#personName'), 'and the executive is filled in again').toHaveValue('e2e');
  });

  // GAP-26: the lists stayed empty without a word once the error box was closed.
  test('lists that cannot be loaded are named, and "Try again" loads them with the typed details kept', async ({ page }) => {
    const lists = /\/api\/(Venues|EventTypes|EventTimes)(\?|$)/;
    await page.route(lists, route => route.abort('connectionrefused'));
    await signInQuick(page);
    await page.goto('/#/daily-query');

    const panel = page.getByRole('alert').filter({ hasText: 'Some lists could not be loaded' });
    await expect(panel).toBeInViewport();
    await expect(panel).toContainText('Missing: venues, times of event and types of event.');
    await expect(panel).toContainText('The server did not respond.');
    await page.waitForTimeout(1000);   // the panel says it: no pop-up over the form as well (UI-18)
    await expect(page.locator('.swal2-container')).toHaveCount(0);
    await page.locator('#phonenumber').fill(phone());
    await page.locator('#guestName').fill('E2E Still Here');

    await page.unroute(lists);
    await panel.getByRole('button', { name: 'Try again' }).click();

    await expect(panel).toHaveCount(0);
    expect(await page.locator('#eventTypeId option').count(), 'the types are there').toBeGreaterThan(1);
    await page.locator('#venueIds input').click();
    await expect(page.locator('.ng-option').first(), 'and the venues').toBeVisible();
    await expect(page.locator('#guestName')).toHaveValue('E2E Still Here');
  });

  // GAP-17: a wrong year was saved without a word, and the enquiry went straight to History.
  test('a date in the past is warned about while it is typed, and can still be saved', async ({ page }) => {
    const past = iso(-400 - (Date.now() % 900));
    const [year, , day] = past.split('-');
    await signInQuick(page);
    await page.goto('/#/daily-query');
    await page.locator('#phonenumber').fill(phone());
    await page.locator('#guestName').fill(`E2E Old Booking ${n}`);
    const warning = page.locator('.aq-past');
    await expect(warning).toHaveCount(0);

    await page.locator('#eventDate').fill(past);
    await page.locator('#eventDate').dispatchEvent('change');
    await expect(warning).toContainText('has already passed');
    await expect(warning).toContainText(year);
    await expect(warning).toContainText(day);

    await page.locator('.aq-slot:not([disabled])').first().click();
    await page.getByRole('button', { name: 'Save enquiry' }).click();
    await expect(page.locator('.aq-saved')).toContainText('Daily report › History');
    await expect(warning, 'gone with the cleared form').toHaveCount(0);
  });

  // ENQ-03: the enquiry was saved first, and only then the follow-up was refused and lost.
  test('a follow-up date in the past is refused beside the field, and nothing is saved', async ({ page }) => {
    await signInQuick(page);
    await fillIn(page, `E2E Late Follow-up ${n}`);
    const posts: string[] = [];
    page.on('request', r => { if (r.method() === 'POST' && /\/Events$/.test(r.url())) posts.push(r.url()); });
    const date = page.locator('#followUpDate');
    await date.fill(iso(-1));
    await expect(fieldOf(date)).toContainText('Choose today or a later day.');
    await page.locator('#aq-more-toggle').click();               // shut with the mistake inside
    await page.getByRole('button', { name: 'Save enquiry' }).click();

    await expect(page.locator('.aq-missing')).toHaveText('Please add a follow-up date of today or later.');
    await expect(date, 'opened, with the cursor in it').toBeFocused();
    expect(posts).toEqual([]);

    await date.fill(iso(0));
    await expect(fieldOf(date)).not.toContainText('Choose today');
    await page.getByRole('button', { name: 'Save enquiry' }).click();
    await expect(page.locator('.aq-saved')).toBeVisible();
    await expect(page.locator('.swal2-container'), 'no follow-up was refused').toHaveCount(0);
  });

  // ENQ-04: the red line stayed beside "Ready to save.", and even on the emptied form after Cancel.
  test('the red line beside Save goes as the fields are filled in, and with Cancel', async ({ page }) => {
    await signInQuick(page);
    await page.goto('/#/daily-query');
    const note = page.locator('.aq-missing');
    await page.getByRole('button', { name: 'Save enquiry' }).click();
    await expect(note).toHaveText('Please add phone number, guest name, at least one venue.');
    await page.locator('#phonenumber').fill(phone());
    await expect(note).toHaveText('Please add guest name, at least one venue.');
    await page.locator('#guestName').fill('E2E Note');
    await page.locator('#eventDate').fill(iso(2000));
    await page.locator('#eventDate').dispatchEvent('change');
    await page.locator('.aq-slot:not([disabled])').first().click();
    await expect(page.locator('.aq-ready')).toBeVisible();
    await expect(note).toHaveCount(0);

    await page.locator('#guestName').fill('');
    await page.getByRole('button', { name: 'Save enquiry' }).click();
    await expect(note).toHaveText('Please add guest name.');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.getByRole('button', { name: 'Leave without saving' }).click();
    await expect(page.locator('#phonenumber')).toHaveValue('');
    await expect(note).toHaveCount(0);
  });

  // ENQ-05: a guest asking for two dates was recognised only the first time.
  test('a returning customer is recognised again on the next enquiry', async ({ page }) => {
    const number = phone();
    const known = page.locator('.aq-known');
    await signInQuick(page);
    await fillIn(page, `E2E Twice ${n}`, number);
    await page.getByRole('button', { name: 'Save enquiry' }).click();
    await expect(page.locator('.aq-saved')).toBeVisible();
    await expect(known, 'the form is empty').toHaveCount(0);

    for (const events of ['1 earlier event', '2 earlier events']) {
      await fillIn(page, `E2E Twice ${n}`, number);
      await expect(known).toContainText(events);
      await page.getByRole('button', { name: 'Save enquiry' }).click();
      await expect(page.locator('#phonenumber')).toHaveValue('');
      await expect(known).toHaveCount(0);
      if (events.startsWith('1')) continue;
      await page.locator('#phonenumber').fill(number);          // the same number, with nothing typed in between
      await expect(known).toContainText('3 earlier events');
    }
  });

  // ENQ-06: 150.7 was saved as 150 without a word, here and in the Edit booking window.
  test('a guest count with decimals is refused, also when the booking is edited', async ({ page }) => {
    await signInQuick(page);
    await fillIn(page, `E2E Decimals ${n}`);
    await page.locator('#eventTypeId').selectOption({ index: 1 });   // the window asks for one before anything else
    const guests = page.locator('#guestCount');
    await guests.fill('150.7');
    await expect(fieldOf(guests)).toContainText('Enter a whole number of guests, 1 or more.');
    await page.getByRole('button', { name: 'Save enquiry' }).click();
    await expect(page.locator('.aq-missing')).toHaveText('Please add a whole guest count of at least 1.');
    await expect(guests).toBeFocused();
    await guests.fill('150');
    await page.getByRole('button', { name: 'Save enquiry' }).click();

    await page.locator('.aq-saved').getByRole('link', { name: 'Open booking' }).click();
    await expect(page.locator('[aria-label="Booking details"]')).toContainText('150');
    await page.getByRole('button', { name: 'Edit booking', exact: true }).click();
    const edited = page.locator('#ee-guestCount');
    await expect(edited).toHaveValue('150');
    await edited.fill('99.9');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(fieldOf(edited)).toContainText('Enter a whole number of guests, 1 or more, or leave it blank.');
    await expect(edited).toBeFocused();
  });

  // ENQ-07: the switch said "All venues" with only two of them left.
  test('"All venues" goes off as soon as a hall is taken off', async ({ page }) => {
    await signInQuick(page);
    await page.goto('/#/daily-query');
    await page.locator('#eventDate').fill(iso(2000));
    await page.locator('#eventDate').dispatchEvent('change');
    const all = page.getByRole('switch', { name: 'All venues' });
    const chosen = page.locator('#venueIds .ng-value');
    await expect(page.locator('.aq-avail-row').first()).toBeVisible();
    await all.click();
    await expect(all).toBeChecked();
    const halls = await chosen.count();
    expect(halls).toBeGreaterThan(1);

    await chosen.first().locator('.ng-value-icon').click();
    await expect(chosen).toHaveCount(halls - 1);
    await expect(all).not.toBeChecked();
    await all.click();
    await expect(chosen).toHaveCount(halls);
    await expect(all).toBeChecked();
  });

  // ENQ-08: "Ready to save." for a name of only spaces, which the server then refused in a pop-up.
  test('a guest name of only spaces counts as empty', async ({ page }) => {
    await signInQuick(page);
    await fillIn(page, 'E2E Spaces');
    const name = page.locator('#guestName');
    await name.fill('   ');
    await expect(fieldOf(name)).toContainText('Guest name is required.');
    await expect(page.locator('.aq-need')).toHaveText('Still needed: guest name.');
    await page.getByRole('button', { name: 'Save enquiry' }).click();
    await expect(name).toBeFocused();
    await expect(page.locator('.swal2-container')).toHaveCount(0);
  });

  // ENQ-09: the box took any length, and the server then answered in programmers' words.
  test('a comment stops at 4,000 characters and says so, also when the booking is edited', async ({ page }) => {
    // pasted, as a person does: setting the value from a script goes past the box's own limit
    const paste = async (box: Locator, text: string) => { await box.focus(); await page.evaluate(t => document.execCommand('insertText', false, t), text); };
    await signInQuick(page);
    await fillIn(page, `E2E Long Comment ${n}`);
    const comment = page.locator('#comment');
    await paste(comment, 'c'.repeat(4500));
    expect((await comment.inputValue()).length).toBe(4000);
    await expect(fieldOf(comment)).toContainText('4,000 / 4,000 characters. The comment is full');
    await page.getByRole('button', { name: 'Save enquiry' }).click();

    await page.locator('.aq-saved').getByRole('link', { name: 'Open booking' }).click();
    await page.getByRole('button', { name: 'Edit booking', exact: true }).click();
    const edited = page.locator('#ee-comment');
    await expect(edited).toHaveValue('c'.repeat(4000));
    await edited.fill('');
    await paste(edited, 'd'.repeat(4100));
    expect((await edited.inputValue()).length).toBe(4000);
    await expect(fieldOf(edited)).toContainText('The comment is full');
  });

  test('a customer is recognised when the form is opened from their record', async ({ page }) => {
    const number = phone();
    const guest = `E2E From Record ${n}`;
    await a.post('/Events', { eventDate: `${iso(2050)}T00:00:00`, personName: 'E2E Exec', guestName: guest, phonenumber: number, venueIds: '1', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 0, comment: 'e2e' });
    await signInQuick(page);
    await page.goto(`/#/customers?q=${number}`);
    await page.locator('tr', { hasText: guest }).first().click();
    await page.getByRole('button', { name: 'New enquiry for this customer' }).click();
    await expect(page.locator('#phonenumber')).toHaveValue(number);
    await expect(page.locator('.aq-known')).toContainText(`Returning customer: ${guest} · 1 earlier event`);
  });

  // ENQ-02: "Ready to save" for a hall that was already booked on the second day of the event.
  test('every day of a longer event is checked, and the booked day is named', async ({ page }) => {
    const venues: any[] = await a.get('/Venues');
    const slots: any[] = await a.get('/EventTimes');
    const [hall, slot] = [venues[1], slots[1]];
    const held = await bookFree(a, {
      eventDate: `${iso(2500 + (Date.now() % 200))}T00:00:00`, personName: 'E2E Exec', guestName: `E2E Second Day ${n}`, phonenumber: phone(),
      venueIds: String(hall.venueId), eventTypeId: 1, eventTimeIds: String(slot.eventTimeId), eventStatusId: 2, eventFoodtypeId: 1, comment: 'e2e', guestCount: 40,
    }, { fixedPlace: true });
    const first = new Date(`${held.day}T12:00:00`);
    first.setDate(first.getDate() - 1);
    const firstDay = `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, '0')}-${String(first.getDate()).padStart(2, '0')}`;
    const short = new Date(`${held.day}T12:00:00`).toLocaleDateString('en-US', { day: '2-digit' }) + ' ' + new Date(`${held.day}T12:00:00`).toLocaleDateString('en-US', { month: 'short' });

    await signInQuick(page);
    const problems = watch(page);
    await page.goto('/#/daily-query');
    const set = async (box: string, day: string) => { await page.locator(box).fill(day); await page.locator(box).dispatchEvent('change'); };
    const chip = (rest: string) => page.getByRole('button', { name: `${slot.eventTimeName} at ${hall.venueName}, ${rest}`, exact: true });
    await set('#eventDate', firstDay);
    await expect(chip('free'), 'the first day alone is free').toBeEnabled();
    await set('#eventEndDate', held.day);
    await expect(chip(`booked on ${short}`)).toBeDisabled();
    await expect(page.locator('.aq-avail-row', { hasText: hall.venueName }).first()).toContainText(`${slot.eventTimeName} is booked on ${short}.`);
    await set('#eventEndDate', '');
    await expect(chip('free')).toBeEnabled();
    expect(problems.failed, 'failed API calls').toEqual([]);
  });


  // ENQ-01: Dinner at the first hall vanished without a word when a slot at a second hall was clicked, and the enquiry was saved like that.
  test('a time booked at a second hall is removed with a message, before the enquiry is saved', async ({ page }) => {
    const venues: any[] = await a.get('/Venues');
    const slots: any[] = await a.get('/EventTimes');
    const [first, second, taken, other] = [venues[1], venues[2], slots[1], slots[2]];
    const held = await bookFree(a, {
      eventDate: `${iso(2800 + (Date.now() % 200))}T00:00:00`, personName: 'E2E Exec', guestName: `E2E Second Hall ${n}`, phonenumber: phone(),
      venueIds: String(second.venueId), eventTypeId: 1, eventTimeIds: String(taken.eventTimeId), eventStatusId: 2, eventFoodtypeId: 1, comment: 'e2e', guestCount: 40,
    }, { fixedPlace: true });

    await signInQuick(page);
    await page.goto('/#/daily-query');
    const day = async (d: string) => { await page.locator('#eventDate').fill(d); await page.locator('#eventDate').dispatchEvent('change'); };
    const chip = (slot: any, venue: any) => page.getByRole('button', { name: `${slot.eventTimeName} at ${venue.venueName}, free`, exact: true });
    const chosen = page.locator('#eventTimeIds .ng-value');
    const alert = page.locator('.aq-tell[role="alert"]');
    const words = `${taken.eventTimeName} removed: ${second.venueName} is already booked on this date.`;
    await page.locator('#phonenumber').fill(phone());
    const guest = `E2E Two Halls ${n}`;
    await page.locator('#guestName').fill(guest);
    await expect(page.locator('#aq-same-times')).toContainText('The chosen times apply to every selected hall.');

    await day(held.day);
    await chip(taken, first).click();
    await expect(chosen).toHaveCount(1);
    await chip(other, second).click();
    await expect(alert).toContainText(words);
    await expect(page.locator('.aq-removed')).toContainText(words);
    await expect(chosen).toHaveCount(1);
    await expect(chosen).toContainText(other.eventTimeName);

    // the second hall taken off again: the first choice is back, and the message is gone
    await page.locator('#venueIds .ng-value', { hasText: second.venueName }).locator('.ng-value-icon').click();
    await expect(alert).toHaveCount(0);
    await expect(chosen).toHaveCount(2);
    await expect(chosen.filter({ hasText: '(booked)' })).toHaveCount(0);

    // Save pressed while the check for a new day is still on its way: it waits, and stops at the message
    await chip(other, first).count();
    await day('2031-01-01');
    await expect(page.locator('.aq-avail-rows:not([aria-busy])')).toBeVisible();
    await page.locator('#venueIds').click();
    await page.locator('.ng-option', { hasText: second.venueName }).first().click();
    await page.keyboard.press('Escape');
    await expect(alert).toHaveCount(0);
    const posts: string[] = [];
    page.on('request', r => { if (r.method() === 'POST' && /\/Events$/.test(r.url())) { posts.push(r.postData() ?? ''); } });
    await page.route('**/EventTimes/booked**', async route => { await new Promise(done => setTimeout(done, 1200)); await route.continue(); });
    await day(held.day);
    await page.getByRole('button', { name: 'Save enquiry' }).click();
    await expect(page.getByRole('button', { name: 'Saving…' })).toBeDisabled();
    await expect(alert).toContainText(words);
    await expect(page.getByRole('button', { name: 'Save enquiry' })).toBeEnabled();
    expect(posts, 'nothing is saved before the message is read').toEqual([]);

    await page.getByRole('button', { name: 'Save enquiry' }).click();
    await expect(page.locator('.aq-saved')).toContainText(guest);
    expect(posts.length).toBe(1);
    expect(JSON.parse(posts[0]).eventTimeIds).toBe(String(other.eventTimeId));
  });
});
