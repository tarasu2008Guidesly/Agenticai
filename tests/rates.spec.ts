import { test, expect } from '../playwright-ai-agent/fixtures/ai-heal-fixture';
//import { HomePage } from '../pages/HomePage';

import { HomePage, RatesPage, TripDetailPage } from '../pages';

test.describe('Trips & Rates — listing & detail', () => {
  test('navigate from Home to Trips & Rates; trip cards visible', async ({
    page,
  }, testInfo) => {
    const home = new HomePage(page);
    const rates = new RatesPage(page);

    await home.goto();
    await home.expectLoaded();
    // Mobile header may hide Trips & Rates — fall back to direct URL
    if (testInfo.project.name === 'mobile-chrome') {
      await rates.goto();
    } else {
      await home.openTripsAndRates();
    }
    await rates.expectLoaded();

    // Soft: expect several trip deep-links on the listing
    const cardCount = await rates.tripCards.count();
    expect.soft(cardCount).toBeGreaterThan(3);
  });

  test('open morning dive trip detail; booking controls visible (no submit)', async ({
    page,
  }) => {
    const rates = new RatesPage(page);
    const trip = new TripDetailPage(page);

    await rates.goto();
    await rates.expectLoaded();
    await rates.openFirstTripDetail();

    await trip.expectLoaded();
    await expect(trip.heading).toContainText(/Morning Dive|Key Largo/i);
    // Read-only: assert Add to Cart / date picker — never click checkout
    await trip.expectBookingControlsVisible();
  });
});
