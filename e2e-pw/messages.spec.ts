import { Page, test, expect } from '@playwright/test';
import { api, signInQuick } from './helpers';

// The Messages page, "What we say": the switch and the wording of each message.

const a = api();
let before: any[] = [];
const saved = async (key: string): Promise<any> => (await a.get('/Messages/templates')).find((t: any) => t.key === key);
const change = async (key: string, body: object): Promise<void> => { const t = await saved(key); await a.post(`/Messages/templates/${t.messageTemplateId}`, { body: t.body, providerTemplateName: t.providerTemplateName, ...body }); };
async function whatWeSay(page: Page): Promise<void> {
  await signInQuick(page);
  await page.goto('/#/messages');
  await page.getByRole('tab', { name: 'What we say' }).click();
}

test.describe('what each message says', () => {
  test.beforeAll(async () => { before = await a.get('/Messages/templates'); });
  test.afterAll(async () => { for (const t of before) { await a.post(`/Messages/templates/${t.messageTemplateId}`, { body: t.body, providerTemplateName: t.providerTemplateName, isEnabled: t.isEnabled }); } });

  // MSG-01: after a quick double click the switch showed Off while the message was on.
  test('a quick double click on a switch leaves it showing what is saved', async ({ page }) => {
    await change('booking_confirmed', { isEnabled: false });
    let sent = 0;
    await page.route(/\/Messages\/templates\/\d+$/, async r => { if (r.request().method() === 'POST') { sent++; await new Promise(done => setTimeout(done, 500)); } await r.continue(); });
    await whatWeSay(page);
    const on = page.getByRole('switch', { name: 'Send Booking confirmed' });
    await on.dblclick();
    await expect(on).toHaveAttribute('aria-disabled', 'true');
    await expect(on, 'free again').not.toHaveAttribute('aria-disabled', 'true');
    await expect(on).toBeChecked();
    await expect(on, 'the keyboard stays on it').toBeFocused();
    expect((await saved('booking_confirmed')).isEnabled).toBe(true);
    expect(sent).toBe(1);

    await page.keyboard.press('Space');
    await expect.poll(async () => (await saved('booking_confirmed')).isEnabled).toBe(false);
    await expect(on).not.toBeChecked();
  });

  test('a switch does not put back wording that a colleague has changed since', async ({ page }) => {
    await change('payment_received', { isEnabled: false });
    await whatWeSay(page);
    const on = page.getByRole('switch', { name: 'Send Payment received' });
    await expect(on).not.toBeChecked();
    await change('payment_received', { body: 'Thank you {name}, from a colleague.', isEnabled: false });
    await on.click();
    await expect.poll(async () => (await saved('payment_received')).isEnabled).toBe(true);
    expect((await saved('payment_received')).body).toBe('Thank you {name}, from a colleague.');
  });
});
