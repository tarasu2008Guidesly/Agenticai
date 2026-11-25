import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';
import path from 'path';

// Load .env from root OR from the playwright-ai-agent subfolder
dotenv.config({ path: path.resolve(__dirname, '.env') });
dotenv.config({ path: path.resolve(__dirname, 'playwright-ai-agent', '.env') });

/**
 * Interview demo config for live Sea Dwellers site.
 * Allure reporter writes raw results to ./allure-results (generate HTML separately).
 */
export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // retries: process.env.CI ? 1 : 0,
    retries: 1,
  workers: process.env.CI ? 2 : undefined,
  timeout: 120000,
  expect: { timeout: 15_000 },

  reporter: [
    ['list'],
    ['html', { open: 'never' }],
    // Allure: attach screenshots/traces on failure via allure-playwright
    ['allure-playwright', { detail: true, suiteTitle: true, resultsDir: 'allure-results' }],
  ],

  use: {
    baseURL: 'https://www.seadwellers.com',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    //video: 'retain-on-failure',
    actionTimeout: 15_000,
    navigationTimeout: 45_000,
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'mobile-chrome',
      // Force Chromium (iPhone device presets default to WebKit)
      use: {
        ...devices['iPhone 13'],
        browserName: 'chromium',
        defaultBrowserType: 'chromium',
      },
    },
    // Optional browsers for interview demos — uncomment when needed:
    // { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    // { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
});
