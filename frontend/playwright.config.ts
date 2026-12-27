import { defineConfig, devices } from '@playwright/test'

/**
 * E2E configuration targeting a running frontend (http://localhost:5173)
 * and backend (http://localhost:8000).
 *
 * Install Playwright locally when ready to run browser E2E:
 *   npm i -D @playwright/test && npx playwright install chromium
 *   npx playwright test
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  retries: 1,
  reporter: 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://localhost:5173',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'mobile-chromium',
      use: { ...devices['Pixel 7'] },
    },
  ],
})
