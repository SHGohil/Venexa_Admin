import { test, expect } from '@playwright/test';
import { api, iso, signInQuick, watch, bookFree } from './helpers';

// Backlog T30, India's data protection law (DPDP): the privacy notice and retention on their page, a customer's consent history,
// their copy of their data and removing their details, and the customer stopping WhatsApp updates from their own page.

const a = api();
let counter = 0;
const unique = (): number => (Date.now() % 100000) * 10 + (counter++ % 10);

async function enquiry(guest: string, day: number, venue: string, slot: string): Promise<number> {
  const e = await bookFree(a, {
    eventDate: `${iso(day)}T00:00:00`, eventEndDate: `${iso(day)}T00:00:00`, personName: 'E2E Exec', guestName: guest, phonenumber: `98${String(unique()).padStart(8, '0')}`,
    venueIds: venue, eventTypeId: 1, eventTimeIds: slot, eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 50, messageOptIn: true,
  }, { keepDay: true });
  return e.eventsId;
}

test.describe('privacy', () => {
  test('the notice and how long details are kept are set on the Privacy page, and a new notice gets a new version', async ({ page }) => {
    await signInQuick(page);
    const problems = watch(page);
    const before = await a.get('/Settings/privacy');
    await page.goto('/#/settings/privacy');
    await page.locator('#psNotice').fill(`E2E notice ${unique()}: we keep your details to plan your event and remove them when no longer needed.`);
    await page.locator('#psEnquiry').fill('24');
    await page.locator('#psBooked').fill('8');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.locator('.toast-item')).toContainText('Saved');
    expect((await a.get('/Settings/privacy')).noticeVersion).toBe(before.noticeVersion + 1);

    // less than tax law needs is refused on the page
    await page.locator('#psBooked').fill('5');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.locator('.ui-err')).toContainText('8 to 20 years');
    await expect(page.getByText('Past the time they are kept')).toBeVisible();
    expect(problems.failed.filter(f => !f.startsWith('400 POST /api/Settings/privacy'))).toEqual([]);
  });

  test('a customer\'s consent history shows, their data downloads, and their details can be removed', async ({ page }) => {
    const guest = `E2E Privacy ${unique()}`;
    const id = await enquiry(guest, 140, '6', '2');
    const customerId = (await a.get(`/Events/${id}`)).customerId;

    await signInQuick(page);
    const problems = watch(page);
    await page.goto('/#/customers');
    await page.getByLabel('Search customers').fill(guest);
    await page.locator('tr.cu-row', { hasText: guest }).click();
    await expect(page.locator('.cu-consents')).toContainText('Agreed');
    await expect(page.locator('.cu-consents')).toContainText('Recorded by staff');

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download their data' }).click();
    expect((await download).suggestedFilename()).toBe(`customer-${customerId}-data.json`);

    await page.getByRole('button', { name: 'Remove their details…' }).click();
    await page.locator('.swal2-input').fill('The customer asked on the phone');
    await page.locator('.swal2-confirm').click();
    await expect(page.locator('.toast-item', { hasText: 'Details removed' })).toBeVisible();

    const after = await a.get(`/Customers/${customerId}`);
    expect(after.name).toBe('Anonymised customer');
    expect(after.phone).toBeNull();
    expect(after.anonymisedAt).toBeTruthy();
    expect((await a.get(`/Events/${id}`)).guestName).toBe('Anonymised customer');
    expect(problems.failed).toEqual([]);
  });

  test('the customer stops WhatsApp updates from their own page, and it is recorded', async ({ page }) => {
    await a.post('/Settings/portal', { enabled: true, advancePercent: 25 });
    const id = await enquiry(`E2E Stop Messages ${unique()}`, 150, '7', '3');
    const customerId = (await a.get(`/Events/${id}`)).customerId;
    const link = await a.post('/PortalLinks', { eventsId: id });

    const problems = watch(page);
    await page.goto(`/#/portal/${link.token}`);
    await expect(page.locator('.pt-messages')).toContainText('WhatsApp updates about this booking: on');
    await page.getByRole('button', { name: 'Stop WhatsApp updates' }).click();
    await expect(page.locator('.pt-messages')).toContainText('off');
    await expect(page.getByText('How we use your details')).toBeVisible();

    const history = await a.get(`/Privacy/customers/${customerId}/consents`);
    expect(history[0].granted).toBe(false);
    expect(history[0].source).toBe('customer-page');
    expect(problems.failed).toEqual([]);
  });
});
