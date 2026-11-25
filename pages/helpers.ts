import { type Page } from '@playwright/test';

/**
 * Dismiss cookie banner when present so clicks are not intercepted.
 * Safe no-op if the banner is already gone.
 */
export async function dismissCookieBanner(page: Page) {
  const accept = page.getByRole('button', { name: /^accept$/i });
  try {
    if (await accept.isVisible({ timeout: 2_000 })) {
      await accept.click({ timeout: 5_000 });
    }
  } catch {
    // Banner may be absent or already dismissed
  }
}
