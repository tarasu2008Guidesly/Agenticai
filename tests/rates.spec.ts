// Import `test` and `expect` from the self-healing fixture
import { test, expect } from '../playwright-ai-agent/fixtures/ai-heal-fixture';
//import { HomePage } from '../pages/HomePage';

// Import the three page objects used here from the barrel file
import { HomePage, RatesPage, TripDetailPage } from '../pages';

// Group the Trips & Rates tests
test.describe('Trips & Rates — listing & detail', () => {
  // Test 1: navigate from Home to the rates listing and count trip cards
  test('navigate from Home to Trips & Rates; trip cards visible', async ({
    // Fresh browser tab for this test
    page,
  }, testInfo) => {
    // Page object for the home page
    const home = new HomePage(page);
    // Page object for the rates listing
    const rates = new RatesPage(page);

    // Open the home page
    await home.goto();
    // Confirm the home page loaded
    await home.expectLoaded();
    // Mobile header may hide Trips & Rates — fall back to direct URL
    if (testInfo.project.name === 'mobile-chrome') {
      // On mobile, go straight to the rates URL
      await rates.goto();
    } else {
      // On desktop, click the nav link like a real user
      await home.openTripsAndRates();
    }
    // Confirm the rates listing loaded
    await rates.expectLoaded();

    // Soft: expect several trip deep-links on the listing — count how many cards exist
    const cardCount = await rates.tripCards.count();
    // Soft-check there are more than 3 trip cards
    expect.soft(cardCount).toBeGreaterThan(3);
  });

  // Test 2: open a trip detail page and check booking controls without submitting anything
  test('open morning dive trip detail; booking controls visible (no submit)', async ({
    // Fresh browser tab
    page,
  }) => {
    // Page object for the rates listing
    const rates = new RatesPage(page);
    // Page object for the trip detail page
    const trip = new TripDetailPage(page);

    // Open the rates listing
    await rates.goto();
    // Confirm it loaded
    await rates.expectLoaded();
    // Open the first "Learn More" trip
    await rates.openFirstTripDetail();

    // Confirm the trip page loaded
    await trip.expectLoaded();
    // Trip heading should mention Morning Dive or Key Largo
    await expect(trip.heading).toContainText(/Morning Dive|Key Largo/i);
    // Read-only: assert Add to Cart / date picker — never click checkout
    await trip.expectBookingControlsVisible();
  });
});
