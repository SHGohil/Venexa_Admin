import { createHmac } from 'crypto';
import { Page, expect } from '@playwright/test';

/** Every page in the menu: opened by pages.spec.ts (does it work) and perf.spec.ts (how fast is it). */
export const ROUTES = [
  '/admin/dashboard', '/admin/daily-query', '/admin/todays-events', '/admin/daily-report', '/admin/insights', '/admin/confirmed-events', '/admin/calendar',
  '/admin/operations', '/admin/function-sheets', '/admin/follow-ups', '/admin/customers', '/admin/assistant', '/admin/messages', '/admin/quotes',
  '/admin/invoices', '/admin/payments', '/admin/accounting', '/admin/cancellations', '/admin/notification',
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
