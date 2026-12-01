// Import Node's built-in HTTP server (used for the n8n webhook at the bottom of this file)
import { createServer } from 'node:http';
// Import the Chromium browser launcher from Playwright
import { chromium } from '@playwright/test';
// Import LangGraph building blocks: StateGraph (the workflow), Annotation (state fields), START/END (entry/exit nodes)
import { StateGraph, Annotation, START, END } from '@langchain/langgraph';
// Import LangChain's Document class (text + metadata stored in the vector DB)
import { Document } from '@langchain/core/documents';
// Import the Embeddings base class (turns text into number vectors)
import { Embeddings } from '@langchain/core/embeddings';
// Import generateText from the Vercel AI SDK to call the LLM
import { generateText } from 'ai';
// Import the Groq model provider
import { groq } from '@ai-sdk/groq';
// Import Zod for validating the LLM's JSON output
import { z } from 'zod';
// Import dotenv's config, renamed to loadEnv
import { config as loadEnv } from 'dotenv';
// Import Node's path utilities to build file paths
import path from 'node:path';

// Loads GROQ_API_KEY from the root `.env` ...
loadEnv({ path: path.resolve(process.cwd(), '.env') });
// ... or from `playwright-ai-agent/.env`
loadEnv({ path: path.resolve(process.cwd(), 'playwright-ai-agent', '.env') });

// ============================================================================
// 1. LIGHTWEIGHT LOCAL EMBEDDINGS + VECTOR DB (RAG KNOWLEDGE BASE)
// ============================================================================
// A tiny offline embedding model: hashes words into a 64-number vector (no API calls)
class SimpleHashEmbeddings extends Embeddings {
  // Constructor — no settings needed
  constructor() {
    // Call the parent Embeddings constructor with empty options
    super({});
  }
  // Turn many texts into vectors (used when storing documents)
  async embedDocuments(texts: string[]): Promise<number[][]> {
    // Vectorise each text
    return texts.map((t) => this.vectorize(t));
  }
  // Turn one search query into a vector
  async embedQuery(text: string): Promise<number[]> {
    // Vectorise the query
    return this.vectorize(text);
  }
  // Core hashing logic: count words into 64 buckets
  private vectorize(text: string): number[] {
    // Start with 64 zeros
    const vec = new Array(64).fill(0);
    // Lower-case the text and split on non-word characters
    for (const word of text.toLowerCase().split(/\W+/)) {
      // Skip empty strings
      if (!word) continue;
      // Sum the character codes and take modulo 64 to choose a bucket
      const idx = [...word].reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % 64;
      // Increase that bucket's count
      vec[idx] += 1;
    }
    // Return the finished vector
    return vec;
  }
}

// A minimal in-memory vector database with cosine-similarity search
class MemoryVectorStore {
  // Stored documents, each with its embedding vector
  private documents: Array<{ document: Document; embedding: number[] }> = [];

  // Receive the embeddings model to use (TypeScript shorthand stores it as this.embeddings)
  constructor(private readonly embeddings: Embeddings) {}

  // Add documents to the store
  async addDocuments(documents: Document[]): Promise<void> {
    // Compute a vector for each document's text
    const vectors = await this.embeddings.embedDocuments(documents.map((doc) => doc.pageContent));
    // Save each document alongside its vector
    this.documents.push(...documents.map((document, index) => ({ document, embedding: vectors[index] })));
  }

  // Return the `count` documents most similar to `query`
  async similaritySearch(query: string, count: number): Promise<Document[]> {
    // Vectorise the query
    const queryVector = await this.embeddings.embedQuery(query);
    // Helper: vector length = square root of the sum of squares
    const magnitude = (vector: number[]) => Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
    // Pre-compute the query's length
    const queryMagnitude = magnitude(queryVector);

    // Score every stored document
    return this.documents
      // For each stored document...
      .map(({ document, embedding }) => {
        // Cosine-similarity denominator = product of the two lengths
        const denominator = queryMagnitude * magnitude(embedding);
        // Cosine similarity = dot product / denominator (0 if either vector is empty)
        const score =
          // Avoid dividing by zero
          denominator === 0
            // Empty vector → score 0
            ? 0
            // Dot product divided by the lengths
            : queryVector.reduce((sum, value, index) => sum + value * embedding[index], 0) / denominator;
        // Keep the document with its score
        return { document, score };
      })
      // Highest score first
      .sort((a, b) => b.score - a.score)
      // Keep the top `count`
      .slice(0, count)
      // Return just the documents
      .map(({ document }) => document);
  }
}

// Build and seed the knowledge base used for RAG
async function buildKnowledgeVectorDB() {
  // Create an empty store with the hash embeddings
  const store = new MemoryVectorStore(new SimpleHashEmbeddings());
  // Seed Vector DB with Sea Dwellers POM rules, past fixes, and domain context
  await store.addDocuments([
    // Knowledge: where the booking CTA lives
    new Document({
      pageContent: 'HomePage primary booking CTA is a link or button labeled "BOOK NOW" in the top navigation bar.',
      metadata: { page: 'HomePage', selector: "getByRole('link', { name: 'BOOK NOW' })" },
    }),
    // Knowledge: where Trips & Rates goes
    new Document({
      pageContent: 'Trips & Rates navigation link opens /key-largo-scuba-diving-rates and displays Key Largo two-tank dive pricing.',
      metadata: { page: 'RatesPage', selector: "getByRole('link', { name: 'Trips & Rates' })" },
    }),
    // Knowledge: contact details shown on the site
    new Document({
      pageContent: 'Contact details include phone (305) 451-3640, email info@seadwellers.com, and 522 Caribbean Dr.',
      metadata: { page: 'ContactPage', selector: "getByText('(305) 451-3640')" },
    }),
  ]);
  // Return the ready-to-search store
  return store;
}

// ============================================================================
// 2. GUARDRAILS (INPUT SAFETY + STRICT OUTPUT SCHEMA VALIDATION)
// ============================================================================
// Regex of dangerous words: payments, form submits, destructive commands, prompt injection
const ForbiddenActionPatterns = /(pay|checkout|credit card|submit form|delete account|drop table|ignore previous)/i;

// Exact shape the LLM's JSON answer must have (Zod rejects anything else)
const HealedOutputSchema = z.object({
  // Outcome of the healing attempt
  status: z.enum(['HEALED', 'OUTAGE', 'BLOCKED']),
  // What kind of element was found
  role: z.enum(['button', 'link', 'text']),
  // The element's exact visible text (1–60 characters)
  exactText: z.string().min(1).max(60),
  // How sure the LLM is, between 0 and 1
  confidence: z.number().min(0).max(1),
});

// ============================================================================
// 3. LANGGRAPH STATE & 4-NODE AGENTIC WORKFLOW
// ============================================================================
// The shared state object passed between graph nodes; each node returns updates to these fields
const AgentState = Annotation.Root({
  // What the user wants to test
  testGoal: Annotation<string>,
  // Website to inspect
  targetUrl: Annotation<string>,
  // Button/link texts found on the live page
  liveElements: Annotation<string[]>,
  // Text retrieved from the knowledge base
  ragContext: Annotation<string>,
  // True if the input guardrail stopped the run
  guardrailBlocked: Annotation<boolean>,
  // Why it was blocked
  blockReason: Annotation<string>,
  // The validated LLM decision (or null)
  finalDecision: Annotation<z.infer<typeof HealedOutputSchema> | null>,
});

// Exported entry point: run the whole agent for a URL + goal and return the final state
export async function runEnterpriseQaAgent(targetUrl: string, testGoal: string) {
  // Build the RAG knowledge base for this run
  const vectorDB = await buildKnowledgeVectorDB();

  // NODE 1: INPUT GUARDRAIL (Blocks unsafe production actions or prompt injections)
  async function inputGuardrailNode(state: typeof AgentState.State) {
    // Log the node
    console.log('🛡️ [Node 1: Input Guardrail] Validating test goal safety...');
    // If the goal contains a forbidden word...
    if (ForbiddenActionPatterns.test(state.testGoal)) {
      // ...mark the run as blocked with a reason
      return {
        guardrailBlocked: true,
        blockReason: 'Blocked by Guardrail: Production payment/form-submit/injection detected.',
      };
    }
    // Otherwise allow the run to continue
    return { guardrailBlocked: false, blockReason: '' };
  }

  // NODE 2: RAG RETRIEVAL (Queries Vector DB for matching POM history)
  async function ragRetrievalNode(state: typeof AgentState.State) {
    // Log the node
    console.log('📚 [Node 2: RAG Vector DB] Retrieving historical POM context...');
    // Find the 2 knowledge entries most similar to the goal
    const docs = await vectorDB.similaritySearch(state.testGoal, 2);
    // Join them into one text block, including each known locator
    const ragContext = docs.map((d: Document) => `${d.pageContent} (Known locator: ${d.metadata.selector})`).join('\n');
    // Save the context into the state
    return { ragContext };
  }

  // NODE 3: BROWSER + GROQ REASONING AGENT
  async function aiHealerNode(state: typeof AgentState.State) {
    // Log the node
    console.log('🤖 [Node 3: Playwright + Groq Agent] Inspecting live page & reasoning...');
    // Launch a separate headless Chromium for inspection
    const browser = await chromium.launch({ headless: true });
    // Open a new tab
    const page = await browser.newPage();

    // try/finally guarantees the browser is closed even if something fails
    try {
      // Open the target site (max 20 s)
      await page.goto(state.targetUrl, { waitUntil: 'domcontentloaded', timeout: 20000 });
      // Collect text of all links
      const links = await page.getByRole('link').allInnerTexts();
      // Collect text of all buttons
      const buttons = await page.getByRole('button').allInnerTexts();
      // Merge, trim, drop empties and de-duplicate
      const liveElements = [...new Set([...links, ...buttons].map((t) => t.trim()).filter(Boolean))];

      // Ask the LLM to choose the right element, using the goal, RAG context and live elements
      const { text } = await generateText({
        // Groq-hosted model
        model: groq('openai/gpt-oss-120b'),
        // Instructions + data (only the first 40 elements, to keep the prompt small)
        prompt: `
          You are a QA Self-Healing Agent. Return ONLY valid JSON matching:
          {"status": "HEALED" | "OUTAGE", "role": "button" | "link" | "text", "exactText": "...", "confidence": 0.95}

          Test Goal: "${state.testGoal}"
          RAG Knowledge Base:
          ${state.ragContext}

          Live Page Elements: ${JSON.stringify(liveElements.slice(0, 40))}
        `,
      });

      // Strip ```json code fences the LLM sometimes adds
      const cleanedJson = text.replace(/```json|```/g, '').trim();
      // Parse the JSON and validate it against the schema (throws if invalid)
      const parsed = HealedOutputSchema.parse(JSON.parse(cleanedJson));
      // Save the live elements and validated decision into the state
      return { liveElements, finalDecision: parsed };
    } finally {
      // Always close the browser
      await browser.close();
    }
  }

  // NODE 4: OUTPUT GUARDRAIL (Ensures AI didn't hallucinate a dangerous click target)
  async function outputGuardrailNode(state: typeof AgentState.State) {
    // Log the node
    console.log('🔒 [Node 4: Output Guardrail] Verifying AI decision before execution...');
    // If the LLM picked an element whose text is dangerous (e.g. "Checkout")...
    if (state.finalDecision && ForbiddenActionPatterns.test(state.finalDecision.exactText)) {
      // ...replace the decision with a BLOCKED result
      return {
        finalDecision: {
          status: 'BLOCKED' as const,
          role: 'button' as const,
          exactText: 'BLOCKED_UNSAFE_TARGET',
          confidence: 0,
        },
      };
    }
    // Otherwise leave the state unchanged
    return {};
  }

  // Wire the nodes into a graph
  const graph = new StateGraph(AgentState)
    // Register node 1
    .addNode('inputGuardrail', inputGuardrailNode)
    // Register node 2
    .addNode('ragRetrieval', ragRetrievalNode)
    // Register node 3
    .addNode('aiHealer', aiHealerNode)
    // Register node 4
    .addNode('outputGuardrail', outputGuardrailNode)
    // Always start at the input guardrail
    .addEdge(START, 'inputGuardrail')
    // If blocked, stop; otherwise go to RAG retrieval
    .addConditionalEdges('inputGuardrail', (s) => (s.guardrailBlocked ? END : 'ragRetrieval'))
    // RAG → AI healer
    .addEdge('ragRetrieval', 'aiHealer')
    // AI healer → output guardrail
    .addEdge('aiHealer', 'outputGuardrail')
    // Output guardrail → finish
    .addEdge('outputGuardrail', END)
    // Turn the definition into a runnable graph
    .compile();

  // Run the graph with the initial state and return the final state
  return await graph.invoke({
    // Goal from the caller
    testGoal,
    // URL from the caller
    targetUrl,
    // Empty until node 3 fills it
    liveElements: [],
    // Empty until node 2 fills it
    ragContext: '',
    // Not blocked yet
    guardrailBlocked: false,
    // No reason yet
    blockReason: '',
    // No decision yet
    finalDecision: null,
  });
}

// ============================================================================
// 4. N8N WEBHOOK SERVER (Built-in Node `http` — Zero extra packages needed)
// ============================================================================
// Create an HTTP server; this callback runs for every incoming request
const server = createServer(async (req, res) => {
  // Only handle POST requests to the webhook path
  if (req.method === 'POST' && req.url === '/webhook/run-qa-agent') {
    // Collect the request body here
    let body = '';
    // Read the body chunk by chunk
    for await (const chunk of req) {
      // Append each chunk
      body += chunk;
    }

    // Catch bad JSON or agent errors
    try {
      // Read url and goal from the JSON body, with defaults if missing
      const {
        url = 'https://seadwellers.com',
        goal = 'Find the Trips & Rates navigation link',
      } = body ? JSON.parse(body) : {};

      // Run the agent
      const result = await runEnterpriseQaAgent(url, goal);
      // Reply 200 OK with JSON
      res.writeHead(200, { 'Content-Type': 'application/json' });
      // Send the agent's result (success = not blocked)
      res.end(JSON.stringify({ success: !result.guardrailBlocked, result }, null, 2));
    } catch (err) {
      // Reply 500 on any error
      res.writeHead(500, { 'Content-Type': 'application/json' });
      // Send the error message
      res.end(JSON.stringify({ success: false, error: String(err) }));
    }
  } else {
    // Any other path or method → 404 with a usage hint
    res.writeHead(404, { 'Content-Type': 'application/json' });
    // Tell the caller how to use the endpoint
    res.end(JSON.stringify({ error: 'POST to /webhook/run-qa-agent' }));
  }
});

// Start the server ONLY when this file is run directly (npx tsx enterprise-agent.ts), not when a test imports it
if (process.argv[1]?.includes('enterprise-agent')) {
  // Listen on port 4000
  server.listen(4000, () => {
    // Print the URL once the server is ready
    console.log('🚀 LangGraph + RAG + Guardrails Agent ready for n8n at http://localhost:4000/webhook/run-qa-agent');
  });
}
