// Import `test` and `expect` from the self-healing fixture
import { test, expect } from '../playwright-ai-agent/fixtures/ai-heal-fixture';
//import { HomePage } from '../pages/HomePage';

// Import page objects through the barrel file pages/index.ts
import { HomePage, RatesPage } from '../pages';

/**
 * Mobile smoke — project "mobile-chrome" uses iPhone 13 (~390x844).
 * Desktop chromium also runs this; viewport comes from the project.
 */
// Group mobile tests together
test.describe('Mobile viewport smoke', () => {
  // Test 1: the home hero renders on a phone-sized screen
  test('home hero readable on mobile project', async ({ page }, testInfo) => {
    // Run only in the mobile-chrome project; skip on desktop
    test.skip(testInfo.project.name !== 'mobile-chrome', 'iPhone / 390x844 project only');

    // Create the HomePage object
    const home = new HomePage(page);
    // Open the home page
    await home.goto();
    // Confirm title + heading
    await home.expectLoaded();

    // Read the current browser viewport size (width/height)
    const viewport = page.viewportSize();
    // Soft-check the width is phone-sized (≤ 430 px)
    expect.soft(viewport?.width).toBeLessThanOrEqual(430);
    // Soft-check the hero heading is visible on mobile
    await expect.soft(home.heading).toBeVisible();
  });

  // Test 2: the rates listing loads on a phone-sized screen
  test('rates listing loads on mobile project', async ({ page }, testInfo) => {
    // Run only in the mobile-chrome project
    test.skip(testInfo.project.name !== 'mobile-chrome', 'iPhone / 390x844 project only');

    // Create the RatesPage object
    const rates = new RatesPage(page);
    // Open the rates page by URL
    await rates.goto();
    // Assert it loaded (title, heading, cards)
    await rates.expectLoaded();
  });
});
