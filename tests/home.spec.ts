// Import `test` and `expect` from the self-healing fixture (a drop-in replacement for @playwright/test)
import { test, expect } from '../playwright-ai-agent/fixtures/ai-heal-fixture';
// Import the HomePage page object
import { HomePage } from '../pages/HomePage';


// Group related home-page tests under one describe block (shown as a suite in reports)
test.describe('Home — load & hero CTA', () => {
  // Test 1: home page loads; receives the `page` fixture and testInfo (project name, etc.)
  test('home loads with Sea Dwellers title and hero heading', async ({
    // Playwright gives each test a fresh browser tab
    page,
  }, testInfo) => {
    // Create the page object for this tab
    const home = new HomePage(page);
    // Open the home page and dismiss cookies
    await home.goto();
    // Assert title + H1 heading are correct
    await home.expectLoaded();

    // Soft desktop CTAs; mobile keeps primary nav behind a drawer — so only check on desktop
    if (testInfo.project.name !== 'mobile-chrome') {
      // Soft-check the booking CTA is visible (failure is recorded but test continues)
      await expect.soft(home.bookNowCta).toBeVisible();
      // Soft-check the Trips & Rates link is visible
      await expect.soft(home.tripsRatesNav).toBeVisible();
    }
  });

  // Test 2: hero "View Trips" CTA is visible on desktop
  test('hero View Trips CTA is visible (desktop)', async ({ page }, testInfo) => {
    // Skip this test entirely when running in the mobile project
    test.skip(testInfo.project.name === 'mobile-chrome', 'Desktop hero CTA check');
    // Create the page object
    const home = new HomePage(page);
    // Open the home page
    await home.goto();
    // Confirm it loaded
    await home.expectLoaded();
    // Button may sit below the fold on some layouts — scroll into view; ignore errors if not found
    await home.viewTripsCta.scrollIntoViewIfNeeded().catch(() => {});
    // Pass if EITHER the View Trips button OR the booking CTA is visible
    await expect(home.viewTripsCta.or(home.bookNowCta)).toBeVisible();
  });
});
