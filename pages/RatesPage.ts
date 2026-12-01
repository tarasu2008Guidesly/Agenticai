// Import Playwright types (Locator, Page) and the expect assertion library
import { type Locator, type Page, expect } from '@playwright/test';
// Import the shared helper that closes the cookie consent banner
import { dismissCookieBanner } from './helpers';

/**
 * POM: Trips & Rates listing — product cards / trip headings.
 */
// Declare and export the RatesPage page-object class
export class RatesPage {
  // The Playwright browser tab this page object drives
  readonly page: Page;
  // Locator for the page's main H1 heading
  readonly heading: Locator;
  // Locator matching every trip card link on the listing
  readonly tripCards: Locator;
  // Locator matching every "Learn More" link
  readonly learnMoreLinks: Locator;
  // Locator for the Morning Dive trip heading
  readonly morningDiveHeading: Locator;

  // Constructor only builds locators; no browser actions happen here
  constructor(page: Page) {
    // Store the page for use in methods
    this.page = page;
    // Find the <h1> whose name contains "Scuba Diving Key Largo Rates"
    this.heading = page.getByRole('heading', {
      // Only match level-1 headings
      level: 1,
      // Case-insensitive regex on the heading text
      name: /Scuba Diving Key Largo Rates/i,
    });
    // Trip cards link into /key-largo-scuba-diving-rates/<slug>; CSS attribute "contains" selector
    this.tripCards = page.locator('a[href*="/key-largo-scuba-diving-rates/"]');
    // All links whose name contains "learn more"
    this.learnMoreLinks = page.getByRole('link', { name: /learn more/i });
    // Mobile may render both h4 toggle + h2 card title — take first
    this.morningDiveHeading = page
      // Any heading containing the Morning Dive trip title
      .getByRole('heading', { name: /Two-Tank Key Largo Morning Dive/i })
      // Use the first match to avoid strict-mode errors
      .first();
  }

  // Open the rates listing directly by URL
  async goto() {
    // Navigate to the rates path (relative to baseURL)
    await this.page.goto('/key-largo-scuba-diving-rates');
    // Close the cookie banner if it appears
    await dismissCookieBanner(this.page);
  }

  // Assert the rates page has loaded
  async expectLoaded() {
    // Title must contain "Trip Prices" or "Scuba Diving"
    await expect(this.page).toHaveTitle(/Trip Prices|Scuba Diving/i);
    // Main heading must be visible
    await expect(this.heading).toBeVisible();
    // Soft: listing should show multiple trip entry points (soft = record failure but keep going)
    await expect.soft(this.tripCards.first()).toBeVisible();
    // Soft check that the Morning Dive heading is visible
    await expect.soft(this.morningDiveHeading).toBeVisible();
  }

  /** Opens the first "Learn More" trip card (read-only — no booking). */
  async openFirstTripDetail() {
    // Make sure no cookie banner is covering the link
    await dismissCookieBanner(this.page);
    // Prefer direct navigation if overlay still blocks (live-site resilience): read the link's href
    const href = await this.learnMoreLinks.first().getAttribute('href');
    // If the link has an href...
    if (href) {
      // ...navigate straight to it (avoids click interception problems)
      await this.page.goto(href);
    } else {
      // Otherwise force-click the link, skipping Playwright's actionability checks
      await this.learnMoreLinks.first().click({ force: true });
    }
  }
}
