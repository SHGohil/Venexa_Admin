import { test, expect } from '@playwright/test';
import { api, iso, signIn, signInQuick, watch, bookFree } from './helpers';

// Backlog T18: the portal link sent to the customer from the booking, and one approval rule that the edit dialog states before
// the save. The API prepares the data and checks the result; everything in between is done on the screens.

const a = api();
let counter = 0;
const unique = (): number => (Date.now() % 100000) * 10 + (counter++ % 10);

async function booking(guest: string, day: number, venue: string, slot: string): Promise<number> {
  const e = await bookFree(a, {
    eventDate: `${iso(day)}T00:00:00`, eventEndDate: `${iso(day)}T00:00:00`, personName: 'E2E Exec', guestName: guest, phonenumber: `92${String(unique()).padStart(8, '0')}`,
    venueIds: venue, eventTypeId: 1, eventTimeIds: slot, eventStatusId: 0, eventFoodtypeId: 1, comment: 'e2e', guestCount: 70,
  }, { keepDay: true });
  return e.eventsId;
}

test.describe('sending the customer their link', () => {
  test('is done from the payments page; a channel that cannot be used says why, and the link is listed', async ({ page }) => {
    await a.post('/Settings/portal', { enabled: true, advancePercent: 25 });
    await a.post('/Settings/documents', { emailEnabled: true, emailFromName: 'E2E Sales' });
    const id = await booking(`E2E Link Guest ${unique()}`, 280, '2', '4');   // no messaging consent ticked

    await signInQuick(page);
    const problems = watch(page);
    await page.goto(`/#/payments/event/${id}`);
    await page.getByRole('button', { name: 'Send link to customer…' }).click();

    await expect(page.getByRole('button', { name: 'Send by WhatsApp' }), 'WhatsApp cannot be used here').toBeDisabled();
    await expect(page.locator('.spl-why').first()).toContainText(/switched off|not agreed/);
    await expect(page.getByRole('button', { name: 'Send by email' }), 'no address yet').toBeDisabled();

    await page.locator('#splEmail').fill('e2e.linkguest@example.com');
    await page.getByRole('button', { name: 'Send by email' }).click();
    await expect(page.locator('.toast-item')).toContainText(/Link sent|on its way/);
    await expect(page.locator('.pl-linkbox input')).toHaveValue(new RegExp(`#/portal/[A-Za-z0-9_-]{40,}`));
    await expect(page.locator('.pl-note', { hasText: 'Sent by email to e2e.linkguest@example.com' })).toBeVisible();

    const links = await a.get(`/PortalLinks?eventId=${id}`);
    expect(links.filter((l: any) => l.active).length).toBe(1);
    const log = await a.get(`/Documents/log?eventId=${id}`);
    expect(log[0].kind).toBe('portallink');
    expect(log[0].to).toBe('e2e.linkguest@example.com');

    // the address that was sent opens the customer's page
    const url = await page.locator('.pl-linkbox input').inputValue();
    await page.goto(url);
    await expect(page.locator('body')).toContainText(/E2E Link Guest/, { timeout: 15_000 });
    expect(problems.failed).toEqual([]);
    expect(problems.errors).toEqual([]);
  });
});

test.describe('one approval rule', () => {
  test('a seller is told before saving that the change waits for approval, and the booking stays as it was', async ({ page, browser }) => {
    const guest = `E2E Approval ${unique()}`;
    const id = await booking(guest, 0, '8', '1');   // today, so the Daily Report lists it

    await signIn(page, 'e2e_seller');
    const problems = watch(page);
    await page.goto('/#/daily-report');
    await page.locator('#drSearch').fill(guest);   // the list draws 50 rows at a time: find it as a person would
    await page.locator('tr.bk-row', { hasText: guest }).click();
    await expect(page.locator('.ee-rule-approval')).toContainText('sent for approval');
    await page.locator('#ee-comment').fill('please move us to the lawn');
    await page.getByRole('button', { name: 'Send for approval' }).click();
    await expect(page.locator('.toast-item')).toContainText('Sent for approval');
    await expect(page.locator('#ee-comment'), 'the dialog closes').toHaveCount(0);

    expect((await a.get(`/Events/${id}`)).comment, 'the booking is unchanged until approved').toBe('e2e');
    const pending = await a.get('/EventChangeRequests?status=pending');
    expect(pending.pending.some((r: any) => r.eventsId === id), 'a request waits').toBe(true);
    expect(problems.failed).toEqual([]);

    // someone who edits directly is told a request is waiting, and that their save closes it
    const context = await browser.newContext();
    const admin = await context.newPage();
    await signInQuick(admin);
    await admin.goto('/#/daily-report');
    await admin.locator('#drSearch').fill(guest);   // the list draws 50 rows at a time: find it as a person would
    await admin.locator('tr.bk-row', { hasText: guest }).click();
    await expect(admin.locator('.ee-rule')).toContainText('closes that request');
    await expect(admin.locator('.ee-rule-approval')).toHaveCount(0);
    await expect(admin.getByRole('button', { name: 'Save', exact: true })).toBeVisible();
    await context.close();
  });
});
