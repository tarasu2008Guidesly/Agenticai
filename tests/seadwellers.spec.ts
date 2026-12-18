// Import the standard Playwright `test` function
import { test } from '@playwright/test';
// Import the AI runner that lets a Groq LLM drive the browser from plain-English steps
import { runAiTest } from '../playwright-ai-agent/ai-runner';

// Test 1: the AI agent opens the trips page and confirms the URL
// (Dec 2026: the site redesign removed the "Trips & Rates" menu; trips now live under "Book a Dive")
test('TC01 - Book a Dive Navigation', async ({ page }) => {
  // Hand the browser tab and plain-English instructions to the AI agent; it fails the test if the AI reports FAILED
  await runAiTest(
    // The Playwright tab the AI will control
    page,
    // Natural-language test steps for the AI
    'Go to https://seadwellers.com, click "Book a Dive" in the menu (or "See trips"), ' +
      'and confirm the URL contains /pages/book-a-dive.'
  );
});

// Test 2: the AI agent clicks BOOK NOW, then Home
test('TC02 - Book Now Navigation', async ({ page }) => {
  // Run the AI agent with these instructions
  await runAiTest(
    // The Playwright tab the AI will control
    page,
    // Natural-language test steps, including what to do if BOOK NOW leaves the site
    'Go to https://seadwellers.com, click "Book now", and confirm a booking page or booking ' +
      'screen opens. Do not fill in or submit any booking form.'
  );
});
