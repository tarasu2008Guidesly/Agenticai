#!/usr/bin/env node
// Groups failing Playwright tests by root cause so one break shows up once
// instead of twenty times. Deterministic: no AI, no network, no dependencies.
//
//   node tools/triage.mjs                      # after a run
//   node tools/triage.mjs --json               # machine-readable
//   node tools/triage.mjs path/to/results.json
import fs from 'node:fs';

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const file = args.find((a) => !a.startsWith('--')) || 'test-results/results.json';

if (!fs.existsSync(file)) {
  console.error(`No results at ${file}. Run the suite first, or pass the path.`);
  process.exit(2);
}

// --- collect failures -------------------------------------------------------
const report = JSON.parse(fs.readFileSync(file, 'utf8'));
const failures = [];
const walk = (suite, trail = []) => {
  const here = suite.title ? [...trail, suite.title] : trail;
  for (const spec of suite.specs || []) {
    for (const t of spec.tests || []) {
      const last = (t.results || [])[t.results.length - 1];
      if (!last || last.status === 'passed' || last.status === 'skipped') continue;
      const err = last.error || (last.errors || [])[0] || {};
      failures.push({
        test: [...here, spec.title].join(' › '),
        file: spec.file || suite.file || '',
        line: spec.line,
        status: last.status,
        retries: (t.results || []).length - 1,
        message: String(err.message || last.status || '').replace(/\u001b\[\d+m/g, ''),
        stack: String(err.stack || '').replace(/\u001b\[\d+m/g, ''),
      });
    }
  }
  for (const child of suite.suites || []) walk(child, here);
};
for (const s of report.suites || []) walk(s);

// --- one signature per root cause -------------------------------------------
// Strip everything that changes run to run, so the same break keys the same way.
function signature(f) {
  let m = f.message
    .split('\n')
    .slice(0, 4)
    .join(' ')
    .replace(/\d{4}-\d{2}-\d{2}T[\d:.]+Z?/g, '<time>')
    .replace(/0x[0-9a-f]+/gi, '<addr>')
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<uuid>')
    .replace(/:\d{2,5}\b/g, ':<port>')
    .replace(/\b\d+(\.\d+)?m?s\b/g, '<dur>')
    .replace(/\b\d+\b/g, '<n>')
    .replace(/\s+/g, ' ')
    .trim();
  return `${kind(f)}|${m.slice(0, 180)}`;
}

// A first guess at who owns it. Rules only — deliberately conservative.
function kind(f) {
  const t = `${f.message}\n${f.stack}`.toLowerCase();
  if (/timeout .*exceeded|exceeded while waiting|navigation timeout/.test(t)) return 'TIMEOUT';
  if (/strict mode violation|resolved to \d+ elements/.test(t)) return 'LOCATOR_AMBIGUOUS';
  if (/waiting for locator|element is not visible|not attached to the dom|no element matches/.test(t)) return 'LOCATOR_BROKEN';
  if (/net::err|econnrefused|enotfound|socket hang up|502|503|504/.test(t)) return 'ENVIRONMENT';
  if (/expect\(|tohave|tobe|assertion/.test(t)) return 'ASSERTION';
  return 'OTHER';
}

const OWNER = {
  TIMEOUT: 'app slow, or the wait is wrong — check the app first',
  LOCATOR_AMBIGUOUS: 'test — the locator matches more than one element',
  LOCATOR_BROKEN: 'app changed, or the locator is stale — likely a real UI change',
  ENVIRONMENT: 'environment — the site or network did not answer',
  ASSERTION: 'app behaviour differs from what the test expects — triage as a bug first',
  OTHER: 'unclassified — read the trace',
};

const groups = new Map();
for (const f of failures) {
  const sig = signature(f);
  if (!groups.has(sig)) groups.set(sig, { sig, kind: kind(f), tests: [], sample: f });
  groups.get(sig).tests.push(f);
}
const ordered = [...groups.values()].sort((a, b) => b.tests.length - a.tests.length);
const flaky = failures.filter((f) => f.retries > 0).length;

// --- report ------------------------------------------------------------------
if (asJson) {
  console.log(JSON.stringify({ failures: failures.length, groupCount: ordered.length, flaky, groups: ordered.map((g) => ({ kind: g.kind, count: g.tests.length, owner: OWNER[g.kind], tests: g.tests.map((t) => t.test), message: g.sample.message.split('\n')[0] })) }, null, 2));
  process.exit(0);
}

if (!failures.length) {
  console.log('All green — nothing to triage.');
  process.exit(0);
}

console.log(`\n${failures.length} failing test(s) from ${ordered.length} root cause(s)` + (flaky ? `, ${flaky} passed only on retry` : '') + '\n');
ordered.forEach((g, i) => {
  console.log(`${i + 1}. [${g.kind}] ${g.tests.length} test(s) — ${OWNER[g.kind]}`);
  console.log(`   ${g.sample.message.split('\n')[0].slice(0, 160)}`);
  for (const t of g.tests.slice(0, 5)) console.log(`   • ${t.test}  (${t.file}:${t.line || '?'})`);
  if (g.tests.length > 5) console.log(`   • …and ${g.tests.length - 5} more`);
  console.log('');
});
console.log(`Fix the first group to clear ${ordered[0].tests.length} of ${failures.length} failures.\n`);
