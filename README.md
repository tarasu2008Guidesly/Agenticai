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

## Command reference (every command, explained)

Run all commands from the project root folder unless noted.

### Setup

```bat
:: Install every package listed in package.json into node_modules/
npm install

:: Download the Chromium browser Playwright drives (one-time)
npx playwright install chromium

:: Check that all TypeScript compiles — finds type errors without running tests or writing files
npx tsc --noEmit
```

### Running tests

```bat
:: Run every spec in tests/ on both projects (chromium + mobile-chrome), headless
npx playwright test

:: Same, but show the browser window while tests run
npx playwright test --headed

:: Open Playwright's interactive UI: pick tests, watch them step by step, time-travel through actions
npx playwright test --ui

:: Run with the Playwright Inspector: pauses before each action so you can step through
npx playwright test --debug

:: Run only the desktop Chrome project
npx playwright test --project=chromium

:: Run only the iPhone 13 (mobile-chrome) project
npx playwright test --project=mobile-chrome

:: Run one spec file
npx playwright test tests/home.spec.ts

:: Run only tests whose title contains "home loads"
npx playwright test --grep "home loads"

:: Run everything EXCEPT tests whose title matches "TC0" (skips the AI tests)
npx playwright test --grep-invert "TC0"

:: Disable retries (default is 1) — useful while debugging a failure
npx playwright test --retries=0

:: Run one test at a time instead of in parallel
npx playwright test --workers=1

:: Use a different reporter in the terminal (line = compact one-line progress)
npx playwright test --reporter=line

:: AI tests exactly as CI runs them (needs GROQ_API_KEY)
npx playwright test tests/seadwellers.spec.ts --project=chromium --workers=1

:: LangGraph + Allure agentic tests (TC02 works without a key; TC01 needs GROQ_API_KEY)
npx playwright test tests/agentic-allure.spec.ts --project=chromium
```

### Reports

```bat
:: Open the Playwright HTML report from the last run (playwright-report/)
npx playwright show-report

:: Open a saved trace file (timeline, DOM snapshots, network) from a failed retry
npx playwright show-trace test-results/<test-folder>/trace.zip

:: Build the Allure HTML report from raw allure-results/ (--clean deletes the old report first)
npx allure generate ./allure-results --clean -o ./allure-report

:: Open the generated Allure report in your browser
npx allure open ./allure-report

:: Generate a temporary Allure report and open it in one step
npx allure serve ./allure-results
```

### LangGraph agent as a web service (for n8n)

```bat
:: Go into the AI folder (it has tsx installed)
cd playwright-ai-agent

:: Start the webhook server on http://localhost:4000/webhook/run-qa-agent
npx tsx enterprise-agent.ts
```

```bash
# From another terminal: send a goal to the running agent (POST with a JSON body)
curl -X POST http://localhost:4000/webhook/run-qa-agent -H "Content-Type: application/json" -d "{\"goal\":\"Find the Trips & Rates navigation link\"}"
```

### Code generation

```bat
:: Open a browser and record your clicks as Playwright code
npx playwright codegen https://www.seadwellers.com
```

### Git / GitHub

```bat
:: Show which files changed
git status

:: Stage all changes and commit them with a message
git add -A
git commit -m "Describe the change"

:: Upload commits to GitHub (triggers the Actions workflow on master)
git push origin master

:: Log the GitHub CLI into your account (one-time, opens a browser)
gh auth login --web

:: Store the Groq key as a GitHub Actions secret (prompts for the value)
gh secret set GROQ_API_KEY

:: List recent workflow runs, then watch one live
gh run list
gh run watch

:: Download the HTML report artifact from the latest run
gh run download --name playwright-report
```

### What each file in the project does

| File | Purpose |
|------|---------|
| `package.json` | Lists dependencies and the `npm run …` scripts above (JSON cannot hold comments, so they are explained here) |
| `package-lock.json` | Exact installed versions — generated by npm, never edit by hand |
| `tsconfig.json` | TypeScript type-checking settings |
| `playwright.config.ts` | Test folder, timeouts, retries, reporters, browser projects |
| `pages/*.ts` | Page Object Model classes (locators + actions per page) |
| `tests/*.spec.ts` | The tests |
| `playwright-ai-agent/ai-runner.ts` | Groq LLM drives the browser from plain-English steps |
| `playwright-ai-agent/enterprise-agent.ts` | 4-node LangGraph agent (guardrails + RAG + Groq) and n8n webhook server |
| `playwright-ai-agent/fixtures/ai-heal-fixture.ts` | `healClick` / `healVisible` self-healing helpers |
| `playwright-ai-agent/fixtures/langgraph-healer.ts` | LangGraph graph that finds a replacement locator when one breaks |
| `.github/workflows/playwright-ai.yml` | GitHub Actions: runs AI tests on push / daily and uploads the report |
| `.github/workflows/copilot-setup-steps.yml` | Environment setup for GitHub Copilot's coding agent |
| `Jenkinsfile` | Same AI test run for Jenkins |
| `.env` / `playwright-ai-agent/.env` | Your `GROQ_API_KEY` — git-ignored, never commit |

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
