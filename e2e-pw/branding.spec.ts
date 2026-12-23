import { test, expect, Page } from '@playwright/test';
import { crc32, deflateSync } from 'zlib';
import { api, iso, signInQuick, watch, bookFree } from './helpers';

// Backlog T17: the venue's logo on its documents and customer pages, amounts in Indian grouping (1,18,000.00), one date format,
// and the customer's own words on their page and the enquiry page (never "Open", "Lost" or "Veg").

const a = api();
let counter = 0;
const unique = (): number => (Date.now() % 100000) * 10 + (counter++ % 10);

/** A solid-colour RGB PNG, built here so the test needs no file. */
function png(width: number, height: number): Buffer {
  const chunk = (type: string, data: Buffer): Buffer => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const typed = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(typed));
    return Buffer.concat([len, typed, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, 0x3a)]);
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/** The image is on the page and the browser could draw it (not a broken-image box). */
async function drawn(page: Page, selector: string): Promise<void> {
  await expect(page.locator(selector)).toBeVisible();
  await expect.poll(() => page.locator(selector).evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
}

test.describe('the venue as customers see it', () => {
  test('a logo uploaded on the Business profile appears there, on the customer page and on the enquiry page', async ({ page }) => {
    test.setTimeout(120_000);   // three pages and a form: the longest journey in the suite
    await a.post('/Settings/business', { legalName: 'E2E Venue', tradeName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });
    await a.post('/Settings/portal', { enabled: true, advancePercent: 25 });
    await a.post('/Settings/public', { enabled: true, venueIds: [1], intro: 'Ask us about a date.' });

    await signInQuick(page);
    const problems = watch(page, [/400 .*\/Settings\/logo/]);   // the refused non-image below
    await page.goto('/#/settings/business');
    await page.locator('#bsLogo').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: png(160, 48) });
    await expect(page.locator('.toast-item')).toContainText('Logo saved');
    await drawn(page, '.bs-logo-img');

    // something that is not a PNG or JPEG is refused on the screen with the reason
    await page.locator('#bsLogo').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>') });
    await expect(page.locator('.bs-logo-err')).toContainText('PNG or JPEG');
    await drawn(page, '.bs-logo-img');   // the saved one stays

    // the customer's page. A venue's event types are food choices, occasions or both: one of each, whatever the database holds
    const n = unique();
    const typeId = async (eventTypeName: string): Promise<number> => (await a.post('/EventTypes', { eventTypeName })).eventTypeId;
    const veg = await typeId(`Veg E2E ${n}`), wedding = await typeId(`Marriage E2E ${n}`);
    const id = (await bookFree(a, {
      eventDate: `${iso(320)}T00:00:00`, eventEndDate: `${iso(320)}T00:00:00`, personName: 'E2E Exec', guestName: `E2E Brand Guest ${unique()}`, phonenumber: `91${String(unique()).padStart(8, '0')}`,
      venueIds: '7', eventTypeId: veg, eventTimeIds: '3', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 60,
    }, { keepDay: true })).eventsId;
    const q = await a.post('/Quotes', { eventsId: id, lines: [{ description: 'Hall rent', quantity: 1, unitPrice: 100000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' }] });
    await a.post(`/Quotes/${q.quoteId}/send`);
    const link = await a.post('/PortalLinks', { eventsId: id });
    await page.goto(`/#/portal/${link.token}`);
    await drawn(page, '.pt-logo');
    const facts = page.locator('.pt-facts');
    await expect(facts).toContainText('Enquiry received');            // not "Open"
    await expect(facts).toContainText(new RegExp(`Menu\\s*Vegetarian E2E ${n}`));   // not "Occasion: Veg"
    await expect(facts).not.toContainText(/\bOpen\b|\bVeg\b|Occasion/);
    await expect(page.locator('body')).toContainText('1,18,000.00');   // Indian grouping
    await expect(page.locator('.pt-foot')).toContainText(/until \d{2} [A-Z][a-z]{2} \d{4}\./);

    // a booking for an occasion says so, and does not call it a menu
    const party = (await bookFree(a, {
      eventDate: `${iso(321)}T00:00:00`, eventEndDate: `${iso(321)}T00:00:00`, personName: 'E2E Exec', guestName: `E2E Occasion Guest ${n}`, phonenumber: `91${String(unique()).padStart(8, '0')}`,
      venueIds: '7', eventTypeId: wedding, eventTimeIds: '3', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 60,
    }, { keepDay: true })).eventsId;
    await page.goto(`/#/portal/${(await a.post('/PortalLinks', { eventsId: party })).token}`);
    await page.reload();   // a second link opened over the first in one tab is not read by itself
    await expect(facts).toContainText(new RegExp(`Occasion\\s*Marriage E2E ${n}`));
    await expect(facts).not.toContainText('Menu');

    // the enquiry page
    await page.goto('/#/enquire');
    await drawn(page, '.pe-logo');
    if (await page.locator('.pe-venue').count()) await page.locator('.pe-venue').first().click();
    // wait for each month's days before deciding it has no free day (counting while it loads skipped months)
    await expect(page.locator('.pe-day').first()).toBeVisible();
    for (let i = 0; i < 6 && !(await page.locator('.pe-day.pe-free').count()); i++) {
      await page.getByRole('button', { name: 'Next month' }).click();
      await expect(page.locator('.pe-day').first()).toBeVisible();
    }
    await page.locator('.pe-day.pe-free').first().click();
    await page.locator('.pe-slot:not([disabled])').first().click();
    await expect(page.locator('label[for=peType]')).toHaveText('Occasion or menu');
    const choices = (await page.locator('#peType option').allInnerTexts()).map(c => c.trim());
    expect(choices).toEqual(expect.arrayContaining([`Vegetarian E2E ${n}`, `Marriage E2E ${n}`]));
    expect(choices.filter(c => /\bVeg\b|Set Up/i.test(c)), 'no shorthand or planning types').toEqual([]);

    // and it can be taken off again
    await page.goto('/#/settings/business');
    await page.getByRole('button', { name: 'Remove' }).click();
    await page.locator('.swal2-confirm').click();
    await expect(page.locator('.bs-logo-img')).toHaveCount(0);
    expect(problems.failed).toEqual([]);
    expect(problems.errors).toEqual([]);
  });

  test('staff screens show amounts in Indian grouping', async ({ page }) => {
    await a.post('/Settings/business', { legalName: 'E2E Venue', stateCode: '36', gstin: '36ABCDE1234F1Z5' });
    const id = (await bookFree(a, {
      eventDate: `${iso(330)}T00:00:00`, eventEndDate: `${iso(330)}T00:00:00`, personName: 'E2E Exec', guestName: `E2E Lakh Guest ${unique()}`, phonenumber: `91${String(unique()).padStart(8, '0')}`,
      venueIds: '8', eventTypeId: 1, eventTimeIds: '2', eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 60,
    }, { keepDay: true })).eventsId;
    const q = await a.post('/Quotes', { eventsId: id, lines: [{ description: 'Hall rent', quantity: 1, unitPrice: 1000000, gstRate: 18, discountPercent: 0, unit: 'event', sacCode: '997212' }] });
    await a.post(`/Quotes/${q.quoteId}/send`);
    await a.post(`/Quotes/${q.quoteId}/accept`);

    await signInQuick(page);
    await page.goto(`/#/payments/event/${id}`);
    await expect(page.locator('.pl-cards')).toContainText('11,80,000.00');   // 10,00,000 plus 18% GST
    await expect(page.locator('.pl-cards')).not.toContainText('1,180,000');
  });
});
