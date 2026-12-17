// Import Playwright types (Locator, Page) and the expect assertion library
import { type Locator, type Page, expect } from '@playwright/test';
// Import the shared helper that closes the cookie consent banner
import { dismissCookieBanner } from './helpers';

/**
 * POM: Contact page — the dive centre's phone, WhatsApp, email and address.
 * There is no contact form on this page, so everything here is read-only.
 */
// Declare and export the ContactPage page-object class
export class ContactPage {
  // The Playwright browser tab this page object drives
  readonly page: Page;
  // Locator for every link that dials a phone number (href starts with tel:)
  readonly phoneLinks: Locator;
  // Locator for every link that opens an email client (href starts with mailto:)
  readonly emailLinks: Locator;

  // Constructor runs when a test does `new ContactPage(page)`; it only builds locators
  constructor(page: Page) {
    // Store the page so the methods below can use it
    this.page = page;
    // Match any anchor whose href begins with "tel:" — how a phone link is written in HTML
    this.phoneLinks = page.locator('a[href^="tel:"]');
    // Match any anchor whose href begins with "mailto:" — how an email link is written in HTML
    this.emailLinks = page.locator('a[href^="mailto:"]');
  }

  // Open the contact page directly and clear the cookie banner
  async goto() {
    // Navigate to the contact URL — resolved against baseURL in playwright.config.ts
    await this.page.goto('/contact-us');
    // Close the cookie banner so it does not block later clicks
    await dismissCookieBanner(this.page);
  }

  // Assert that the contact page has loaded
  async expectLoaded() {
    // The browser tab title must still identify the dive centre
    await expect(this.page).toHaveTitle(/Sea Dwellers/i);
  }
}
