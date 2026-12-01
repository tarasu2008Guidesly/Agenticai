import { test as base, expect, Locator } from '@playwright/test';
import { runLangGraphHealer } from './langgraph-healer';

export type HealFixtures = {
  healClick: (locator: Locator, timeout?: number) => Promise<void>;
  healVisible: (locator: Locator, options?: { soft?: boolean; timeout?: number }) => Promise<void>;
};

// 1. Self-healing click helper (triggers LangGraph + Groq only if standard click fails)
export async function healClick(locator: Locator, timeout = 4000): Promise<void> {
  try {
    await locator.click({ timeout });
  } catch (err) {
    const healed = await runLangGraphHealer(locator.page(), locator.toString(), 'click');
    if (!healed) throw err;
  }
}

// 2. Self-healing visibility helper (supports both hard and soft assertions)
export async function healVisible(
  locator: Locator,
  options: { soft?: boolean; timeout?: number } = {}
): Promise<void> {
  const { soft = false, timeout = 4000 } = options;
  try {
    if (soft) {
      await expect.soft(locator).toBeVisible({ timeout });
    } else {
      await expect(locator).toBeVisible({ timeout });
    }
  } catch (err) {
    const healed = await runLangGraphHealer(locator.page(), locator.toString(), 'assert');
    if (!healed) throw err;
  }
}

// 3. Export upgraded `test` fixture + native `expect` untouched
export const test = base.extend<HealFixtures>({
  healClick: async ({}, use) => {
    await use(healClick);
  },
  healVisible: async ({}, use) => {
    await use(healVisible);
  },
});

export { expect };


