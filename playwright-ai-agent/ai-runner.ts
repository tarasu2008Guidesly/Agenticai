// Import the Page type and the expect assertion library from Playwright
import { Page, expect } from '@playwright/test';
// Import from the Vercel AI SDK: generateText (call the LLM), tool (define a tool), stepCountIs (stop condition)
import { generateText, tool, stepCountIs } from 'ai';
// Import the Groq model provider for the AI SDK
import { groq } from '@ai-sdk/groq';
// Import Zod to describe each tool's input shape (the LLM must send data matching it)
import { z } from 'zod';
// Import dotenv's config function to load variables from a .env file
import { config } from 'dotenv';

// Load .env from the current working directory into process.env (e.g. GROQ_API_KEY)
config();

// Export the main function: an LLM reads `testSteps` and drives `page` using the tools below
export async function runAiTest(page: Page, testSteps: string) {
  // Object holding every tool the LLM is allowed to call
  const tools = {
    // Tool 1: open a URL
    openWebsite: tool({
      // Description the LLM reads to decide when to use this tool
      description: 'Opens a website URL',
      // The LLM must pass an object with a valid `url` string
      inputSchema: z.object({ url: z.url() }),
      // Code that runs when the LLM calls this tool
      execute: async ({ url }) => {
        // Log the action to the console
        console.log(`🌐 [Tool] Opening ${url}...`);
        // Navigate the browser; resolve once the HTML is parsed
        await page.goto(url, { waitUntil: 'domcontentloaded' });
        // Return a text result back to the LLM, including the page title
        return `Opened ${url}. Page title is "${await page.title()}".`;
      },
    }),

    // Tool 2: click a button or link by its visible text
    clickElement: tool({
      // Description for the LLM
      description: 'Clicks a visible button or link by its exact text',
      // The LLM must pass a `label` string
      inputSchema: z.object({ label: z.string() }),
      // Code that runs when the LLM calls this tool
      execute: async ({ label }) => {
        // Log which label we are clicking
        console.log(`🖱️ [Tool] Clicking "${label}"...`);
        // Catch failures so we can report them to the LLM instead of crashing
        try {
          // Escape regex metacharacters so labels like "View Trips (2026)" match literally; ^...$ = whole name, 'i' = ignore case
          const name = new RegExp(`^${label.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
          // Build one locator that matches a button OR a link with that name
          const target = page
            // Buttons with the exact name
            .getByRole('button', { name })
            // ...or links with the exact name
            .or(page.getByRole('link', { name }))
            // Use the first match
            .first();

          // Wait up to 5 seconds for the element to be visible
          await target.waitFor({ state: 'visible', timeout: 5000 });
          // Click it
          await target.click();
          // Give the page 1 second to react / navigate
          await page.waitForTimeout(1000);
          // Tell the LLM it worked and where we are now
          return `SUCCESS: Clicked "${label}". Current URL: ${page.url()}`;
        } catch {
          // Log that the element was not found
          console.log(`⚠️ [Self-Analysis] "${label}" not found. Scanning page...`);
          // Tell the LLM it failed and suggest inspecting the page
          return `FAILED: Could not find "${label}". Use getPageElements to inspect the page.`;
        }
      },
    }),

    // Tool 3: list visible buttons and links so the LLM can pick the right name
    getPageElements: tool({
      // Description for the LLM
      description: 'Lists all currently visible buttons and links on the page so you can find the exact element name',
      // No input needed
      inputSchema: z.object({}),
      // Code that runs when the LLM calls this tool
      execute: async () => {
        // Get the text of every button on the page
        const buttons = await page.getByRole('button').allInnerTexts();
        // Get the text of every link on the page
        const links = await page.getByRole('link').allInnerTexts();
        // Return a JSON string the LLM can read
        return JSON.stringify({
          // Current page URL
          currentUrl: page.url(),
          // Trim, drop empties, de-duplicate (Set), keep max 30 buttons
          visibleButtons: [...new Set(buttons.map((t) => t.trim()).filter(Boolean))].slice(0, 30),
          // Same for links, max 40
          visibleLinks: [...new Set(links.map((t) => t.trim()).filter(Boolean))].slice(0, 40),
        });
      },
    }),
  };

  // Start the agent loop: the LLM thinks, calls tools, reads results, repeats
  const result = await generateText({
    // Which Groq-hosted model to use
    model: groq('qwen/qwen3.8-27b'),
    // Retry the API call up to 5 times on network / rate-limit errors
    maxRetries: 5,
    // Give the LLM the tools defined above
    tools,
    // Stop after at most 15 LLM steps
    // WHY 15 (was 8): the agent used all 8 steps on clicks and never wrote its verdict
    stopWhen: stepCountIs(15),
    // Callback after each step: log every tool call the LLM made
    onStepFinish: ({ toolCalls }) => {
      // Loop through the tool calls in this step
      for (const call of toolCalls) {
        // Print the tool name and its JSON input
        console.log(`🧠 [Groq Tool Call] ${call.toolName}(${JSON.stringify(call.input)})`);
      }
    },
    // The instructions: the test steps plus a required PASSED/FAILED verdict
    // WHY the tool-call cap: it leaves steps for the summary, so a verdict is always written
    prompt: `${testSteps}\n\nUse at most 8 tool calls, then stop and write your summary. ` +
      `End your final summary with either STATUS: PASSED or STATUS: FAILED.`,
  });

  // Print the LLM's final written summary
  console.log(`\n✅ [Final Test Summary]:\n${result.text}`);
  // An empty answer means the agent ran out of steps: report it as inconclusive,
  // not as a product bug, so the failure message says what really happened
  expect(result.text.trim(), 'AI agent gave no verdict (ran out of steps)').not.toBe('');
  // Fail the Playwright test unless the LLM said STATUS: PASSED
  expect(result.text).toContain('STATUS: PASSED');
}
