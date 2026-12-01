# Sea Dwellers — Playwright + POM + Allure (Interview Demo)

Live target: **https://www.seadwellers.com/**

Read-only smoke suite: home, Trips & Rates, trip detail booking UI (no submit), mobile viewport, plus an agentic AI layer (Groq + Vercel AI SDK + LangGraph). Built for interview walkthroughs of **Page Object Model** and **Allure** reporting.

## Stack

- TypeScript + `@playwright/test`
- Page Objects in `pages/`
- Specs in `tests/`
- `allure-playwright` reporter → `allure-results/` → HTML via `allure-commandline`

## Windows-friendly setup

```bat
cd seadwellers-playwright-pom
npm install
npx playwright install chromium
```

Allure CLI is bundled as `allure-commandline` (used by the npm scripts via `npx allure …`). No global install required.

Optional global Allure (if you prefer):

```bat
npm install -g allure-commandline
```

## npm scripts

| Script | What it does |
|--------|----------------|
| `npm test` | Headless run (chromium + mobile-chrome) |
| `npm run test:headed` | Headed browser |
| `npm run test:ui` | Playwright UI mode |
| `npm run test:debug` | Playwright inspector |
| `npm run test:chromium` | Chromium project only |
| `npm run test:mobile` | iPhone 13 project only |
| `npm run allure:generate` | Build HTML report from `allure-results` |
| `npm run allure:open` | Open existing `allure-report` |
| `npm run allure:serve` | Generate + serve Allure from results |

## Interview command cheat sheet

```bat
npx playwright test
npx playwright test --headed
npx playwright test --ui
npx playwright test --debug
npx playwright test --project=chromium
npx playwright test --grep "home loads"
npx allure generate ./allure-results --clean -o ./allure-report
npx allure open ./allure-report
```

## Scenarios

1. **Home** — title + hero H1; soft-assert BOOK NOW / Trips & Rates
2. **Home CTA** — View Trips / BOOK NOW visible (desktop)
3. **Rates nav** — Home → Trips & Rates; trip cards + morning dive heading
4. **Trip detail** — open Learn More; assert booking controls; **never** Add to Cart / pay
5. **Mobile** — iPhone 13 project: home + rates smoke
6. **API** — reqres.in GET/POST/PUT/DELETE (`tests/api_test.spec.ts`)

## Agentic AI tests (need `GROQ_API_KEY`)

Put `GROQ_API_KEY=...` in `.env` (root) or `playwright-ai-agent/.env` — both are git-ignored.

| Spec | What it does |
|------|--------------|
| `tests/seadwellers.spec.ts` | Plain-English goals driven by a Groq tool-calling agent (`playwright-ai-agent/ai-runner.ts`) — used by CI / Jenkins |
| `tests/agentic-allure.spec.ts` | 4-node LangGraph agent (input guardrail → RAG → Groq healer → output guardrail) with Allure steps (`playwright-ai-agent/enterprise-agent.ts`). TC01 is skipped when no key is set |

Self-healing helpers `healClick` / `healVisible` live in `playwright-ai-agent/fixtures/ai-heal-fixture.ts` (LangGraph healer in `fixtures/langgraph-healer.ts`).

Run the LangGraph agent as an n8n webhook server (port 4000):

```bat
cd playwright-ai-agent
npx tsx enterprise-agent.ts
```

## Safety constraints

- No real bookings, payments, account creation, or contact form spam
- LangGraph input/output guardrails block payment / checkout / form-submit goals
- Cookie banner dismissed via `pages/helpers.ts` so clicks are not blocked
- No secrets in the repo
- Live-site caveat: content/CTA copy can change; prefer role/text locators and soft asserts
- `mobile-chrome` uses iPhone 13 viewport on **Chromium** (avoids WebKit install)

## Project layout

```
seadwellers-playwright-pom/
  pages/               # Page Object Model
  tests/               # Specs
  playwright-ai-agent/ # AI runner, LangGraph agent, self-healing fixtures
  playwright.config.ts
  package.json
  README.md
```
