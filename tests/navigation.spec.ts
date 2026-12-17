// Standard Playwright test runner — no AI fixture, so these cost nothing to run
import { test, expect } from '@playwright/test';
// Page object for the home page
import { HomePage } from '../pages';

/**
 * Link integrity.
 *
 * Collects the real hrefs from the live page at run time instead of hard-coding
 * URLs, so the suite keeps working when marketing moves a page. A dead nav link
 * is the single most common defect on a brochure site and nothing else catches it.
 */
test.describe('Navigation & link integrity', () => {
  // Test 1: every link in the header actually resolves
  test('every header navigation link resolves without a 4xx or 5xx', async ({ page, request }) => {
    // Page object for the home page
    const home = new HomePage(page);
    // Open the home page
    await home.goto();
    // Confirm the home page loaded before reading anything off it
    await home.expectLoaded();

    // Read every href inside the page header
    const hrefs = await page.locator('header a[href]').evaluateAll((anchors) =>
      // Pull the resolved absolute URL from each anchor
      anchors.map((a) => (a as HTMLAnchorElement).href)
    );

    // Keep only real http(s) links on this site: drop tel:, mailto:, # and javascript:
    const unique = [...new Set(hrefs)].filter(
      (h) => h.startsWith('http') && h.includes('seadwellers.com')
    );

    // A header with no links at all means the page did not render — fail loudly
    expect(unique.length, 'header should contain navigation links').toBeGreaterThan(3);

    // Collect the broken ones rather than stopping at the first, so one run lists them all
    const broken: string[] = [];
    // Check each unique link with a HEAD-style request (no browser, so it is fast)
    for (const url of unique) {
      // Ask the server for the page without rendering it
      const res = await request.get(url, { failOnStatusCode: false });
      // Anything from 400 up is a broken link
      if (res.status() >= 400) broken.push(`${res.status()} ${url}`);
    }

    // Report every broken link in one assertion message
    expect(broken, `broken header links:\n${broken.join('\n')}`).toEqual([]);
  });

  // Test 2: the footer gets the same treatment — footer links rot quietly
  test('every footer link resolves without a 4xx or 5xx', async ({ page, request }) => {
    // Page object for the home page
    const home = new HomePage(page);
    // Open the home page
    await home.goto();

    // Read every href inside the page footer
    const hrefs = await page.locator('footer a[href]').evaluateAll((anchors) =>
      // Pull the resolved absolute URL from each anchor
      anchors.map((a) => (a as HTMLAnchorElement).href)
    );

    // Keep only this site's http(s) links
    const unique = [...new Set(hrefs)].filter(
      (h) => h.startsWith('http') && h.includes('seadwellers.com')
    );

    // Collect the broken ones
    const broken: string[] = [];
    // Check each unique link
    for (const url of unique) {
      // Fetch without rendering
      const res = await request.get(url, { failOnStatusCode: false });
      // 400 and above is broken
      if (res.status() >= 400) broken.push(`${res.status()} ${url}`);
    }

    // Report them all at once
    expect(broken, `broken footer links:\n${broken.join('\n')}`).toEqual([]);
  });

  // Test 3: a URL that does not exist should not return a success status
  test('an unknown URL does not return 200', async ({ request }) => {
    // Ask for a path that cannot exist
    const res = await request.get('/this-page-does-not-exist-qa-check', { failOnStatusCode: false });
    // A soft-404 (page not found, but status 200) hides broken links from every crawler
    expect.soft(res.status(), 'unknown URLs should return 404, not 200').not.toBe(200);
  });
});
