import { Locator, Page, expect } from '@playwright/test';
import { api, bookFree, iso } from './helpers';

/** One form left wrong and saved. Shared by field-messages.spec.ts (UI-13) and first-mistake.spec.ts (UI-05). */
export interface FormCase {
  name: string;
  open(page: Page, at: Seed): Promise<void>;
  /** Leaves the form wrong. */
  spoil(page: Page): Promise<void>;
  save: string;
  /** The first field that is wrong: where the cursor has to be after Save. */
  first(page: Page): Locator;
  /** Every message the form then shows, in order. */
  says: string[];
}

export interface Seed { eventsId: number; guest: string; quote: string; /** A confirmed booking: only one of those is cancelled. */ confirmedId: number; }

/** The open window, or the page when the form is on one. */
export const formOf = (page: Page): Locator => page.locator('.ui-modal-pane, main').last();

const press = (page: Page, name: string | RegExp) => page.getByRole('button', { name }).first().click();
const row = (page: Page, text: string) => page.locator('tr', { hasText: text }).first();

/** A held booking with a follow-up due today and a draft quote, and a confirmed one. */
export async function seedForms(): Promise<Seed> {
  const a = api();
  const stamp = Date.now() % 100_000_000;
  const guest = `E2E Forms ${stamp}`;
  await a.post('/Settings/business', { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });
  const booking = {
    eventDate: `${iso(410 + stamp % 200)}T00:00:00`, personName: 'E2E Exec', guestName: guest, phonenumber: `92${String(stamp).padStart(8, '0')}`,
    venueIds: '4', eventTypeId: 1, eventTimeIds: '2', eventStatusId: 1, eventFoodtypeId: 1, comment: 'e2e', guestCount: 80,
  };
  const e = await bookFree(a, booking);
  const confirmed = await bookFree(a, { ...booking, guestName: `${guest} Confirmed`, eventStatusId: 2 });
  await a.post('/FollowUps', { eventsId: e.eventsId, dueDate: iso(0), type: 'call', note: 'E2E forms' });
  const q = await a.post('/Quotes', { eventsId: e.eventsId, lines: [{ description: 'Hall rent', quantity: 1, unitPrice: 100000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' }] });
  return { eventsId: e.eventsId, guest, quote: q.number, confirmedId: confirmed.eventsId };
}

const field = (id: string) => (page: Page) => page.locator(`#${id}`);
const go = async (page: Page, path: string) => { await page.goto(`/#${path}`); };
/** Follow-ups, on the page of the list that has this guest: a day with more of them than one page holds put a new one on the second. */
const followUp = async (page: Page, guest: string) => {
  await go(page, '/follow-ups');
  await expect(page.locator('tbody tr').first()).toBeVisible();
  const next = page.locator('.ui-pager').getByRole('button', { name: 'Next' });
  while (!(await row(page, guest).isVisible()) && await next.isVisible() && await next.isEnabled()) { await next.click(); }
  return row(page, guest);
};
const INSTALMENT = ['Enter an amount above zero.', 'Choose the due date.'];

/** Windows: Save is in the foot of the window, outside the form. */
export const WINDOWS: FormCase[] = [
  {
    name: 'a new user', save: 'Save', first: field('userName'),
    open: async page => { await go(page, '/settings/users'); await press(page, '+ Add user'); },
    spoil: async () => undefined,
    says: ['Name is required', 'Mobile number is required', 'Email is required', 'Role is required', 'Password is required'],
  },
  {
    name: 'a rate card item', save: 'Save', first: field('rcName'),
    open: async page => { await go(page, '/settings/rate-card'); await press(page, '+ Add item'); },
    says: ['A name is required.', 'Enter the price. Type 0 if it is free of charge.'],
  },
  {
    name: 'a seasonal price', save: 'Save', first: field('prName'),
    open: async page => { await go(page, '/settings/pricing'); await press(page, '+ Add seasonal price'); },
    spoil: async page => { await page.locator('#prApplies').selectOption('category'); await page.locator('#prPercent').fill('0'); },
    says: ['A name is required.', 'Choose the first day.', 'Choose the last day.', 'Choose a category.', 'Enter a change other than 0: a rule of 0% changes nothing.'],
  },
  {
    name: 'a seasonal price that ends before it starts', save: 'Save', first: field('prTo'),
    open: async page => { await go(page, '/settings/pricing'); await press(page, '+ Add seasonal price'); },
    spoil: async page => {
      await page.locator('#prName').fill('E2E Season');
      await page.locator('#prFrom').fill(iso(20));
      await page.locator('#prTo').fill(iso(10));
      await page.locator('#prApplies').selectOption('item');
    },
    says: ['The last day cannot be before the first.', 'Choose an item.'],
  },
  {
    name: 'a package', save: 'Save', first: field('pkName'),
    open: async page => { await go(page, '/settings/pricing'); await page.getByRole('tab', { name: 'Packages' }).click(); await press(page, '+ Add package'); },
    spoil: async page => {
      await page.getByLabel('Quantity of line 1').fill('0');
      await page.getByLabel('Price of line 1').fill('');
      await page.getByLabel('Discount of line 1').fill('120');
    },
    says: ['A name is required.', 'Describe the line.', 'Above 0.', '0 or more.', '0 to 100.'],
  },
  {
    name: 'a customer', save: 'Save', first: field('cuName'),
    open: async page => { await go(page, '/customers'); await press(page, '+ Add customer'); },
    spoil: async page => { await page.locator('#cuEmail').fill('nope'); },
    says: ['Name is required.', 'Enter a valid email address.'],
  },
  {
    name: 'a customer the API would refuse', save: 'Save', first: field('cuName'),
    open: async page => { await go(page, '/customers'); await press(page, '+ Add customer'); },
    spoil: async page => {
      await page.locator('#cuName').fill('   ');
      await page.locator('#cuPhone').fill('55502');
      await page.locator('#cuEmail').fill('a@b');
    },
    says: ['Name is required.', 'Enter a phone number of 7 to 15 digits.', 'Enter a valid email address.'],
  },
  {
    name: 'a payment', save: 'Save', first: field('plAmount'),
    open: async (page, at) => { await go(page, `/payments/event/${at.eventsId}`); await press(page, '+ Record payment'); },
    spoil: async () => undefined,
    says: ['Enter an amount.', 'Choose how it was paid.'],
  },
  {
    name: 'a payment with TDS', save: 'Save', first: field('plTdsSection'),
    open: async (page, at) => { await go(page, `/payments/event/${at.eventsId}`); await press(page, '+ Record payment'); },
    spoil: async page => {
      await page.locator('#plAmount').fill('1000');
      await page.locator('#plMode').selectOption({ index: 1 });
      await page.locator('#plTds').check();
    },
    says: ['Choose the section.', 'Enter the TDS the customer deducted.'],
  },
  {
    name: 'an instalment plan', save: 'Save plan', first: page => page.getByLabel('Amount', { exact: true }).first(),
    open: async (page, at) => { await go(page, `/payments/event/${at.eventsId}`); await press(page, 'Plan instalments'); },
    spoil: async page => { await press(page, '+ Add instalment'); },
    says: [...INSTALMENT, ...INSTALMENT, 'Give it a name.', ...INSTALMENT],
  },
  {
    name: 'a follow-up done, with the next one', save: 'Save', first: field('fuNextDate'),
    open: async (page, at) => { await (await followUp(page, at.guest)).getByRole('button', { name: 'Done', exact: true }).click(); },
    spoil: async page => { await page.locator('#fuPlanNext').check(); },
    says: ['Choose the day of the next follow-up.'],
  },
  {
    name: 'a follow-up moved to a past day', save: 'Save', first: field('fuDueDate'),
    open: async (page, at) => { await (await followUp(page, at.guest)).getByRole('button', { name: 'Reschedule' }).click(); },
    spoil: async page => { await page.locator('#fuDueDate').fill(iso(-3)); },
    says: ['Choose today or a later day.'],
  },
  {
    name: 'a venue in Master data', save: 'Save', first: field('mdName'),
    open: async page => { await go(page, '/settings/master-data'); await press(page, /^\+ Add / as RegExp); },
    spoil: async () => undefined,
    says: ['A name is required.'],
  },
  {
    name: 'the wording of a message', save: 'Save', first: field('tplBody'),
    open: async page => { await go(page, '/messages'); await page.getByRole('tab', { name: 'What we say' }).click(); await page.getByRole('button', { name: 'Edit', exact: true }).first().click(); },
    spoil: async page => { await page.locator('#tplBody').fill(''); },
    says: ['The message cannot be empty.'],
  },
  {
    name: 'a quote', save: 'Save', first: field('qtGstin'),
    open: async (page, at) => { await go(page, '/quotes'); await page.getByLabel('Search quotes').fill(at.quote); await page.locator('.qt-row', { hasText: at.quote }).first().click(); },
    spoil: async page => { await page.locator('#qtGstin').fill('123'); await page.locator('#qtValid').fill(''); await page.getByLabel('Description').first().fill(''); },
    says: ['15 characters, like 27ABCDE1234F1Z5.', 'Choose the last day the quote is valid.', 'Describe the line.'],
  },
  {
    name: 'a cancellation', save: 'Cancel the booking', first: field('cbReason'),
    open: async (page, at) => { await go(page, `/payments/event/${at.confirmedId}`); await press(page, 'Cancel booking…'); },
    spoil: async page => {
      await page.locator('#cbPercent').fill('10');   // no policy here, so the share kept is typed; Save waits for its figures
      await page.locator('#cbPercent').press('Tab');
      await expect(page.getByRole('button', { name: 'Cancel the booking' })).toBeEnabled();
    },
    says: ['Say why the booking is cancelled.'],
  },
  {
    name: 'a move to another date', save: 'Move the booking', first: field('mbReason'),
    open: async (page, at) => { await go(page, `/payments/event/${at.eventsId}`); await press(page, 'Move to another date…'); },
    spoil: async page => { await page.locator('#mbDate').fill(iso(640 + (Date.now() % 40))); await expect(page.locator('#mbReason')).toBeVisible({ timeout: 15_000 }); },
    says: ['Say why the date is changing.'],
  },
];

/** Forms on a page of their own. */
export const PAGES: FormCase[] = [
  {
    name: 'Accounting and calendar', save: 'Save', first: field('asSales'),
    open: async page => { await go(page, '/settings/accounting'); },
    spoil: async page => { for (const id of ['asSales', 'asIgst', 'asBank']) await page.locator(`#${id}`).fill(''); },
    says: ['Enter the name of this account in Tally.', 'Enter the name of this account in Tally.', 'Enter the name of this account in Tally.'],
  },
  {
    name: 'Documents and email', save: 'Save', first: field('dsReply'),
    open: async page => { await go(page, '/settings/documents'); },
    spoil: async page => { await page.locator('#dsReply').fill('nope'); },
    says: ['Enter a valid email address.'],
  },
  {
    name: 'Business profile', save: 'Save', first: field('bsPin'),
    open: async page => { await go(page, '/settings/business'); },
    spoil: async page => {
      await page.locator('#bsState').selectOption('');
      for (const id of ['bsQPrefix', 'bsIPrefix', 'bsRPrefix']) await page.locator(`#${id}`).fill('A-1');
      await page.locator('#bsValid').fill('0');
      await page.locator('#bsHold').fill('31');
      await page.locator('#bsPin').fill('abc');
      await page.locator('#bsPhone').fill('abc xyz');
      await page.locator('#bsPan').fill('ZZZZZ9999Z');
    },
    says: ['A PIN code has 6 digits, like 500032.', 'A phone number has 7 to 15 digits and no letters. Put a comma between two numbers.', 'Choose the state.', 'Not the PAN in the GST number (its characters 3 to 12).', 'Letters and digits only, up to 10.', 'Letters and digits only, up to 10.', 'Letters and digits only, up to 10.', 'Enter 1 to 365 days.', 'Enter 1 to 30 days.'],
  },
  {
    name: 'Cancellation policy', save: 'Save policy', first: page => page.locator('[id^=csDays]').last(),
    open: async page => { await go(page, '/settings/cancellation'); },
    spoil: async page => {
      await page.getByRole('button', { name: '+ Add a step' }).click();
      await page.locator('[id^=csDays]').last().fill('-5');
      await page.locator('[id^=csPct]').last().fill('150');
    },
    says: ['A whole number from 0 to 730.', 'A percentage from 0 to 100.'],
  },
  {
    name: 'Privacy', save: 'Save', first: field('psEnquiry'),
    open: async page => { await go(page, '/settings/privacy'); },
    spoil: async page => { await page.locator('#psEnquiry').fill(''); await page.locator('#psBooked').fill('7'); },
    says: ['Enter 6 to 120 months, a whole number.', 'Enter 8 to 20 years, a whole number.'],
  },
  {
    name: 'Automations', save: 'Save', first: field('auHours'),
    open: async page => { await go(page, '/settings/automations'); },
    spoil: async page => { await page.locator('#auHours').fill('99'); await page.locator('#auDays').fill('20'); },
    says: ['Enter 0 to 72 hours.', 'Enter 0 to 14 days.'],
  },
  {
    name: 'the function sheet', save: 'Save draft', first: page => page.getByLabel('Guests', { exact: true }).last(),
    open: async (page, at) => { await go(page, `/function-sheets/event/${at.eventsId}`); },
    spoil: async page => {
      await page.getByRole('button', { name: '+ Add row' }).click();
      await page.getByLabel('Guests', { exact: true }).last().fill('-1');
      await page.locator('#fePhone').fill('abc');
    },
    says: ['0 to 1,00,000 guests.', 'Enter a phone number of 7 to 15 digits.'],
  },
];
