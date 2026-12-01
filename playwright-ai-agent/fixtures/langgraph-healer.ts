// Import the Playwright Page type
import { Page } from '@playwright/test';
// Import LangGraph building blocks: StateGraph (workflow), Annotation (state fields), START/END
import { StateGraph, Annotation, START, END } from '@langchain/langgraph';
// Import generateText from the Vercel AI SDK to call the LLM
import { generateText } from 'ai';
// Import the Groq model provider
import { groq } from '@ai-sdk/groq';
// Import Node's file-system module (used to patch page-object files)
import fs from 'fs';

// Shared state passed between the healer's graph nodes
const HealGraphState = Annotation.Root({
  // Whether we are healing a click or a visibility assertion
  mode: Annotation<'click' | 'assert'>,
  // Text description of the locator that failed
  failedSelector: Annotation<string>,
  // URL of the page when it failed
  pageUrl: Annotation<string>,
  // Button texts on the page
  visibleButtons: Annotation<string[]>,
  // Link texts on the page
  visibleLinks: Annotation<string[]>,
  // First 3,500 characters of the page's visible text
  pageTextSnippet: Annotation<string>,
  // True if the LLM thinks the site is down
  isOutage: Annotation<boolean>,
  // Replacement text the LLM suggested
  healedText: Annotation<string>,
  // Replacement element type the LLM suggested
  healedRole: Annotation<'button' | 'link' | 'text'>,
  // True once the replacement actually worked
  verified: Annotation<boolean>,
  // How many heal attempts have been made
  attempts: Annotation<number>,
});

// Exported entry point: returns true if the failure was healed
export async function runLangGraphHealer(
  // Browser tab where the failure happened
  page: Page,
  // Text form of the failed locator
  failedSelectorInfo: string,
  // Click or assertion (default click)
  mode: 'click' | 'assert' = 'click'
): Promise<boolean> {
  // Capture live DOM snapshot once before entering the graph — all button texts
  const rawButtons = await page.getByRole('button').allInnerTexts();
  // All link texts
  const rawLinks = await page.getByRole('link').allInnerTexts();
  // Trim, drop empties, de-duplicate buttons
  const visibleButtons = [...new Set(rawButtons.map((t) => t.trim()).filter(Boolean))];
  // Trim, drop empties, de-duplicate links
  const visibleLinks = [...new Set(rawLinks.map((t) => t.trim()).filter(Boolean))];
  // All visible text in the page body
  const rawBodyText = await page.locator('body').innerText();
  // Collapse whitespace and keep the first 3,500 characters
  const pageTextSnippet = rawBodyText.replace(/\s+/g, ' ').slice(0, 3500);

  // NODE 1: Triage Agent (Checks if Production is down vs. UI text/locator changed)
  async function triageNode(state: typeof HealGraphState.State) {
    // Log the node
    console.log(`🕵️ [LangGraph Node 1: Triage] Analyzing ${state.mode} failure: ${state.failedSelector}`);
    // Ask the LLM: is the site down, or did the element just get renamed?
    const { text } = await generateText({
      // Groq-hosted model
      model: groq('openai/gpt-oss-120b'),
      // Prompt with the failure details and the page's buttons/links
      prompt: `
        A Playwright ${state.mode} failed on: ${state.failedSelector}.
        Current URL: ${state.pageUrl}
        Visible Buttons: ${JSON.stringify(state.visibleButtons.slice(0, 20))}
        Visible Links: ${JSON.stringify(state.visibleLinks.slice(0, 25))}

        If the page is blank, crashed, or showing a 404/500 error, reply ONLY: OUTAGE
        Otherwise, reply ONLY: RENAMED
      `,
    });

    // Mark an outage if the reply contains "OUTAGE"
    return { isOutage: text.trim().toUpperCase().includes('OUTAGE') };
  }

  // NODE 2: Locator Healer Agent (Finds the replacement button, link, or visible page text)
  async function healLocatorNode(state: typeof HealGraphState.State) {
    // Count this attempt
    const attemptNum = state.attempts + 1;
    // Log the attempt number
    console.log(`🧠 [LangGraph Node 2: Heal] Attempt #${attemptNum} finding replacement...`);

    // Choose the prompt based on the mode
    const prompt =
      // Is this a click failure?
      state.mode === 'click'
        // Click prompt: pick a button/link from the lists
        ? `
          Original failed click selector: ${state.failedSelector}
          Available Buttons: ${JSON.stringify(state.visibleButtons)}
          Available Links: ${JSON.stringify(state.visibleLinks)}
          Reply ONLY in this format: role|exactText (e.g., button|BOOK NOW or link|Trips & Rates)
        `
        // Assertion prompt: find matching text in the page
        : `
          Original failed visibility assertion: ${state.failedSelector}
          Page Text: "${state.pageTextSnippet}"
          Find the exact visible text on the page that corresponds to what the assertion was looking for (e.g., if it looked for a phone number like 4511-3640, return the real phone number shown on the page like (305) 451-3640).
          Reply ONLY in this format: text|exactVisibleText
        `;

    // Send the prompt to the LLM
    const { text } = await generateText({
      // Groq-hosted model
      model: groq('openai/gpt-oss-120b'),
      // The prompt chosen above
      prompt,
    });

    // Split the reply "role|text" into the role and the rest
    const [rawRole, ...rest] = text.trim().split('|');
    // Normalise the role to lower case
    const parsedRole = rawRole?.trim().toLowerCase();
    // Map it to one of the three allowed roles (default: button)
    const role: 'button' | 'link' | 'text' =
      parsedRole === 'link' ? 'link' : parsedRole === 'text' ? 'text' : 'button';
    // Re-join the rest (in case the text itself contained "|")
    const exactText = rest.join('|').trim();

    // Save the suggestion and the attempt count into the state
    return {
      healedRole: role,
      healedText: exactText,
      attempts: attemptNum,
    };
  }

  // NODE 3: Verification & POM Patcher Node
  async function verifyAndPatchNode(state: typeof HealGraphState.State) {
    // Nothing suggested → not verified
    if (!state.healedText) return { verified: false };

    // Log what we are verifying
    console.log(`🧪 [LangGraph Node 3: Verify] Verifying "${state.healedText}" (${state.healedRole})...`);
    // Try the suggestion on the real page
    try {
      // For click failures...
      if (state.mode === 'click') {
        // Use link role if suggested, otherwise button
        const clickRole = state.healedRole === 'link' ? 'link' : 'button';
        // Click the suggested element (max 4 s)
        await page.getByRole(clickRole, { name: state.healedText, exact: true }).first().click({ timeout: 4000 });
      } else {
        // For assertions, wait for the suggested text to be visible (max 4 s)
        await page.getByText(state.healedText).first().waitFor({ state: 'visible', timeout: 4000 });
      }

      // Extract old string OR /regex/ from failed selector and patch `pages/*.ts` — first look for a getByText(/regex/)
      const regexMatch = state.failedSelector.match(/getByText\((\/[^)]+\/[gimsuy]*)\)/);
      // Otherwise look for a quoted string
      const quoteMatch = state.failedSelector.match(/['"]([^'"]+)['"]/);
      // The text to search for in the page-object files
      const oldPattern = regexMatch ? regexMatch[1] : quoteMatch ? quoteMatch[1] : null;
      // The replacement (a regex becomes a quoted string)
      const replacementValue = regexMatch ? `'${state.healedText}'` : state.healedText;

      // Only patch if we found a pattern and the pages/ folder exists
      if (oldPattern && fs.existsSync('pages')) {
        // Loop over every file in pages/
        for (const file of fs.readdirSync('pages')) {
          // Build the file path
          const fullPath = `pages/${file}`;
          // Read the file
          const content = fs.readFileSync(fullPath, 'utf-8');
          // If it contains the old pattern...
          if (content.includes(oldPattern)) {
            // ...replace the first occurrence and save the file
            fs.writeFileSync(fullPath, content.replace(oldPattern, replacementValue), 'utf-8');
            // Record the change in healing-summary.md
            fs.appendFileSync(
              'healing-summary.md',
              `- **LangGraph Healed (${state.mode}):** \`${fullPath}\` | \`${oldPattern}\` ➡️ \`${replacementValue}\`\n`
            );
            // Log the patch
            console.log(`🩹 [POM Patched] ${fullPath}: ${oldPattern} -> ${replacementValue}`);
          }
        }
      }

      // The suggestion worked
      return { verified: true };
    } catch {
      // The suggestion did not work
      console.log(`❌ [Verify Failed] "${state.healedText}" was not usable.`);
      // Mark as not verified (the graph may retry)
      return { verified: false };
    }
  }

  // Define the graph
  const workflow = new StateGraph(HealGraphState)
    // Register the triage node
    .addNode('triage', triageNode)
    // Register the heal node
    .addNode('heal', healLocatorNode)
    // Register the verify node
    .addNode('verify', verifyAndPatchNode)
    // Start at triage
    .addEdge(START, 'triage')
    // Outage → stop; otherwise heal
    .addConditionalEdges('triage', (state) => (state.isOutage ? END : 'heal'))
    // heal → verify
    .addEdge('heal', 'verify')
    // After verify, decide what to do next
    .addConditionalEdges('verify', (state) => {
      // Worked → stop
      if (state.verified) return END;
      // Fewer than 2 attempts → try healing again
      if (state.attempts < 2) return 'heal';
      // Out of attempts → stop
      return END;
    });

  // Compile the definition into a runnable graph
  const graph = workflow.compile();

  // Run the graph with the starting state
  const finalState = await graph.invoke({
    // Click or assert
    mode,
    // What failed
    failedSelector: failedSelectorInfo,
    // Current page URL
    pageUrl: page.url(),
    // Snapshot of buttons
    visibleButtons,
    // Snapshot of links
    visibleLinks,
    // Snapshot of page text
    pageTextSnippet,
    // Assume no outage
    isOutage: false,
    // Nothing suggested yet
    healedText: '',
    // Default role
    healedRole: 'button',
    // Not verified yet
    verified: false,
    // No attempts yet
    attempts: 0,
  });

  // Return whether the healing succeeded
  return finalState.verified;
}
