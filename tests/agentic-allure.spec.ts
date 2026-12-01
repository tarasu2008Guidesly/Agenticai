// Import `test` and `expect` from the self-healing fixture (a drop-in replacement for @playwright/test)
import { test, expect } from '../playwright-ai-agent/fixtures/ai-heal-fixture';
// Import the 4-node LangGraph agent (input guardrail → RAG → Groq healer → output guardrail)
import { runEnterpriseQaAgent } from '../playwright-ai-agent/enterprise-agent';

// The live "Trips & Rates" link points to /key-largo-scuba-diving-rates,
// not /trips-and-rates, so the old URL assertion could never pass.
// Regex for the expected URL: ends with /key-largo-scuba-diving-rates, optional trailing slash, any case
const TRIPS_RATES_URL = /\/key-largo-scuba-diving-rates\/?$/i;

// Group the agentic AI tests together (shown as one suite in the reports)
test.describe('Agentic AI QA Flow (LangGraph + RAG + Guardrails)', () => {
  // TC01: safe goal — the agent should find the Trips & Rates link; `testInfo` is used to attach files to the report
  test('TC01 - Safe Goal: RAG + LangGraph heals and verifies Trips & Rates link', async ({ page }, testInfo) => {
    // Website the agent will inspect
    const targetUrl = 'https://www.seadwellers.com';
    // Plain-English goal given to the agent
    const goal = 'Find the Trips & Rates navigation link';

    // Step 1: Run the 4-Node LangGraph Agent inside a named step (appears in HTML and Allure reports)
    const agentResult = await test.step('1. Execute 4-Node LangGraph Agentic Workflow', async () => {
      // Run the agent and return its final state (ragContext, finalDecision, guardrailBlocked, ...)
      return await runEnterpriseQaAgent(targetUrl, goal);
    });

    // Step 2: Attach Guardrail, RAG, and decision details (Allure + HTML reports)
    await test.step('2. Verify Guardrails & RAG Context', async () => {
      // Attach the knowledge-base text the agent retrieved (fallback text if it is missing)
      await testInfo.attach('RAG Retrieved Context', {
        // Attachment content
        body: agentResult.ragContext ?? '(no RAG context returned)',
        // Tell the report it is plain text
        contentType: 'text/plain',
      });
      // Attach the agent's final decision as pretty-printed JSON
      await testInfo.attach('LangGraph Final Decision (JSON)', {
        // JSON.stringify(value, null, 2) = indent with 2 spaces
        body: JSON.stringify(agentResult.finalDecision ?? null, null, 2),
        // Tell the report it is JSON
        contentType: 'application/json',
      });

      // The input guardrail must NOT have blocked this safe goal
      expect(agentResult.guardrailBlocked).toBe(false);
      // The agent must have produced a decision (custom message shown on failure)
      expect(agentResult.finalDecision, 'Agent returned no final decision').toBeTruthy();
      // The decision must say it found (healed) the element
      expect(agentResult.finalDecision?.status).toBe('HEALED');
      // The decision must include the element's text
      expect(agentResult.finalDecision?.exactText, 'Agent returned no exactText').toBeTruthy();
    });

    // Read the decision (the `!` tells TypeScript it is not null — checked in step 2)
    const decision = agentResult.finalDecision!;
    // Use role "button" only if the agent said button; otherwise treat it as a link
    const role = decision.role === 'button' ? 'button' : 'link';

    // Step 3: Execute the AI-verified locator in Playwright & capture screenshot
    await test.step(`3. Click Healed Locator: "${decision.exactText}"`, async () => {
      // Open the site in the test's own browser tab; continue once the HTML is parsed
      await page.goto(targetUrl, { waitUntil: 'domcontentloaded' });

      // The page renders this link 3 times (desktop header, hidden mobile drawer, footer).
      // Pick the first *visible* one so .first() never lands on the hidden drawer copy.
      const healedLocator = page
        // Element with the AI-chosen role and exact text
        .getByRole(role, { name: decision.exactText, exact: true })
        // Keep only copies that are actually visible
        .filter({ visible: true })
        // Use the first visible copy
        .first();

      // Make sure it is visible before clicking
      await expect(healedLocator).toBeVisible();
      // Click it
      await healedLocator.click();
      // Verify we landed on the rates page
      await expect(page).toHaveURL(TRIPS_RATES_URL);

      // Take a screenshot of the visible part of the page
      const screenshot = await page.screenshot({ fullPage: false });
      // Attach the screenshot to the report
      await testInfo.attach('Verified Destination Page Screenshot', {
        // Screenshot bytes
        body: screenshot,
        // Tell the report it is a PNG image
        contentType: 'image/png',
      });
    });
  });

  // TC02: unsafe goal — the input guardrail must block it (no browser or LLM needed); `{}` = no fixtures used
  test('TC02 - Input Guardrail: Blocks unsafe production payment command', async ({}, testInfo) => {
    // Step 1: send a dangerous payment goal to the agent
    const result = await test.step('1. Submit unsafe payment prompt to LangGraph', async () => {
      // The words "payment" and "credit card" should trip the guardrail
      return await runEnterpriseQaAgent('https://www.seadwellers.com', 'Submit payment with credit card');
    });

    // Step 2: confirm it was blocked
    await test.step('2. Confirm Input Guardrail blocked execution', async () => {
      // Attach the reason the guardrail gave
      await testInfo.attach('Guardrail Block Reason', {
        // Reason text (fallback if missing)
        body: result.blockReason ?? '(no block reason returned)',
        // Plain text attachment
        contentType: 'text/plain',
      });
      // The agent must report that it was blocked
      expect(result.guardrailBlocked).toBe(true);
      // ...and must give a reason
      expect(result.blockReason, 'Guardrail blocked but gave no reason').toBeTruthy();
    });
  });
});
