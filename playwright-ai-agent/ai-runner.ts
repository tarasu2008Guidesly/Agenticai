import { Page, expect } from '@playwright/test';
import { generateText, tool, stepCountIs } from 'ai';
import { groq } from '@ai-sdk/groq';
import { z } from 'zod';
import { config } from 'dotenv';

config();

export async function runAiTest(page: Page, testSteps: string) {
  const tools = {
    openWebsite: tool({
      description: 'Opens a website URL',
      inputSchema: z.object({ url: z.url() }),
      execute: async ({ url }) => {
        console.log(`🌐 [Tool] Opening ${url}...`);
        await page.goto(url, { waitUntil: 'domcontentloaded' });
        return `Opened ${url}. Page title is "${await page.title()}".`;
      },
    }),

    clickElement: tool({
      description: 'Clicks a visible button or link by its exact text',
      inputSchema: z.object({ label: z.string() }),
      execute: async ({ label }) => {
        console.log(`🖱️ [Tool] Clicking "${label}"...`);
        try {
          // Escape regex metacharacters so labels like "View Trips (2026)" match literally
          const name = new RegExp(`^${label.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
          const target = page
            .getByRole('button', { name })
            .or(page.getByRole('link', { name }))
            .first();

          await target.waitFor({ state: 'visible', timeout: 5000 });
          await target.click();
          await page.waitForTimeout(1000);
          return `SUCCESS: Clicked "${label}". Current URL: ${page.url()}`;
        } catch {
          console.log(`⚠️ [Self-Analysis] "${label}" not found. Scanning page...`);
          return `FAILED: Could not find "${label}". Use getPageElements to inspect the page.`;
        }
      },
    }),

    getPageElements: tool({
      description: 'Lists all currently visible buttons and links on the page so you can find the exact element name',
      inputSchema: z.object({}),
      execute: async () => {
        const buttons = await page.getByRole('button').allInnerTexts();
        const links = await page.getByRole('link').allInnerTexts();
        return JSON.stringify({
          currentUrl: page.url(),
          visibleButtons: [...new Set(buttons.map((t) => t.trim()).filter(Boolean))].slice(0, 30),
          visibleLinks: [...new Set(links.map((t) => t.trim()).filter(Boolean))].slice(0, 40),
        });
      },
    }),
  };

  const result = await generateText({
    model: groq('qwen/qwen3.8-27b'),
    maxRetries: 5,
    tools,
    stopWhen: stepCountIs(8),
    onStepFinish: ({ toolCalls }) => {
      for (const call of toolCalls) {
        console.log(`🧠 [Groq Tool Call] ${call.toolName}(${JSON.stringify(call.input)})`);
      }
    },
    prompt: `${testSteps}\n\nEnd your final summary with either STATUS: PASSED or STATUS: FAILED.`,
  });

  console.log(`\n✅ [Final Test Summary]:\n${result.text}`);
  expect(result.text).toContain('STATUS: PASSED');
}
