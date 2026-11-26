import { test as base, expect, Locator, Page } from '@playwright/test';
import { runLangGraphHealer } from '../playwright-ai-agent/langgraph-healer';

function wrapLocatorWithLangGraph(page: Page, locator: Locator): Locator {
  return new Proxy(locator, {
    get(target, prop, receiver) {
      if (prop === 'click') {
        return async (options?: Parameters<Locator['click']>) => {
          try {
            return await target.click({ timeout: 4000, ...options });
          } catch (err) {
            const healed = await runLangGraphHealer(page, target.toString());
            if (!healed) throw err;
          }
        };
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

export const test = base.extend({
  page: async ({ page }, use) => {
    const origRole = page.getByRole.bind(page);
    const origText = page.getByText.bind(page);
    const origLoc = page.locator.bind(page);

    page.getByRole = ((...args: Parameters<Page['getByRole']>) =>
      wrapLocatorWithLangGraph(page, origRole(...args))) as Page['getByRole'];

    page.getByText = ((...args: Parameters<Page['getByText']>) =>
      wrapLocatorWithLangGraph(page, origText(...args))) as Page['getByText'];

    page.locator = ((...args: Parameters<Page['locator']>) =>
      wrapLocatorWithLangGraph(page, origLoc(...args))) as Page['locator'];

    await use(page);
  },
});

export { expect };
