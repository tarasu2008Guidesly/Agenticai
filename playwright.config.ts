// Import defineConfig (typed config helper) and devices (ready-made browser/phone presets)
import { defineConfig, devices } from '@playwright/test';
// Import dotenv to read secrets like GROQ_API_KEY from .env files
import dotenv from 'dotenv';
// Import Node's path module to build absolute file paths
import path from 'path';

// Load .env from the project root ...
dotenv.config({ path: path.resolve(__dirname, '.env') });
// ... and from the playwright-ai-agent subfolder
dotenv.config({ path: path.resolve(__dirname, 'playwright-ai-agent', '.env') });

/**
 * Interview demo config for live Sea Dwellers site.
 * Allure reporter writes raw results to ./allure-results (generate HTML separately).
 */
// Export the Playwright configuration
export default defineConfig({
  // Folder where Playwright looks for *.spec.ts files
  testDir: './tests',
  // Run tests inside each file in parallel too (not just separate files)
  fullyParallel: true,
  // On CI, fail the run if someone left a `test.only` in the code
  forbidOnly: !!process.env.CI,
  // retries: process.env.CI ? 1 : 0,
  // Retry each failed test once (helps with a flaky live website)
  retries: 1,
  // 2 parallel workers on CI; on your PC Playwright picks a number automatically
  workers: process.env.CI ? 2 : undefined,
  // Max time for one test: 120 seconds (AI tests can be slow)
  timeout: 120000,
  // Max time each expect(...) waits before failing: 15 seconds
  expect: { timeout: 15_000 },

  // Where results are reported
  reporter: [
    // Print one line per test in the terminal
    ['list'],
    // Build the HTML report in playwright-report/ but don't open it automatically
    ['html', { open: 'never' }],
    // Allure: attach screenshots/traces on failure via allure-playwright; raw results go to allure-results/
    ['allure-playwright', { detail: true, suiteTitle: true, resultsDir: 'allure-results' }],
    // Machine-readable results. Needed by tools/triage.mjs (and any other
    // analysis tool) — the html report is for people, not scripts.
    ['json', { outputFile: 'test-results/results.json' }],
    ['junit', { outputFile: 'test-results/junit.xml' }],
  ],

  // Default settings applied to every test
  use: {
    // page.goto('/') resolves to this site
    baseURL: 'https://www.seadwellers.com',
    // Record a trace (timeline, DOM, network) only when a test is retried
    trace: 'on-first-retry',
    // Take a screenshot only when a test fails
    screenshot: 'only-on-failure',
    //video: 'retain-on-failure',
    // Max time for a single action like click/fill: 15 seconds
    actionTimeout: 15_000,
    // Max time for page.goto to finish: 45 seconds
    navigationTimeout: 45_000,
  },

  // Each project runs the whole suite with different browser settings
  projects: [
    {
      // Project 1: desktop Chrome
      name: 'chromium',
      // Use the Desktop Chrome preset (viewport, user agent, etc.)
      use: { ...devices['Desktop Chrome'] },
    },
    {
      // Project 2: iPhone-sized screen
      name: 'mobile-chrome',
      // Force Chromium (iPhone device presets default to WebKit)
      use: {
        // Start from the iPhone 13 preset (390x844 screen, touch, mobile UA)
        ...devices['iPhone 13'],
        // Run it in Chromium instead of WebKit
        browserName: 'chromium',
        // Also set the default browser type to Chromium
        defaultBrowserType: 'chromium',
      },
    },
    // Optional browsers for interview demos — uncomment when needed:
    // { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    // { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
});
