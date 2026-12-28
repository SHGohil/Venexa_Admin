import { test, expect, Locator, Page } from '@playwright/test';
import { execSync } from 'child_process';
import { API, adminToken, api, bookFree, iso, signInQuick, watch } from './helpers';

// Every list that is paged in the browser or by the API, on the eight pages whose pager had never been seen with enough rows:
// Follow-ups, Messages (two lists), Assistant (two), Accounting, Cancellations, Rate card, Pricing (two) and Privacy. Each is given a
// few more rows than one page holds (the page size is set to 10), then checked at desktop and phone width: the pager is there,
// says "1–10 of N", Next and Previous change the rows, "Rows per page" changes how many show, and nothing scrolls sideways.
// (The pages that already had long lists on the real data were checked in the same way earlier: confirmed events, customers,
// invoices, payments, quotes, function sheets, access log, notifications and the Daily Report.)

const a = api();
const stamp = Date.now() % 100000;
const MORE = 12;                       // rows per list: more than one page of 10
const SIZES = [{ name: 'desktop', width: 1366, height: 800 }, { name: 'phone', width: 390, height: 844 }];

/** The booking card or list that holds this pager: everything on screen that is not the pager itself. */
const holder = (pager: Locator) => pager.locator('xpath=ancestor::*[contains(@class,"ui-card")][1]');
const contentOf = async (pager: Locator) => {
  await expect(pager.page().locator('.ui-skeleton')).toHaveCount(0);   // the page number changes at once, the rows when they arrive
  const card = holder(pager);
  const around = (await card.count()) ? card : pager.locator('xpath=ancestor::app-pager/..');   // the packages list sits in a plain wrapper, not a card
  return (await around.innerText()).replace(/\s+/g, ' ').replace(/\d+–\d+ of \d+.*$/, '').trim();
};

/** Checks one pager: range, Next, Previous, Rows per page, and (on a phone) that it fits the screen. */
async function checkPager(page: Page, label: string, phone: boolean): Promise<number> {
  const pager = page.locator(`nav.ui-pager[aria-label="Pages of ${label}"]`);
  await pager.scrollIntoViewIfNeeded();
  await expect(pager, `${label}: the pager is shown`).toBeVisible({ timeout: 15_000 });
  const info = pager.locator('.ui-pager-info');
  await expect(info).toHaveText(/^1–10 of \d+$/);
  const total = Number((await info.innerText()).match(/of (\d+)/)![1]);
  expect(total, `${label}: more rows than one page`).toBeGreaterThan(10);

  const first = await contentOf(pager);
  await pager.getByRole('button', { name: 'Next' }).click();
  await expect(info).toHaveText(new RegExp(`^11–${Math.min(20, total)} of ${total}$`));
  expect(await contentOf(pager), `${label}: Next shows other rows`).not.toBe(first);
  await pager.getByRole('button', { name: 'Previous' }).click();
  await expect(info).toHaveText(/^1–10 of /);
  expect(await contentOf(pager), `${label}: Previous brings the first rows back`).toBe(first);

  await pager.locator('select').selectOption('25');
  await expect(info).toHaveText(new RegExp(`^1–${Math.min(25, total)} of ${total}$`));
  await pager.locator('select').selectOption('10');
  await expect(info).toHaveText(/^1–10 of /);

  if (phone) {
    // the buttons are on screen and the page does not scroll sideways
    const width = page.viewportSize()!.width;
    for (const name of ['Previous', 'Next']) {
      const box = await pager.getByRole('button', { name }).boundingBox();
      expect(box && box.x >= 0 && box.x + box.width <= width + 1, `${label}: ${name} fits a ${width}px screen`).toBe(true);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${label}: no sideways scroll`).toBe(true);
  }
  return total;
}

// ---- the data each page needs ------------------------------------------------------------------------------------------------

let rateCategory = '';
let autoFollowUpBefore = true;
let assistGuest = '';

async function seedInvoice(): Promise<void> {
  await a.post('/Settings/business', { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });
  const e = await bookFree(a, {
    eventDate: `${iso(350)}T00:00:00`, personName: 'E2E Exec', guestName: `E2E Pager Invoice ${stamp}`, phonenumber: `95${String(stamp).padStart(8, '0')}`,
    venueIds: '3', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 80,
  }, { keepDay: true });
  const q = await a.post('/Quotes', { eventsId: e.eventsId, lines: [{ description: 'Hall rent', quantity: 1, unitPrice: 40000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' }] });
  await a.post(`/Quotes/${q.quoteId}/send`);
  await a.post(`/Quotes/${q.quoteId}/accept`);
  await a.post('/Invoices', { quoteId: q.quoteId });
}

test.beforeAll(async () => {
  test.setTimeout(300_000);
  autoFollowUpBefore = (await a.get('/Settings/automations')).autoFirstFollowUp;
  await a.post('/Settings/automations', { autoFirstFollowUp: false });   // so the seeded enquiries have no follow-up planned

  // Follow-ups: due today, on one booking
  const holderEvent = await bookFree(a, {
    eventDate: `${iso(70)}T00:00:00`, personName: 'E2E Exec', guestName: `E2E Pager Follow ${stamp}`, phonenumber: `95${String(stamp + 1).padStart(8, '0')}`,
    venueIds: '2', eventTypeId: 1, eventTimeIds: '2', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 60,
  }, { keepDay: true });
  for (let i = 0; i < MORE; i++) await a.post('/FollowUps', { eventsId: holderEvent.eventsId, dueDate: iso(0), type: 'call', note: `E2E pager ${i}` });

  // Messages: the sent-and-waiting list (the test send writes an outbox row each time)
  const templates: any[] = await a.get('/Messages/templates');
  for (let i = 0; i < MORE; i++) await a.post('/Messages/test', { phone: '9876543210', templateKey: templates[0].key });

  // Assistant: bookings needing attention (open, dated within the next 14 days, no follow-up planned: 2 + 2 points, and 3 is the
  // least the assistant flags) and the history of one booking
  assistGuest = `E2E Pager Assist ${stamp}`;
  const assistEvent = await bookFree(a, {
    eventDate: `${iso(40)}T00:00:00`, personName: 'E2E Exec', guestName: assistGuest, phonenumber: `95${String(stamp + 2).padStart(8, '0')}`,
    venueIds: '4', eventTypeId: 1, eventTimeIds: '3', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 60,
  }, { keepDay: true });
  for (let i = 0; i < MORE; i++) {
    await bookFree(a, {
      eventDate: `${iso(2 + i)}T00:00:00`, personName: 'E2E Exec', guestName: `E2E Pager Attention ${stamp} ${i}`, phonenumber: `95${String(stamp + 10 + i).padStart(8, '0')}`,
      venueIds: '5', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 50,
    }, { keepDay: true });
  }
  await a.post('/Settings/assist', { enabled: true });
  for (let i = 0; i < 11; i++) await a.post(`/Assist/event/${assistEvent.eventsId}/summary`);   // 11 is one page and a row; the assistant allows only so many asks an hour

  // Accounting: one invoice to export, then twelve downloads (each is written to "Earlier downloads")
  await seedInvoice();
  for (let i = 0; i < MORE; i++) {
    const r = await fetch(`${API}/Accounting/export?from=${iso(-1)}&to=${iso(1)}&format=csv`, { headers: { Authorization: `Bearer ${adminToken()}` } });
    if (!r.ok) throw new Error(`Accounting/export -> ${r.status} ${(await r.text()).slice(0, 160)}`);
  }

  // Cancellations: twelve confirmed bookings, each cancelled with the full charge kept
  for (let i = 0; i < MORE; i++) {
    const e = await bookFree(a, {
      eventDate: `${iso(120 + i)}T00:00:00`, personName: 'E2E Exec', guestName: `E2E Pager Cancel ${stamp} ${i}`, phonenumber: `95${String(stamp + 30 + i).padStart(8, '0')}`,
      venueIds: '6', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 2, eventFoodtypeId: 1, comment: 'e2e', guestCount: 50,
    }, { keepDay: true });
    await a.post(`/Cancellations/event/${e.eventsId}`, { reason: 'E2E pager', chargePercent: 100, refundModeId: null });
  }

  // Rate card: one category with twelve items; Pricing: twelve seasonal prices and twelve packages
  rateCategory = `E2E Pager Cat ${stamp}`;
  let firstItem = 0;
  for (let i = 0; i < MORE; i++) {
    const item = await a.post('/RateItems', { name: `E2E Pager Item ${stamp} ${String(i).padStart(2, '0')}`, category: rateCategory, unit: 'event', unitPrice: 1000 + i, gstRate: 18, sacCode: '997212' });
    firstItem ||= item.rateItemId;
  }
  for (let i = 0; i < MORE; i++) {
    await a.post('/Pricing/rules', { name: `E2E Pager Season ${stamp} ${String(i).padStart(2, '0')}`, startDate: iso(30 + i), endDate: iso(32 + i), percent: 10, rateItemId: firstItem });
    await a.post('/Pricing/packages', {
      name: `E2E Pager Package ${stamp} ${String(i).padStart(2, '0')}`, description: 'Hall and dinner',
      lines: [{ description: 'Hall', quantity: 1, unitPrice: 1000, gstRate: 18, unit: 'event', sacCode: '997212' }],
    });
  }

  // Privacy: twelve customers who never booked, whose last activity is two years old. A record made today cannot be that old, so its
  // dates (the event's, its created and changed times, and the customer's) are moved back in the throwaway test database, as the perf
  // spec does for its own set-up. The shortest retention (6 months) then makes them "past retention".
  for (let i = 0; i < MORE; i++) {
    await bookFree(a, {
      eventDate: `${iso(300 + i)}T00:00:00`, personName: 'E2E Exec', guestName: `E2E Pager Old ${stamp} ${i}`, phonenumber: `94${String(stamp + 50 + i).padStart(8, '0')}`,
      venueIds: '7', eventTypeId: 1, eventTimeIds: '1', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 40,
    }, { keepDay: true });
  }
  const old = `DATEADD(YEAR, -2, GETDATE())`;
  const like = `E2E Pager Old ${stamp} %`;
  execSync(`sqlcmd -S "localhost\\SQLEXPRESS" -E -C -I -d VenexaE2E -b -Q "UPDATE Events SET EventDate = ${old}, EventEndDate = ${old}, CreatedDate = ${old}, ModifiedDate = ${old} WHERE GuestName LIKE '${like}'; UPDATE Customers SET CreatedDate = ${old}, ModifiedDate = ${old} WHERE Name LIKE '${like}'"`);
  await a.post('/Settings/privacy', { noticeText: null, enquiryRetentionMonths: 6, bookedRetentionYears: 8 });
  const due: any[] = await a.get('/Privacy/due');
  if (due.length <= 10) throw new Error(`only ${due.length} records are past retention; the Privacy list needs more than 10`);
});

test.afterAll(async () => {
  await a.post('/Settings/privacy', { noticeText: null, enquiryRetentionMonths: 24, bookedRetentionYears: 8 }).catch(() => undefined);
  await a.post('/Settings/automations', { autoFirstFollowUp: autoFollowUpBefore }).catch(() => undefined);
});

// ---- the checks --------------------------------------------------------------------------------------------------------------

for (const size of SIZES) {
  test.describe(`pagers at ${size.name} width`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });
    const phone = size.name === 'phone';

    async function open(page: Page, route: string) {
      await signInQuick(page);
      await page.addInitScript(() => localStorage.setItem('vx.pageSize', '10'));   // ten rows a page, so twelve rows need two
      const problems = watch(page);
      await page.goto(`/#${route}`);
      await page.waitForLoadState('networkidle');
      return problems;
    }

    test('Follow-ups', async ({ page }) => {
      const problems = await open(page, '/follow-ups');
      await checkPager(page, 'follow-ups', phone);
      expect(problems.failed, 'failed API calls').toEqual([]);
    });

    test('Messages: sent and waiting, and what we say', async ({ page }) => {
      const problems = await open(page, '/messages');
      await checkPager(page, 'messages', phone);
      await page.getByRole('tab', { name: 'What we say' }).click();
      await checkPager(page, 'templates', phone);
      expect(problems.failed, 'failed API calls').toEqual([]);
    });

    test('Assistant: bookings needing attention, and a booking\'s history', async ({ page }) => {
      const problems = await open(page, '/assistant');
      await checkPager(page, 'bookings needing attention', phone);
      // a booking is found by name, then its History tab lists every suggestion asked for it
      await page.getByPlaceholder('Guest name or phone number').fill(assistGuest);
      await page.locator('.as-choice', { hasText: assistGuest }).first().click();
      await page.getByRole('tab', { name: 'History' }).click();
      await checkPager(page, 'earlier suggestions', phone);
      expect(problems.failed, 'failed API calls').toEqual([]);
    });

    test('Accounting: earlier downloads', async ({ page }) => {
      const problems = await open(page, '/accounting');
      await checkPager(page, 'earlier downloads', phone);
      expect(problems.failed, 'failed API calls').toEqual([]);
    });

    test('Cancellations', async ({ page }) => {
      const problems = await open(page, '/cancellations');
      await checkPager(page, 'cancellations', phone);
      expect(problems.failed, 'failed API calls').toEqual([]);
    });

    test('Rate card: one pager for each category', async ({ page }) => {
      const problems = await open(page, '/settings/rate-card');
      await checkPager(page, rateCategory, phone);
      expect(problems.failed, 'failed API calls').toEqual([]);
    });

    test('Pricing: seasonal prices and packages', async ({ page }) => {
      const problems = await open(page, '/settings/pricing');
      await checkPager(page, 'seasonal prices', phone);
      await page.getByRole('tab', { name: /^Packages/ }).click();
      await checkPager(page, 'packages', phone);
      expect(problems.failed, 'failed API calls').toEqual([]);
    });

    test('Privacy: records past retention', async ({ page }) => {
      const problems = await open(page, '/settings/privacy');
      await checkPager(page, 'records past retention', phone);
      expect(problems.failed, 'failed API calls').toEqual([]);
    });
  });
}
