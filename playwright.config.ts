import { defineConfig } from '@playwright/test';

// Shards can run side by side when each one gets its own port.
const baseURL = 'http://127.0.0.1:' + (process.env['E2E_PORT'] ?? '8766');
export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.pw.ts',
  workers: 1,
  use: { baseURL, locale: 'en-GB', actionTimeout: 10_000, trace: 'retain-on-failure' },
  webServer: {
    command: 'python e2e/server.py',
    url: baseURL + '/api/join/auth/session/',
    reuseExistingServer: false,
  },
});
