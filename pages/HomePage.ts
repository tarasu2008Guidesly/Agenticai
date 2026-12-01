// Import Playwright types (Locator, Page) and the expect assertion library
import { type Locator, type Page, expect } from '@playwright/test';
// Import the shared helper that closes the cookie consent banner
import { dismissCookieBanner } from './helpers';

/**
 * POM: Home page — hero + primary nav CTAs.
 * Prefer role/text locators over brittle CSS.
 */
// Declare and export the HomePage page-object class
export class HomePage {
  // The Playwright browser tab this page object drives
  readonly page: Page;
  // Locator for the main H1 heading on the home page
  readonly heading: Locator;
  // Locator for the "Trips & Rates" navigation link
  readonly tripsRatesNav: Locator;
  // Locator for the primary booking call-to-action
  readonly bookNowCta: Locator;
  // Locator for the Contact navigation link
  readonly contactNav: Locator;
  // Locator for the hero "View <year> Trips" button
  readonly viewTripsCta: Locator;

  // Constructor runs when a test does `new HomePage(page)`; it only builds locators (no browser actions yet)
  constructor(page: Page) {
    // Store the page so the methods below can use it
    this.page = page;
    // Find the level-1 heading whose text contains "Key Largo Scuba Diving" (case-insensitive)
    this.heading = page.getByRole('heading', {
      // Only match <h1> elements
      level: 1,
      // Regex match on the heading's accessible name
      name: /Key Largo Scuba Diving/i,
    });
    // Header nav uses both casing styles; match either
    // Find the first link whose name matches "trips & rates" with any spacing around the "&"
    this.tripsRatesNav = page.getByRole('link', { name: /trips\s*&\s*rates/i }).first();
    // Desktop often uses a link; mobile may render the booking CTA as a button
    this.bookNowCta = page
      // Match a link whose whole name is the booking CTA text
      .getByRole('link', { name: /^book now$/i })
      // ...or a button with the same name (whichever exists on this layout)
      .or(page.getByRole('button', { name: /^book now$/i }))
      // If several match, use the first one to avoid strict-mode errors
      .first();
    // Find the first link whose whole name is "contact"
    this.contactNav = page.getByRole('link', { name: /^contact$/i }).first();
    // Hero may expose this as a button (Guidesly-style site builder); matches e.g. "View 2026 Trips"
    this.viewTripsCta = page.getByRole('button', { name: /view\s+20\d{2}\s+trips/i }).first();
  }

  // Open the home page and clear the cookie banner
  async goto() {
    // Navigate to "/" — resolved against baseURL in playwright.config.ts
    await this.page.goto('/');
    // Close the cookie banner so it does not block later clicks
    await dismissCookieBanner(this.page);
  }

  // Assert that the home page has loaded correctly
  async expectLoaded() {
    // The browser tab title must contain "Sea Dwellers"
    await expect(this.page).toHaveTitle(/Sea Dwellers/i);
    // The main H1 heading must be visible on screen
    await expect(this.heading).toBeVisible();
  }

  // Click the Trips & Rates nav link to go to the rates listing
  async openTripsAndRates() {
    // Perform the click (Playwright auto-waits for the link to be clickable)
    await this.tripsRatesNav.click();
  }

  // Click the Contact nav link
  async openContact() {
    // Footer/nav both have Contact; first visible is fine
    await this.contactNav.click();
  }
}
