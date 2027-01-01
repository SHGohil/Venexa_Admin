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

  // MSG-02: {Name} and { business } were saved, and the customer read them as they were typed.
  test('a detail that is not written exactly right is refused, and the window stays open', async ({ page }) => {
    await whatWeSay(page);
    const was = (await saved('payment_reminder')).body, row = page.locator('tr', { hasText: 'Payment reminder' }).first();
    await row.getByRole('button', { name: 'Edit' }).click();
    const text = page.locator('#tplBody'), save = page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }), refusal = page.locator('.swal2-popup');
    await text.fill('Hello {Name}, thank you from { business } and {event-date} {name');
    await save.click();
    await expect(refusal).toContainText('This message cannot use {Name}, { business }, {event-date}. There is a { or } on its own, which would be sent as it is. You can use: {name}, {business}, {amount}, {due_date}, {event_date}, {balance}, written exactly like this.');
    await refusal.getByRole('button', { name: 'OK' }).click();
    await expect(text, 'what was typed is still there').toHaveValue(/^Hello \{Name\}/);
    expect((await saved('payment_reminder')).body).toBe(was);

    await text.fill('Hello {name}, thank you from {business}. {event_date}');
    await save.click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect((await saved('payment_reminder')).body).toBe('Hello {name}, thank you from {business}. {event_date}');
  });
});

test.describe('the messaging settings', () => {
  // MSG-03: they were lost without a question when another page was opened.
  test('changes ask before they are lost, and once saved nothing asks', async ({ page }) => {
    const was = await a.get('/Messages/settings');
    const question = page.locator('.swal2-popup', { hasText: 'Leave without saving?' }), owner = page.locator('#msOwner');
    const menu = page.getByRole('link', { name: 'Customers', exact: true }).first();
    await signInQuick(page);
    await page.goto('/#/messages');
    await page.getByRole('tab', { name: 'Settings' }).click();
    try {
      await owner.click();
      await owner.fill('98765 12345');
      await page.getByRole('tab', { name: 'What we say' }).click();
      await page.getByRole('tab', { name: 'Settings' }).click();
      await expect(question, 'another tab of this page keeps them').toHaveCount(0);
      await expect(owner).toHaveValue('98765 12345');

      await menu.click();
      await expect(question).toBeVisible();
      await page.getByRole('button', { name: 'Stay' }).click();
      await expect(question).toHaveCount(0);
      await expect(owner).toHaveValue('98765 12345');
      const asked = page.waitForEvent('dialog').then(async d => { const type = d.type(); await d.dismiss(); return type; });
      await page.evaluate(() => { setTimeout(() => location.reload()); });
      expect(await asked, 'a reload asks too').toBe('beforeunload');

      await menu.click();
      await page.getByRole('button', { name: 'Leave without saving' }).click();
      await expect(page).toHaveURL(/customers$/);
      expect((await a.get('/Messages/settings')).ownerPhone).toBe(was.ownerPhone);

      await page.goto('/#/messages');
      await page.getByRole('tab', { name: 'Settings' }).click();
      await owner.fill('98765 12345');
      await page.getByRole('button', { name: 'Save settings' }).click();
      await expect(page.locator('.toast-item')).toContainText('Saved');
      await menu.click();
      await expect(page).toHaveURL(/customers$/);
      await expect(question).toHaveCount(0);
      expect((await a.get('/Messages/settings')).ownerPhone).toBe('98765 12345');
    } finally {
      await a.post('/Messages/settings', was);
    }
  });
});
