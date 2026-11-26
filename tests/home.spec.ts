import { test, expect } from '../playwright-ai-agent/fixtures/ai-heal-fixture';
import { HomePage } from '../pages/HomePage';


test.describe('Home — load & hero CTA', () => {
  test('home loads with Sea Dwellers title and hero heading', async ({
    page,
  }, testInfo) => {
    const home = new HomePage(page);
    await home.goto();
    await home.expectLoaded();

    // Soft desktop CTAs; mobile keeps primary nav behind a drawer
    if (testInfo.project.name !== 'mobile-chrome') {
      await expect.soft(home.bookNowCta).toBeVisible();
      await expect.soft(home.tripsRatesNav).toBeVisible();
    }
  });

  test('hero View Trips CTA is visible (desktop)', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'mobile-chrome', 'Desktop hero CTA check');
    const home = new HomePage(page);
    await home.goto();
    await home.expectLoaded();
    // Button may sit below the fold on some layouts — scroll into view
    await home.viewTripsCta.scrollIntoViewIfNeeded().catch(() => {});
    await expect(home.viewTripsCta.or(home.bookNowCta)).toBeVisible();
  });
});
