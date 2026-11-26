import { test as base, expect as baseExpect, Locator, Page } from '@playwright/test';
import { runLangGraphHealer } from '../playwright-ai-agent/langgraph-healer';

function wrapLocatorWithLangGraph(page: Page, locator: Locator): Locator {
  return new Proxy(locator, {
    get(target, prop, receiver) {
      if (prop === 'click') {
        return async (options?: Parameters<Locator['click']>) => {
          try {
            return await target.click({ timeout: 4000, ...options });
          } catch (err) {
            const healed = await runLangGraphHealer(page, target.toString(), 'click');
            if (!healed) throw err;
          }
        };
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

// Helper to wrap `expect(locator)` and `expect.soft(locator)` so `.toBeVisible()` self-heals
function wrapExpectFn(expectFn: typeof baseExpect) {
  return new Proxy(expectFn, {
    apply(target, thisArg, argArray: [Locator]) {
      const actual = argArray[0];
      const assertion = Reflect.apply(target, thisArg, argArray);

      if (actual && typeof (actual as Locator).page === 'function') {
        const visibleAssertion = assertion as typeof assertion & {
          toBeVisible: (options?: { timeout?: number }) => Promise<void>;
        };
        const origToBeVisible = visibleAssertion.toBeVisible.bind(assertion);
        visibleAssertion.toBeVisible = async (options?: { timeout?: number }) => {
          try {
            return await origToBeVisible({ timeout: 4000, ...options });
          } catch (err) {
            const healed = await runLangGraphHealer(actual.page(), actual.toString(), 'assert');
            if (!healed) throw err;
          }
        };
      }
      return assertion;
    },
  });
}

export const expect = Object.assign(wrapExpectFn(baseExpect), {
  soft: wrapExpectFn(baseExpect.soft),
});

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
