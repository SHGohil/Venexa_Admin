import { createHmac } from 'crypto';
import { Page, expect } from '@playwright/test';

/** Every page in the menu: opened by pages.spec.ts (does it work) and perf.spec.ts (how fast is it). */
export const ROUTES = [
  '/dashboard', '/daily-query', '/todays-events', '/daily-report', '/insights', '/confirmed-events', '/calendar',
  '/operations', '/function-sheets', '/follow-ups', '/customers', '/assistant', '/messages', '/quotes',
  '/invoices', '/payments', '/payments/received', '/credit-notes', '/accounting', '/cancellations', '/notification',
  '/settings', '/settings/rate-card', '/settings/pricing', '/settings/master-data', '/settings/assistant', '/settings/checklist', '/settings/accounting', '/settings/portal', '/settings/cancellation', '/settings/privacy', '/settings/import', '/settings/setup',
  '/settings/documents', '/settings/public-enquiry', '/settings/automations', '/settings/rooms', '/settings/business', '/settings/specials', '/settings/users', '/settings/roles', '/settings/approvals', '/settings/audit',
];

export const API = process.env.E2E_API_URL ?? 'http://localhost:5096/api';
export const PASSWORD = 'E2e#Pass12345';
const KEY = process.env.E2E_JWT_KEY ?? 'e2e-throwaway-signing-key-0123456789-abcdef';

function b64(o: unknown): string { return Buffer.from(JSON.stringify(o)).toString('base64url'); }

/** A token for the first Admin user, signed with the throwaway key the e2e API was started with. */
export function adminToken(userId = Number(process.env.E2E_ADMIN_ID ?? 29)): string {
  const head = b64({ alg: 'HS256', typ: 'JWT' });
  const body = b64({
    'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier': String(userId),
    'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name': 'e2e',
    roleId: '1', exp: Math.floor(Date.now() / 1000) + 3000, iss: 'venexaConventionWebApiIssuer', aud: 'venexaConventionWebApiaAudience',
  });
  return `${head}.${body}.${createHmac('sha256', KEY).update(`${head}.${body}`).digest('base64url')}`;
}

export interface Api { get(path: string): Promise<any>; post(path: string, body?: unknown): Promise<any>; put(path: string, body?: unknown): Promise<any>; }

/** Calls the API as an admin and throws with the API's own message when it refuses. */
export function api(token = adminToken()): Api {
  const call = async (method: string, path: string, body?: unknown) => {
    const r = await fetch(API + path, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await r.text();
    if (!r.ok) throw new Error(`${method} ${path} -> ${r.status} ${text.slice(0, 200)}`);
    return text ? JSON.parse(text) : null;
  };
  return { get: p => call('GET', p), post: (p, b) => call('POST', p, b ?? {}), put: (p, b) => call('PUT', p, b ?? {}) };
}

export const iso = (days = 0): string => { const d = new Date(); d.setDate(d.getDate() + days); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

const addDays = (isoDay: string, n: number): string => { const d = new Date(`${isoDay}T12:00:00`); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/**
 * Books an event, and when the venue and slot are already taken (a database that earlier runs have used) moves to a free one instead of failing.
 * Order: the venue and slot asked for, then the same slot at other venues, then other slots, and only then the next day.
 * keepDay: stay on the day asked for (a test that opens that day); fixedPlace: keep the venue and slot, move the day (a test that needs that venue and slot).
 * Returns the event plus `day` (the day it was booked on, yyyy-mm-dd) so a test can use the day it really got.
 */
export async function bookFree(a: Api, body: Record<string, any>, opts: { keepDay?: boolean; fixedPlace?: boolean } = {}): Promise<any> {
  const first = String(body.eventDate).slice(0, 10);
  const lastDay = String(body.eventEndDate ?? body.eventDate).slice(0, 10);
  const span = Math.round((Date.parse(`${lastDay}T12:00:00`) - Date.parse(`${first}T12:00:00`)) / 86_400_000);
  const venues = opts.fixedPlace ? [String(body.venueIds)] : [String(body.venueIds), ...['1', '2', '3', '4', '5', '6', '7', '8'].filter(v => v !== String(body.venueIds))];
  const slots = opts.fixedPlace ? [String(body.eventTimeIds)] : [String(body.eventTimeIds), ...['1', '2', '3', '4'].filter(t => t !== String(body.eventTimeIds))];
  const days = opts.keepDay ? 1 : 120;
  // Only a Confirmed booking is refused for a taken place. An enquiry or a hold is accepted anywhere, but it can never be confirmed
  // there later (by a payment, a signature or an approval, which leave it as it was), so for those the place is checked against the
  // free-slot list as well. Without this a test that confirms its booking afterwards fails on a database an earlier run has used.
  const mustBeFree = Number(body.eventStatusId ?? 0) !== 2;
  let last: unknown;
  for (let shift = 0; shift < days; shift++) {
    const day = addDays(first, shift);
    for (const slot of slots) for (const venue of venues) {
      if (mustBeFree) {
        const free: any[] = (await a.get(`/EventTimes/available?date=${day}&venueIds=${venue}`)) ?? [];
        const freeIds = new Set(free.map(t => String(t.eventTimeId)));
        if (!slot.split(',').every(id => freeIds.has(id.trim()))) { last = new Error('Venue already booked (free-slot list)'); continue; }
      }
      try {
        const e = await a.post('/Events', { ...body, eventDate: `${day}T00:00:00`, eventEndDate: `${addDays(day, span)}T00:00:00`, venueIds: venue, eventTimeIds: slot });
        return { ...e, day };
      } catch (err) {
        if (!/already booked|is not free/i.test(String((err as Error).message))) throw err;   // only a taken place (or its set-up time) is worth another try
        last = err;
      }
    }
  }
  throw last;
}

/** Signs a page in the way a person does: the login form. */
export async function signIn(page: Page, user: string, password = PASSWORD): Promise<void> {
  await page.goto('/#/auth/login');
  await page.locator('#email').fill(user);
  await page.locator('#password').fill(password);
  await page.locator('button[type=submit]').click();
  await expect(page).not.toHaveURL(/auth\/login/, { timeout: 25_000 });   // the first sign-in on a cold server is slow
}

/** Signs a page in without the form (for pages where login is not what is being tested). */
export async function signInQuick(page: Page): Promise<void> {
  await page.addInitScript(({ token, id }) => localStorage.setItem('user', JSON.stringify({ token, userdata: { userId: id, userName: 'e2e', roleId: 1 } })), { token: adminToken(), id: Number(process.env.E2E_ADMIN_ID ?? 29) });
}

export interface Problems { failed: string[]; errors: string[]; }

/** Collects what a person would call "something is broken": failed API calls, script errors and console errors. */
export function watch(page: Page, allow: RegExp[] = []): Problems {
  const p: Problems = { failed: [], errors: [] };
  page.on('response', r => {
    const url = r.url();
    if (url.includes('/api/') && r.status() >= 400 && !allow.some(a => a.test(`${r.status()} ${url}`))) p.failed.push(`${r.status()} ${r.request().method()} ${url.replace(/^.*\/api/, '/api')}`);
  });
  page.on('pageerror', e => p.errors.push(`script: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) p.errors.push(`console: ${m.text().slice(0, 160)}`); });
  return p;
}
