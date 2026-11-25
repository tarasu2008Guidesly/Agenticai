import { type Locator, type Page, expect } from '@playwright/test';
import { dismissCookieBanner } from './helpers';

/**
 * POM: Contact page — live site shows contact details (no spammy form submit).
 * Assert phone / email / address visibility only.
 */
export class ContactPage {
  readonly page: Page;
  readonly heading: Locator;
  readonly phone: Locator;
  readonly email: Locator;
  readonly address: Locator;
  readonly companyName: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole('heading', {
      level: 1,
      name: /Contact Sea Dwellers/i,
    });
    // Prefer text that matches the published contact block
    this.phone = page.getByText(/\(305\)\s*4511-3640/);
    this.email = page.getByText(/info@seadwellers\.com/i);
    this.address = page.getByText(/522 Caribbean Dr/i);
    this.companyName = page.getByText(/Sea Dwellers Dive Center/i).first();
  }

  async goto() {
    await this.page.goto('/contact-uus');
    await dismissCookieBanner(this.page);
  }

  async expectLoaded() {
    await expect(this.page).toHaveTitle(/Contact/i);
    await expect(this.heading).toBeVisible();
  }

  /** Soft assertions: all contact channels should appear together. */
  async expectContactDetailsVisible() {
    await expect.soft(this.companyName).toBeVisible();
    await expect.soft(this.phone).toBeVisible();
    await expect.soft(this.email).toBeVisible();
    await expect.soft(this.address).toBeVisible();
  }
}
