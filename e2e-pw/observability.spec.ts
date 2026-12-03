import { test, expect } from '@playwright/test';
import { API, signInQuick } from './helpers';

// Backlog T40: the app can read each response's trace id (the reference shown with a server error), the background jobs are healthy
// on a running server, and the dashboard says nothing about them while they are.

test('trace ids reach the app, and healthy jobs raise no alarm', async ({ page }) => {
  await signInQuick(page);
  await page.goto('/#/admin/dashboard');
  await page.waitForLoadState('networkidle');

  const trace = await page.evaluate(async api => {
    const token = JSON.parse(localStorage.getItem('user') ?? '{}').token;
    const r = await fetch(`${api}/Settings/business`, { headers: { Authorization: `Bearer ${token}` } });
    return r.headers.get('X-Trace-Id');
  }, API);
  expect(trace).toMatch(/^[0-9a-f]{32}$/);

  const jobs = await fetch(API.replace(/\/api$/, '') + '/health/jobs');
  expect(jobs.status).toBe(200);
  await expect(page.getByText('Background work is failing')).toHaveCount(0);
});
