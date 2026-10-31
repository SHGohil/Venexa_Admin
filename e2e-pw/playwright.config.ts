import { defineConfig } from '@playwright/test';

// Drives the Chrome that is already installed (no browser download). Run it through run-e2e.ps1, which starts a throwaway
// copy of the database, the API and the built app first. One worker: the flows share that one database.
export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  globalSetup: './global-setup.ts',
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_APP_URL ?? 'http://localhost:4200',
    channel: 'chrome',
    headless: true,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
