// Import the standard Playwright `test` function
import { test } from '@playwright/test';
// Import the AI runner that lets a Groq LLM drive the browser from plain-English steps
import { runAiTest } from '../playwright-ai-agent/ai-runner';

// Test 1: the AI agent clicks Trips & Rates and confirms the URL
test('TC01 - Trips & Rates Navigation', async ({ page }) => {
  // Hand the browser tab and plain-English instructions to the AI agent; it fails the test if the AI reports FAILED
  await runAiTest(
    // The Playwright tab the AI will control
    page,
    // Natural-language test steps for the AI
    'Go to https://seadwellers.com, click on "Trips & Rates" in the menu, and confirm the URL.'
  );
});

// Test 2: the AI agent clicks BOOK NOW, then Home
test('TC02 - Book Now Navigation', async ({ page }) => {
  // Run the AI agent with these instructions
  await runAiTest(
    // The Playwright tab the AI will control
    page,
    // Natural-language test steps, including what to do if BOOK NOW leaves the site
    'Go to https://seadwellers.com, click "BOOK NOW", then click "Home" in the menu (or report if BOOK NOW opens an external booking screen without a Home link).'
  );
});
