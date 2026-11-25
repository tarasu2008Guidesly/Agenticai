import { test } from '@playwright/test';
import { runAiTest } from '../playwright-ai-agent/ai-runner';

test('TC01 - Trips & Rates Navigation', async ({ page }) => {
  await runAiTest(
    page,
    'Go to https://seadwellers.com, click on "Trips & Rates" in the menu, and confirm the URL.'
  );
});

test('TC02 - Book Now Navigation', async ({ page }) => {
  await runAiTest(
    page,
    'Go to https://seadwellers.com, click "BOOK NOW", then click "Home" in the menu (or report if BOOK NOW opens an external booking screen without a Home link).'
  );
});
