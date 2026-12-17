// Standard Playwright test runner
import { test, expect } from '@playwright/test';
// Page object for the contact page
import { ContactPage } from '../pages';

/**
 * Contact details.
 *
 * This page has no form — it exists to hand a diver a phone number. A wrong or
 * unclickable number is lost revenue, so the details themselves are the test.
 */
test.describe('Contact page', () => {
  // Test 1: the details a customer needs are actually on the page
  test('shows phone, email and boarding address', async ({ page }) => {
    // Page object for the contact page
    const contact = new ContactPage(page);
    // Open the contact page
    await contact.goto();
    // Confirm it loaded
    await contact.expectLoaded();

    // Read the whole page's text once, so each check below is a cheap string match
    const body = await page.locator('body').innerText();

    // The main phone number must appear, with any separator style
    expect(body, 'main phone number should be on the page').toMatch(/\(?305\)?[\s.-]?451[\s.-]?3640/);
    // The booking address must appear
    expect(body, 'boarding address should be on the page').toMatch(/522\s+Caribbean\s+Dr/i);
    // The town and state must appear
    expect(body, 'city and state should be on the page').toMatch(/Key\s+Largo,?\s+FL/i);
  });

  // Test 2: the phone and email are clickable, not just printed
  test('phone and email are clickable links', async ({ page }) => {
    // Page object for the contact page
    const contact = new ContactPage(page);
    // Open the contact page
    await contact.goto();

    // At least one tel: link must exist — on a phone, tapping it should dial
    expect(await contact.phoneLinks.count(), 'page should have a tel: link').toBeGreaterThan(0);
    // At least one mailto: link must exist
    expect(await contact.emailLinks.count(), 'page should have a mailto: link').toBeGreaterThan(0);

    // Read the first email link's destination
    const mailto = await contact.emailLinks.first().getAttribute('href');
    // It must point at the dive centre's own domain, not a stale agency address
    expect(mailto, 'email link should use the seadwellers.com domain').toMatch(/@seadwellers\.com/i);
  });
});
