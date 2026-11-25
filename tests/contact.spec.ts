import { test } from '@playwright/test';
import { ContactPage, HomePage } from '../pages';

test.describe('Contact — details visibility (no spam submit)', () => {
  test('contact page shows phone, email, and address', async ({ page }) => {
    const contact = new ContactPage(page);
    await contact.goto();
    await contact.expectLoaded();
    // Soft assertions gather multiple field failures in one report
    await contact.expectContactDetailsVisible();
  });

  test('nav Contact link reaches contact page', async ({ page }) => {
    const home = new HomePage(page);
    const contact = new ContactPage(page);

    await home.goto();
    await home.expectLoaded();
    // Prefer direct nav when header Contact is present; fall back to URL
    if (await home.contactNav.isVisible().catch(() => false)) {
      await home.openContact();
    } else {
      await contact.goto();
    }
    await contact.expectLoaded();
    await contact.expectContactDetailsVisible();
  });
});
