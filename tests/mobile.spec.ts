import { test, expect } from '../playwright-ai-agent/fixtures/ai-heal-fixture';
//import { HomePage } from '../pages/HomePage';

import { HomePage, RatesPage } from '../pages';

/**
 * Mobile smoke — project "mobile-chrome" uses iPhone 13 (~390x844).
 * Desktop chromium also runs this; viewport comes from the project.
 */
test.describe('Mobile viewport smoke', () => {
  test('home hero readable on mobile project', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-chrome', 'iPhone / 390x844 project only');

    const home = new HomePage(page);
    await home.goto();
    await home.expectLoaded();

    const viewport = page.viewportSize();
    expect.soft(viewport?.width).toBeLessThanOrEqual(430);
    await expect.soft(home.heading).toBeVisible();
  });

  test('rates listing loads on mobile project', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-chrome', 'iPhone / 390x844 project only');

    const rates = new RatesPage(page);
    await rates.goto();
    await rates.expectLoaded();
  });
});
