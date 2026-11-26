import { Page } from '@playwright/test';
import { StateGraph, Annotation, START, END } from '@langchain/langgraph';
import { generateText } from 'ai';
import { groq } from '@ai-sdk/groq';
import fs from 'fs';

// 1. Define the Shared State tracked across all LangGraph nodes
const HealGraphState = Annotation.Root({
  failedSelector: Annotation<string>,
  pageUrl: Annotation<string>,
  visibleButtons: Annotation<string[]>,
  visibleLinks: Annotation<string[]>,
  isOutage: Annotation<boolean>,
  healedText: Annotation<string>,
  healedRole: Annotation<'button' | 'link'>,
  verified: Annotation<boolean>,
  attempts: Annotation<number>,
});

export async function runLangGraphHealer(page: Page, failedSelectorInfo: string): Promise<boolean> {
  // Capture live DOM snapshot once before entering the graph
  const rawButtons = await page.getByRole('button').allInnerTexts();
  const rawLinks = await page.getByRole('link').allInnerTexts();
  const visibleButtons = [...new Set(rawButtons.map((t) => t.trim()).filter(Boolean))];
  const visibleLinks = [...new Set(rawLinks.map((t) => t.trim()).filter(Boolean))];

  // NODE 1: Triage Agent (Uses Vercel AI SDK to check if Production is down vs. UI renamed)
  async function triageNode(state: typeof HealGraphState.State) {
    console.log('🕵️ [LangGraph Node 1: Triage] Checking if site is broken or button was renamed...');
    const { text } = await generateText({
      model: groq('openai/gpt-oss-120b'),
      prompt: `
        A Playwright click failed on selector: ${state.failedSelector}.
        Current URL: ${state.pageUrl}
        Visible Buttons: ${JSON.stringify(state.visibleButtons.slice(0, 25))}
        Visible Links: ${JSON.stringify(state.visibleLinks.slice(0, 35))}

        If the page has 0 buttons/links or looks like a 404/500 crash page, reply ONLY: OUTAGE
        Otherwise, reply ONLY: RENAMED
      `,
    });

    const isOutage = text.trim().toUpperCase().includes('OUTAGE');
    return { isOutage };
  }

  // NODE 2: Locator Healer Agent (Uses Vercel AI SDK to pick the replacement button/link)
  async function healLocatorNode(state: typeof HealGraphState.State) {
    const attemptNum = state.attempts + 1;
    console.log(`🧠 [LangGraph Node 2: Heal] Attempt #${attemptNum} finding replacement locator...`);

    const { text } = await generateText({
      model: groq('openai/gpt-oss-120b'),
      prompt: `
        Original failed selector: ${state.failedSelector}
        Available Buttons: ${JSON.stringify(state.visibleButtons)}
        Available Links: ${JSON.stringify(state.visibleLinks)}

        Find the matching element that replaced the original selector.
        Reply ONLY in this exact format: role|exactText
        Example: button|BOOK NOW
        Example: link|Trips & Rates
      `,
    });

    const [rawRole, ...rest] = text.trim().split('|');
    const role = rawRole?.trim().toLowerCase() === 'link' ? 'link' : 'button';
    const exactText = rest.join('|').trim();

    return {
      healedRole: role as 'button' | 'link',
      healedText: exactText,
      attempts: attemptNum,
    };
  }

  // NODE 3: Verification & POM Patcher Node (Executes real Playwright click & updates .ts file)
  async function verifyAndPatchNode(state: typeof HealGraphState.State) {
    if (!state.healedText) return { verified: false };

    console.log(`🧪 [LangGraph Node 3: Verify] Testing click on ${state.healedRole} "${state.healedText}"...`);
    try {
      await page
        .getByRole(state.healedRole, { name: state.healedText, exact: true })
        .first()
        .click({ timeout: 4000 });

      // Patch matching POM file inside `pages/`
      const match = state.failedSelector.match(/['"]([^'"]+)['"]/);
      if (match && fs.existsSync('pages')) {
        for (const file of fs.readdirSync('pages')) {
          const fullPath = `pages/${file}`;
          const content = fs.readFileSync(fullPath, 'utf-8');
          if (content.includes(match[1])) {
            fs.writeFileSync(fullPath, content.replace(match[1], state.healedText), 'utf-8');
            fs.appendFileSync(
              'healing-summary.md',
              `- **LangGraph Healed:** \`${fullPath}\` | \`"${match[1]}"\` ➡️ \`"${state.healedText}"\` (${state.healedRole})\n`
            );
            console.log(`🩹 [POM Patched] ${fullPath}: "${match[1]}" -> "${state.healedText}"`);
          }
        }
      }

      return { verified: true };
    } catch {
      console.log(`❌ [Verify Failed] "${state.healedText}" could not be clicked.`);
      return { verified: false };
    }
  }

  // 2. Wire the LangGraph State Machine with Conditional Routing
  const workflow = new StateGraph(HealGraphState)
    .addNode('triage', triageNode)
    .addNode('heal', healLocatorNode)
    .addNode('verify', verifyAndPatchNode)
    .addEdge(START, 'triage')
    .addConditionalEdges('triage', (state) => (state.isOutage ? END : 'heal'))
    .addEdge('heal', 'verify')
    .addConditionalEdges('verify', (state) => {
      if (state.verified) return END;
      if (state.attempts < 2) return 'heal'; // Retry loop up to 2 attempts
      return END;
    });

  const graph = workflow.compile();

  // 3. Execute the compiled graph
  const finalState = await graph.invoke({
    failedSelector: failedSelectorInfo,
    pageUrl: page.url(),
    visibleButtons,
    visibleLinks,
    isOutage: false,
    healedText: '',
    healedRole: 'button',
    verified: false,
    attempts: 0,
  });

  return finalState.verified;
}
