# Sea Dwellers — Playwright + POM + Allure (Interview Demo)

Live target: **https://www.seadwellers.com/**

Read-only smoke suite: home, Trips & Rates, trip detail booking UI (no submit), contact details, mobile viewport. Built for interview walkthroughs of **Page Object Model** and **Allure** reporting.

## Stack

- TypeScript + `@playwright/test`
- Page Objects in `pages/`
- Specs in `tests/`
- `allure-playwright` reporter → `allure-results/` → HTML via `allure-commandline`

## Windows-friendly setup

```bat
cd examples\seadwellers-playwright-pom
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

See also: `docs/seadwellers-playwright-commands.md` (one-pager with exact `npx` commands).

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
5. **Contact** — phone, email, address visible (no form spam)
6. **Mobile** — iPhone 13 project: home + rates smoke

## Safety constraints

- No real bookings, payments, account creation, or contact form spam
- Contact page is **details-only** (phone / email / address) — no form submit
- Cookie banner dismissed via `pages/helpers.ts` so clicks are not blocked
- No secrets in the repo
- Live-site caveat: content/CTA copy can change; prefer role/text locators and soft asserts
- `mobile-chrome` uses iPhone 13 viewport on **Chromium** (avoids WebKit install)

## Project layout

```
seadwellers-playwright-pom/
  pages/           # Page Object Model
  tests/           # Specs
  playwright.config.ts
  package.json
  README.md
```
