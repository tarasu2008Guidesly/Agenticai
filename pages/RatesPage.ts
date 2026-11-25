import { type Locator, type Page, expect } from '@playwright/test';
import { dismissCookieBanner } from './helpers';

/**
 * POM: Trips & Rates listing — product cards / trip headings.
 */
export class RatesPage {
  readonly page: Page;
  readonly heading: Locator;
  readonly tripCards: Locator;
  readonly learnMoreLinks: Locator;
  readonly morningDiveHeading: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole('heading', {
      level: 1,
      name: /Scuba Diving Key Largo Rates/i,
    });
    // Trip cards link into /key-largo-scuba-diving-rates/<slug>
    this.tripCards = page.locator('a[href*="/key-largo-scuba-diving-rates/"]');
    this.learnMoreLinks = page.getByRole('link', { name: /learn more/i });
    // Mobile may render both h4 toggle + h2 card title — take first
    this.morningDiveHeading = page
      .getByRole('heading', { name: /Two-Tank Key Largo Morning Dive/i })
      .first();
  }

  async goto() {
    await this.page.goto('/key-largo-scuba-diving-rates');
    await dismissCookieBanner(this.page);
  }

  async expectLoaded() {
    await expect(this.page).toHaveTitle(/Trip Prices|Scuba Diving/i);
    await expect(this.heading).toBeVisible();
    // Soft: listing should show multiple trip entry points
    await expect.soft(this.tripCards.first()).toBeVisible();
    await expect.soft(this.morningDiveHeading).toBeVisible();
  }

  /** Opens the first "Learn More" trip card (read-only — no booking). */
  async openFirstTripDetail() {
    await dismissCookieBanner(this.page);
    // Prefer direct navigation if overlay still blocks (live-site resilience)
    const href = await this.learnMoreLinks.first().getAttribute('href');
    if (href) {
      await this.page.goto(href);
    } else {
      await this.learnMoreLinks.first().click({ force: true });
    }
  }
}
