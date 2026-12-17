// Standard Playwright test runner — no AI fixture needed for these checks
import { test, expect } from '@playwright/test';
// Page object for the home page
import { HomePage } from '../pages';

/**
 * Content health.
 *
 * The checks a QA lead runs on every release that nobody writes test cases for:
 * images that fail to load, missing alt text, missing SEO tags, and JavaScript
 * errors in the console. Each one is invisible in a screenshot review.
 */
test.describe('Content health — home page', () => {
  // Test 1: no image on the page is broken
  test('no broken images', async ({ page }) => {
    // Page object for the home page
    const home = new HomePage(page);
    // Open the home page
    await home.goto();
    // Confirm it loaded
    await home.expectLoaded();

    // Let lazy-loaded images below the fold start fetching
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    // Give the network a moment to settle after the scroll
    await page.waitForLoadState('networkidle').catch(() => {});

    // A browser reports naturalWidth === 0 for an image that failed to load
    const broken = await page.locator('img').evaluateAll((imgs) =>
      imgs
        // Only look at images the browser has finished trying to load
        .filter((i) => (i as HTMLImageElement).complete && (i as HTMLImageElement).naturalWidth === 0)
        // Report the src so the failure message says which image
        .map((i) => (i as HTMLImageElement).src || '(no src)')
    );

    // List every broken image in one message
    expect(broken, `images that failed to load:\n${broken.join('\n')}`).toEqual([]);
  });

  // Test 2: images carry alt text (accessibility, and it is a legal requirement in many markets)
  test('images have alt text', async ({ page }) => {
    // Page object for the home page
    const home = new HomePage(page);
    // Open the home page
    await home.goto();

    // Find images with no alt attribute at all — an empty alt="" is valid for decorative images
    const missing = await page.locator('img:not([alt])').evaluateAll((imgs) =>
      imgs.map((i) => (i as HTMLImageElement).src || '(no src)')
    );

    // Soft assertion: report it without failing the pipeline over a decorative image
    expect.soft(missing, `images missing an alt attribute:\n${missing.join('\n')}`).toEqual([]);
  });

  // Test 3: the SEO basics a marketing page cannot ship without
  test('page has a title, meta description and exactly one h1', async ({ page }) => {
    // Page object for the home page
    const home = new HomePage(page);
    // Open the home page
    await home.goto();

    // The tab title must not be empty or a placeholder
    await expect(page).toHaveTitle(/.{10,}/);

    // Read the meta description's content attribute
    const description = await page.locator('meta[name="description"]').getAttribute('content');
    // It must exist and say something
    expect(description?.length ?? 0, 'meta description should be present').toBeGreaterThan(20);

    // Count the level-1 headings — more than one confuses screen readers and search engines
    const h1Count = await page.locator('h1').count();
    // Soft-check there is exactly one
    expect.soft(h1Count, 'page should have exactly one h1').toBe(1);
  });

  // Test 4: nothing throws in the browser console while the page loads
  test('no uncaught JavaScript errors on load', async ({ page }) => {
    // Collect errors as they happen
    const errors: string[] = [];
    // Uncaught exceptions surface as a pageerror event
    page.on('pageerror', (err) => errors.push(err.message));
    // console.error calls surface as a console event with type "error"
    page.on('console', (msg) => {
      // Ignore everything that is not an error-level message
      if (msg.type() === 'error') errors.push(msg.text());
    });

    // Page object for the home page
    const home = new HomePage(page);
    // Open the home page — listeners above are already attached
    await home.goto();
    // Confirm it loaded
    await home.expectLoaded();

    // Third-party scripts (analytics, chat widgets, cookie banners) log noise the site cannot fix
    const ours = errors.filter(
      (e) => !/google|gtag|facebook|hotjar|analytics|recaptcha|doubleclick|favicon/i.test(e)
    );

    // Soft assertion: console noise is worth seeing, not worth blocking a release over
    expect.soft(ours, `console errors on load:\n${ours.join('\n')}`).toEqual([]);
  });
});
