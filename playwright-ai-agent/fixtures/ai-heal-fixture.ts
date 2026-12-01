// Import Playwright's base `test`, `expect`, and the Locator type
import { test as base, expect, Locator } from '@playwright/test';
// Import the LangGraph healer that asks the LLM for a replacement locator
import { runLangGraphHealer } from './langgraph-healer';

// TypeScript type describing the two extra fixtures this file adds to `test`
export type HealFixtures = {
  // healClick(locator, timeout?) — click with AI fallback
  healClick: (locator: Locator, timeout?: number) => Promise<void>;
  // healVisible(locator, options?) — visibility check with AI fallback
  healVisible: (locator: Locator, options?: { soft?: boolean; timeout?: number }) => Promise<void>;
};

// 1. Self-healing click helper (triggers LangGraph + Groq only if standard click fails)
export async function healClick(locator: Locator, timeout = 4000): Promise<void> {
  // Try the normal Playwright click first
  try {
    // Click, waiting at most `timeout` ms (default 4 s)
    await locator.click({ timeout });
  } catch (err) {
    // Normal click failed — ask the AI healer to find and click a replacement
    const healed = await runLangGraphHealer(locator.page(), locator.toString(), 'click');
    // If the AI could not heal it either, re-throw the original error so the test fails
    if (!healed) throw err;
  }
}

// 2. Self-healing visibility helper (supports both hard and soft assertions)
export async function healVisible(
  // Element that should be visible
  locator: Locator,
  // Optional settings; defaults to {}
  options: { soft?: boolean; timeout?: number } = {}
): Promise<void> {
  // Read options with defaults: hard assertion, 4-second timeout
  const { soft = false, timeout = 4000 } = options;
  // Try the normal assertion first
  try {
    // If soft mode was requested...
    if (soft) {
      // ...use a soft assertion (records failure but the test continues)
      await expect.soft(locator).toBeVisible({ timeout });
    } else {
      // ...otherwise a normal hard assertion
      await expect(locator).toBeVisible({ timeout });
    }
  } catch (err) {
    // Assertion failed — ask the AI healer to find the matching visible text
    const healed = await runLangGraphHealer(locator.page(), locator.toString(), 'assert');
    // If the AI could not heal it, re-throw the original error
    if (!healed) throw err;
  }
}

// 3. Export upgraded `test` fixture + native `expect` untouched
export const test = base.extend<HealFixtures>({
  // Register `healClick` as a fixture tests can request: async ({ page, healClick }) => ...
  healClick: async ({}, use) => {
    // Provide the healClick function to the test
    await use(healClick);
  },
  // Register `healVisible` as a fixture
  healVisible: async ({}, use) => {
    // Provide the healVisible function to the test
    await use(healVisible);
  },
});

// Re-export Playwright's normal expect so specs can import both from this file
export { expect };
