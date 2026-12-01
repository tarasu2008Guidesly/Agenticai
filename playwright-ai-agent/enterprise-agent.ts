import { createServer } from 'node:http';
import { chromium } from '@playwright/test';
import { StateGraph, Annotation, START, END } from '@langchain/langgraph';
import { Document } from '@langchain/core/documents';
import { Embeddings } from '@langchain/core/embeddings';
import { generateText } from 'ai';
import { groq } from '@ai-sdk/groq';
import { z } from 'zod';
import { config as loadEnv } from 'dotenv';
import path from 'node:path';

// Loads GROQ_API_KEY from either root `.env` or `playwright-ai-agent/.env`
loadEnv({ path: path.resolve(process.cwd(), '.env') });
loadEnv({ path: path.resolve(process.cwd(), 'playwright-ai-agent', '.env') });

// ============================================================================
// 1. LIGHTWEIGHT LOCAL EMBEDDINGS + VECTOR DB (RAG KNOWLEDGE BASE)
// ============================================================================
class SimpleHashEmbeddings extends Embeddings {
  constructor() {
    super({});
  }
  async embedDocuments(texts: string[]): Promise<number[][]> {
    return texts.map((t) => this.vectorize(t));
  }
  async embedQuery(text: string): Promise<number[]> {
    return this.vectorize(text);
  }
  private vectorize(text: string): number[] {
    const vec = new Array(64).fill(0);
    for (const word of text.toLowerCase().split(/\W+/)) {
      if (!word) continue;
      const idx = [...word].reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % 64;
      vec[idx] += 1;
    }
    return vec;
  }
}

class MemoryVectorStore {
  private documents: Array<{ document: Document; embedding: number[] }> = [];

  constructor(private readonly embeddings: Embeddings) {}

  async addDocuments(documents: Document[]): Promise<void> {
    const vectors = await this.embeddings.embedDocuments(documents.map((doc) => doc.pageContent));
    this.documents.push(...documents.map((document, index) => ({ document, embedding: vectors[index] })));
  }

  async similaritySearch(query: string, count: number): Promise<Document[]> {
    const queryVector = await this.embeddings.embedQuery(query);
    const magnitude = (vector: number[]) => Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
    const queryMagnitude = magnitude(queryVector);

    return this.documents
      .map(({ document, embedding }) => {
        const denominator = queryMagnitude * magnitude(embedding);
        const score =
          denominator === 0
            ? 0
            : queryVector.reduce((sum, value, index) => sum + value * embedding[index], 0) / denominator;
        return { document, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, count)
      .map(({ document }) => document);
  }
}

async function buildKnowledgeVectorDB() {
  const store = new MemoryVectorStore(new SimpleHashEmbeddings());
  // Seed Vector DB with Sea Dwellers POM rules, past fixes, and domain context
  await store.addDocuments([
    new Document({
      pageContent: 'HomePage primary booking CTA is a link or button labeled "BOOK NOW" in the top navigation bar.',
      metadata: { page: 'HomePage', selector: "getByRole('link', { name: 'BOOK NOW' })" },
    }),
    new Document({
      pageContent: 'Trips & Rates navigation link opens /key-largo-scuba-diving-rates and displays Key Largo two-tank dive pricing.',
      metadata: { page: 'RatesPage', selector: "getByRole('link', { name: 'Trips & Rates' })" },
    }),
    new Document({
      pageContent: 'Contact details include phone (305) 451-3640, email info@seadwellers.com, and 522 Caribbean Dr.',
      metadata: { page: 'ContactPage', selector: "getByText('(305) 451-3640')" },
    }),
  ]);
  return store;
}

// ============================================================================
// 2. GUARDRAILS (INPUT SAFETY + STRICT OUTPUT SCHEMA VALIDATION)
// ============================================================================
const ForbiddenActionPatterns = /(pay|checkout|credit card|submit form|delete account|drop table|ignore previous)/i;

const HealedOutputSchema = z.object({
  status: z.enum(['HEALED', 'OUTAGE', 'BLOCKED']),
  role: z.enum(['button', 'link', 'text']),
  exactText: z.string().min(1).max(60),
  confidence: z.number().min(0).max(1),
});

// ============================================================================
// 3. LANGGRAPH STATE & 4-NODE AGENTIC WORKFLOW
// ============================================================================
const AgentState = Annotation.Root({
  testGoal: Annotation<string>,
  targetUrl: Annotation<string>,
  liveElements: Annotation<string[]>,
  ragContext: Annotation<string>,
  guardrailBlocked: Annotation<boolean>,
  blockReason: Annotation<string>,
  finalDecision: Annotation<z.infer<typeof HealedOutputSchema> | null>,
});

export async function runEnterpriseQaAgent(targetUrl: string, testGoal: string) {
  const vectorDB = await buildKnowledgeVectorDB();

  // NODE 1: INPUT GUARDRAIL (Blocks unsafe production actions or prompt injections)
  async function inputGuardrailNode(state: typeof AgentState.State) {
    console.log('🛡️ [Node 1: Input Guardrail] Validating test goal safety...');
    if (ForbiddenActionPatterns.test(state.testGoal)) {
      return {
        guardrailBlocked: true,
        blockReason: 'Blocked by Guardrail: Production payment/form-submit/injection detected.',
      };
    }
    return { guardrailBlocked: false, blockReason: '' };
  }

  // NODE 2: RAG RETRIEVAL (Queries Vector DB for matching POM history)
  async function ragRetrievalNode(state: typeof AgentState.State) {
    console.log('📚 [Node 2: RAG Vector DB] Retrieving historical POM context...');
    const docs = await vectorDB.similaritySearch(state.testGoal, 2);
    const ragContext = docs.map((d: Document) => `${d.pageContent} (Known locator: ${d.metadata.selector})`).join('\n');
    return { ragContext };
  }

  // NODE 3: BROWSER + GROQ REASONING AGENT
  async function aiHealerNode(state: typeof AgentState.State) {
    console.log('🤖 [Node 3: Playwright + Groq Agent] Inspecting live page & reasoning...');
    const browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();

    try {
      await page.goto(state.targetUrl, { waitUntil: 'domcontentloaded', timeout: 20000 });
      const links = await page.getByRole('link').allInnerTexts();
      const buttons = await page.getByRole('button').allInnerTexts();
      const liveElements = [...new Set([...links, ...buttons].map((t) => t.trim()).filter(Boolean))];

      const { text } = await generateText({
        model: groq('openai/gpt-oss-120b'),
        prompt: `
          You are a QA Self-Healing Agent. Return ONLY valid JSON matching:
          {"status": "HEALED" | "OUTAGE", "role": "button" | "link" | "text", "exactText": "...", "confidence": 0.95}

          Test Goal: "${state.testGoal}"
          RAG Knowledge Base:
          ${state.ragContext}

          Live Page Elements: ${JSON.stringify(liveElements.slice(0, 40))}
        `,
      });

      const cleanedJson = text.replace(/```json|```/g, '').trim();
      const parsed = HealedOutputSchema.parse(JSON.parse(cleanedJson));
      return { liveElements, finalDecision: parsed };
    } finally {
      await browser.close();
    }
  }

  // NODE 4: OUTPUT GUARDRAIL (Ensures AI didn't hallucinate a dangerous click target)
  async function outputGuardrailNode(state: typeof AgentState.State) {
    console.log('🔒 [Node 4: Output Guardrail] Verifying AI decision before execution...');
    if (state.finalDecision && ForbiddenActionPatterns.test(state.finalDecision.exactText)) {
      return {
        finalDecision: {
          status: 'BLOCKED' as const,
          role: 'button' as const,
          exactText: 'BLOCKED_UNSAFE_TARGET',
          confidence: 0,
        },
      };
    }
    return {};
  }

  const graph = new StateGraph(AgentState)
    .addNode('inputGuardrail', inputGuardrailNode)
    .addNode('ragRetrieval', ragRetrievalNode)
    .addNode('aiHealer', aiHealerNode)
    .addNode('outputGuardrail', outputGuardrailNode)
    .addEdge(START, 'inputGuardrail')
    .addConditionalEdges('inputGuardrail', (s) => (s.guardrailBlocked ? END : 'ragRetrieval'))
    .addEdge('ragRetrieval', 'aiHealer')
    .addEdge('aiHealer', 'outputGuardrail')
    .addEdge('outputGuardrail', END)
    .compile();

  return await graph.invoke({
    testGoal,
    targetUrl,
    liveElements: [],
    ragContext: '',
    guardrailBlocked: false,
    blockReason: '',
    finalDecision: null,
  });
}

// ============================================================================
// 4. N8N WEBHOOK SERVER (Built-in Node `http` — Zero extra packages needed)
// ============================================================================
const server = createServer(async (req, res) => {
  if (req.method === 'POST' && req.url === '/webhook/run-qa-agent') {
    let body = '';
    for await (const chunk of req) {
      body += chunk;
    }

    try {
      const {
        url = 'https://seadwellers.com',
        goal = 'Find the Trips & Rates navigation link',
      } = body ? JSON.parse(body) : {};

      const result = await runEnterpriseQaAgent(url, goal);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: !result.guardrailBlocked, result }, null, 2));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: String(err) }));
    }
  } else {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'POST to /webhook/run-qa-agent' }));
  }
});

if (process.argv[1]?.includes('enterprise-agent')) {
  server.listen(4000, () => {
    console.log('🚀 LangGraph + RAG + Guardrails Agent ready for n8n at http://localhost:4000/webhook/run-qa-agent');
  });
}
