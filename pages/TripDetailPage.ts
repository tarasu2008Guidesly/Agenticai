// Import Playwright types (Locator, Page) and the expect assertion library
import { type Locator, type Page, expect } from '@playwright/test';
// Import the shared helper that closes the cookie consent banner
import { dismissCookieBanner } from './helpers';

/**
 * POM: Single trip/rate detail — booking widget visible but NEVER submitted.
 * Interview talking point: assert affordances without side effects.
 */
// Declare and export the TripDetailPage page-object class
export class TripDetailPage {
  // The Playwright browser tab this page object drives
  readonly page: Page;
  // Locator for the trip's main H1 heading
  readonly heading: Locator;
  // Locator for the "Add to Cart" button (never clicked)
  readonly addToCart: Locator;
  // Locator for the "Book Date" date-picker button
  readonly bookDateControl: Locator;
  // Locator for the "Change Date" date-picker button
  readonly changeDateControl: Locator;
  // Locator for the guest-count plus button
  readonly guestPlus: Locator;
  // Locator for the guest-count minus button
  readonly guestMinus: Locator;

  // Constructor only builds locators; no browser actions happen here
  constructor(page: Page) {
    // Store the page for use in methods
    this.page = page;
    // First <h1> on the page (the trip title)
    this.heading = page.getByRole('heading', { level: 1 }).first();
    // Button whose name contains "add to cart"
    this.addToCart = page.getByRole('button', { name: /add to cart/i });
    // First button whose name contains "book date"
    this.bookDateControl = page.getByRole('button', { name: /book date/i }).first();
    // First button whose name contains "change date"
    this.changeDateControl = page.getByRole('button', { name: /change date/i }).first();
    // Button whose accessible name is exactly the plus sign
    this.guestPlus = page.getByRole('button', { name: '+' });
    // Button whose accessible name is exactly the minus sign (Unicode minus, not a hyphen)
    this.guestMinus = page.getByRole('button', { name: '−' });
  }

  // Open the Morning Dive trip detail page directly
  async gotoMorningDive() {
    // Navigate to the Morning Dive trip URL (relative to baseURL)
    await this.page.goto(
      // Full path of the Morning Dive trip page
      '/key-largo-scuba-diving-rates/key-largo-morning-dives-with-sea-dwellers',
    );
    // Close the cookie banner if it appears
    await dismissCookieBanner(this.page);
  }

  // Assert the trip detail page has loaded
  async expectLoaded() {
    // Trip heading must be visible
    await expect(this.heading).toBeVisible();
    // URL must be a child path of the rates listing
    await expect(this.page).toHaveURL(/key-largo-scuba-diving-rates\//);
  }

  /**
   * Read-only booking UI checks — do NOT click Add to Cart / checkout.
   * Soft asserts so one missing control does not hide others.
   */
  async expectBookingControlsVisible() {
    // Soft-check the Add to Cart button is visible
    await expect.soft(this.addToCart).toBeVisible();
    // Date picker may show "Book Date" and/or "Change Date" — build one locator matching either
    const dateOptions = this.page.getByRole('button', {
      // Regex matches either button label
      name: /(book date|change date)/i,
    });
    // Soft-check that at least the first date button is visible
    await expect.soft(dateOptions.first()).toBeVisible();
  }
}
