import { type Locator, type Page, expect } from '@playwright/test';
import { dismissCookieBanner } from './helpers';

/**
 * POM: Home page — hero + primary nav CTAs.
 * Prefer role/text locators over brittle CSS.
 */
export class HomePage {
  readonly page: Page;
  readonly heading: Locator;
  readonly tripsRatesNav: Locator;
  readonly bookNowCta: Locator;
  readonly contactNav: Locator;
  readonly viewTripsCta: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole('heading', {
      level: 1,
      name: /Key Largo Scuba Diving/i,
    });
    // Header nav uses both casing styles; match either
    this.tripsRatesNav = page.getByRole('link', { name: /trips\s*&\s*rates/i }).first();
    // Desktop often uses a link; mobile may render BOOK NOW as a button
    this.bookNowCta = page
      .getByRole('link', { name: /^book now$/i })
      .or(page.getByRole('button', { name: /^book now$/i }))
      .first();
    this.contactNav = page.getByRole('link', { name: /^contact$/i }).first();
    // Hero may expose this as a button (Guidesly-style site builder)
    this.viewTripsCta = page.getByRole('button', { name: /view\s+20\d{2}\s+trips/i }).first();
  }

  async goto() {
    await this.page.goto('/');
    await dismissCookieBanner(this.page);
  }

  async expectLoaded() {
    await expect(this.page).toHaveTitle(/Sea Dwellers/i);
    await expect(this.heading).toBeVisible();
  }

  async openTripsAndRates() {
    await this.tripsRatesNav.click();
  }

  async openContact() {
    // Footer/nav both have Contact; first visible is fine
    await this.contactNav.click();
  }
}
