import { Page } from '@playwright/test';
import { StateGraph, Annotation, START, END } from '@langchain/langgraph';
import { generateText } from 'ai';
import { groq } from '@ai-sdk/groq';
import fs from 'fs';

const HealGraphState = Annotation.Root({
  mode: Annotation<'click' | 'assert'>,
  failedSelector: Annotation<string>,
  pageUrl: Annotation<string>,
  visibleButtons: Annotation<string[]>,
  visibleLinks: Annotation<string[]>,
  pageTextSnippet: Annotation<string>,
  isOutage: Annotation<boolean>,
  healedText: Annotation<string>,
  healedRole: Annotation<'button' | 'link' | 'text'>,
  verified: Annotation<boolean>,
  attempts: Annotation<number>,
});

export async function runLangGraphHealer(
  page: Page,
  failedSelectorInfo: string,
  mode: 'click' | 'assert' = 'click'
): Promise<boolean> {
  // Capture live DOM snapshot once before entering the graph
  const rawButtons = await page.getByRole('button').allInnerTexts();
  const rawLinks = await page.getByRole('link').allInnerTexts();
  const visibleButtons = [...new Set(rawButtons.map((t) => t.trim()).filter(Boolean))];
  const visibleLinks = [...new Set(rawLinks.map((t) => t.trim()).filter(Boolean))];
  const rawBodyText = await page.locator('body').innerText();
  const pageTextSnippet = rawBodyText.replace(/\s+/g, ' ').slice(0, 3500);

  // NODE 1: Triage Agent (Checks if Production is down vs. UI text/locator changed)
  async function triageNode(state: typeof HealGraphState.State) {
    console.log(`🕵️ [LangGraph Node 1: Triage] Analyzing ${state.mode} failure: ${state.failedSelector}`);
    const { text } = await generateText({
      model: groq('openai/gpt-oss-120b'),
      prompt: `
        A Playwright ${state.mode} failed on: ${state.failedSelector}.
        Current URL: ${state.pageUrl}
        Visible Buttons: ${JSON.stringify(state.visibleButtons.slice(0, 20))}
        Visible Links: ${JSON.stringify(state.visibleLinks.slice(0, 25))}

        If the page is blank, crashed, or showing a 404/500 error, reply ONLY: OUTAGE
        Otherwise, reply ONLY: RENAMED
      `,
    });

    return { isOutage: text.trim().toUpperCase().includes('OUTAGE') };
  }

  // NODE 2: Locator Healer Agent (Finds the replacement button, link, or visible page text)
  async function healLocatorNode(state: typeof HealGraphState.State) {
    const attemptNum = state.attempts + 1;
    console.log(`🧠 [LangGraph Node 2: Heal] Attempt #${attemptNum} finding replacement...`);

    const prompt =
      state.mode === 'click'
        ? `
          Original failed click selector: ${state.failedSelector}
          Available Buttons: ${JSON.stringify(state.visibleButtons)}
          Available Links: ${JSON.stringify(state.visibleLinks)}
          Reply ONLY in this format: role|exactText (e.g., button|BOOK NOW or link|Trips & Rates)
        `
        : `
          Original failed visibility assertion: ${state.failedSelector}
          Page Text: "${state.pageTextSnippet}"
          Find the exact visible text on the page that corresponds to what the assertion was looking for (e.g., if it looked for a phone number like 4511-3640, return the real phone number shown on the page like (305) 451-3640).
          Reply ONLY in this format: text|exactVisibleText
        `;

    const { text } = await generateText({
      model: groq('openai/gpt-oss-120b'),
      prompt,
    });

    const [rawRole, ...rest] = text.trim().split('|');
    const parsedRole = rawRole?.trim().toLowerCase();
    const role: 'button' | 'link' | 'text' =
      parsedRole === 'link' ? 'link' : parsedRole === 'text' ? 'text' : 'button';
    const exactText = rest.join('|').trim();

    return {
      healedRole: role,
      healedText: exactText,
      attempts: attemptNum,
    };
  }

  // NODE 3: Verification & POM Patcher Node
  async function verifyAndPatchNode(state: typeof HealGraphState.State) {
    if (!state.healedText) return { verified: false };

    console.log(`🧪 [LangGraph Node 3: Verify] Verifying "${state.healedText}" (${state.healedRole})...`);
    try {
      if (state.mode === 'click') {
        const clickRole = state.healedRole === 'link' ? 'link' : 'button';
        await page.getByRole(clickRole, { name: state.healedText, exact: true }).first().click({ timeout: 4000 });
      } else {
        await page.getByText(state.healedText).first().waitFor({ state: 'visible', timeout: 4000 });
      }

      // Extract old string OR /regex/ from failed selector and patch `pages/*.ts`
      const regexMatch = state.failedSelector.match(/getByText\((\/[^)]+\/[gimsuy]*)\)/);
      const quoteMatch = state.failedSelector.match(/['"]([^'"]+)['"]/);
      const oldPattern = regexMatch ? regexMatch[1] : quoteMatch ? quoteMatch[1] : null;
      const replacementValue = regexMatch ? `'${state.healedText}'` : state.healedText;

      if (oldPattern && fs.existsSync('pages')) {
        for (const file of fs.readdirSync('pages')) {
          const fullPath = `pages/${file}`;
          const content = fs.readFileSync(fullPath, 'utf-8');
          if (content.includes(oldPattern)) {
            fs.writeFileSync(fullPath, content.replace(oldPattern, replacementValue), 'utf-8');
            fs.appendFileSync(
              'healing-summary.md',
              `- **LangGraph Healed (${state.mode}):** \`${fullPath}\` | \`${oldPattern}\` ➡️ \`${replacementValue}\`\n`
            );
            console.log(`🩹 [POM Patched] ${fullPath}: ${oldPattern} -> ${replacementValue}`);
          }
        }
      }

      return { verified: true };
    } catch {
      console.log(`❌ [Verify Failed] "${state.healedText}" was not usable.`);
      return { verified: false };
    }
  }

  const workflow = new StateGraph(HealGraphState)
    .addNode('triage', triageNode)
    .addNode('heal', healLocatorNode)
    .addNode('verify', verifyAndPatchNode)
    .addEdge(START, 'triage')
    .addConditionalEdges('triage', (state) => (state.isOutage ? END : 'heal'))
    .addEdge('heal', 'verify')
    .addConditionalEdges('verify', (state) => {
      if (state.verified) return END;
      if (state.attempts < 2) return 'heal';
      return END;
    });

  const graph = workflow.compile();

  const finalState = await graph.invoke({
    mode,
    failedSelector: failedSelectorInfo,
    pageUrl: page.url(),
    visibleButtons,
    visibleLinks,
    pageTextSnippet,
    isOutage: false,
    healedText: '',
    healedRole: 'button',
    verified: false,
    attempts: 0,
  });

  return finalState.verified;
}
