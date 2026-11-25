import { generateText, tool, stepCountIs } from 'ai';
import { google } from '@ai-sdk/google';
import { chromium } from 'playwright';
import { z } from 'zod';
import { config } from 'dotenv';

config();

async function runSearchBarAgent() {
  // 1. Launch real Google Chrome (use channel: 'chrome' for installed Chrome, or remove it for Chromium)
  console.log('🚀 Launching Chrome browser...');
  const browser = await chromium.launch({ 
    channel: 'chrome', 
    headless: false 
  });
  const page = await browser.newPage();

  // 2. Define the "Tools" the AI Agent is allowed to use
  const tools = {
    openWebsite: tool({
      description: 'Opens a website URL in the Chrome browser',
      inputSchema: z.object({
        url: z.string().url().describe('The full URL to open, e.g., https://playwright.dev'),
      }),
      execute: async ({ url }) => {
        console.log(`🤖 [Agent Action] Navigating to: ${url}`);
        await page.goto(url, { waitUntil: 'domcontentloaded' });
        return `Opened ${url}. Page title is "${await page.title()}".`;
      },
    }),

    inspectSearchElements: tool({
      description: 'Scans the current web page for search inputs, search boxes, or search buttons and returns their Playwright locator details',
      inputSchema: z.object({}), // No input needed from the AI
      execute: async () => {
        console.log('🤖 [Agent Action] Inspecting page for search bar locators...');
        
        // Look for standard search roles or search inputs on the live page
        const searchLocator = page.getByRole('searchbox')
          .or(page.getByRole('button', { name: /search/i }))
          .or(page.getByPlaceholder(/search/i))
          .first();

        const isVisible = await searchLocator.isVisible();
        if (!isVisible) {
          return 'No visible search bar or search button found on this page.';
        }

        // Extract attributes so the AI can tell us the exact Playwright locator
        const tagName = await searchLocator.evaluate((el) => el.tagName.toLowerCase());
        const role = await searchLocator.getAttribute('role') || (tagName === 'button' ? 'button' : 'searchbox');
        const ariaLabel = await searchLocator.getAttribute('aria-label');
        const placeholder = await searchLocator.getAttribute('placeholder');

        return JSON.stringify({
          found: true,
          tagName,
          role,
          ariaLabel,
          placeholder,
        });
      },
    }),
  };

  // 3. Start the Agentic Loop with a plain-English goal
  console.log('🧠 Starting AI Agent...\n');
  const result = await generateText({
    model: google('gemini-3.8-flash'),
     maxRetries: 5, // <-- Gives Google's server more time to respond
    tools,
    stopWhen: stepCountIs(5), // Allows the AI to take up to 5 autonomous steps
    prompt: `
      Open https://playwright.dev in Chrome, inspect the page to find the search bar, 
      and tell me the exact recommended Playwright locator (like getByRole or getByPlaceholder) I should use in my test script.
    `,
  });

  // 4. Print the AI's final answer and close the browser
  console.log('\n✅ --- Final Agent Report ---');
  console.log(result.text);

  await browser.close();
}

runSearchBarAgent();
