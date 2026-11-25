import { type Locator, type Page, expect } from '@playwright/test';
import { dismissCookieBanner } from './helpers';

/**
 * POM: Single trip/rate detail — booking widget visible but NEVER submitted.
 * Interview talking point: assert affordances without side effects.
 */
export class TripDetailPage {
  readonly page: Page;
  readonly heading: Locator;
  readonly addToCart: Locator;
  readonly bookDateControl: Locator;
  readonly changeDateControl: Locator;
  readonly guestPlus: Locator;
  readonly guestMinus: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole('heading', { level: 1 }).first();
    this.addToCart = page.getByRole('button', { name: /add to cart/i });
    this.bookDateControl = page.getByRole('button', { name: /book date/i }).first();
    this.changeDateControl = page.getByRole('button', { name: /change date/i }).first();
    this.guestPlus = page.getByRole('button', { name: '+' });
    this.guestMinus = page.getByRole('button', { name: '−' });
  }

  async gotoMorningDive() {
    await this.page.goto(
      '/key-largo-scuba-diving-rates/key-largo-morning-dives-with-sea-dwellers',
    );
    await dismissCookieBanner(this.page);
  }

  async expectLoaded() {
    await expect(this.heading).toBeVisible();
    await expect(this.page).toHaveURL(/key-largo-scuba-diving-rates\//);
  }

  /**
   * Read-only booking UI checks — do NOT click Add to Cart / checkout.
   * Soft asserts so one missing control does not hide others.
   */
  async expectBookingControlsVisible() {
    await expect.soft(this.addToCart).toBeVisible();
    // Date picker may show "Book Date" and/or "Change Date" — assert at least one
    const dateOptions = this.page.getByRole('button', {
      name: /(book date|change date)/i,
    });
    await expect.soft(dateOptions.first()).toBeVisible();
  }
}
