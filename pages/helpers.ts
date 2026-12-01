// Import only the Page *type* from Playwright (used for type-checking, removed at runtime)
import { type Page } from '@playwright/test';

/**
 * Dismiss cookie banner when present so clicks are not intercepted.
 * Safe no-op if the banner is already gone.
 */
// Export an async helper that any page object or test can call with the current browser page
export async function dismissCookieBanner(page: Page) {
  // Build a locator for a button whose accessible name is exactly "Accept" (case-insensitive)
  const accept = page.getByRole('button', { name: /^accept$/i });
  // Wrap in try/catch so a missing banner never fails the test
  try {
    // Check (for up to 2 seconds) whether the Accept button is currently visible
    if (await accept.isVisible({ timeout: 2_000 })) {
      // If visible, click it (wait up to 5 seconds for it to be clickable)
      await accept.click({ timeout: 5_000 });
    }
  } catch {
    // Banner may be absent or already dismissed — ignore the error on purpose
  }
}
