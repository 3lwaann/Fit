// Minimal zero-dependency test runner for the deterministic scoring rubric.
// Run with:  npm run test:scoring
import { computeScore, enforceEvidenceInvariant, deriveGaps, matchValue, finalizeFit } from "./scoring";
import { enforceEvidenceInResume, quoteAppearsInSource } from "./evidence";
import { computeCeiling, buildVerdict } from "./verdict";
import type { Match } from "./types";

let passed = 0;
let failed = 0;

function assert(name: string, cond: boolean, detail?: string) {
  if (cond) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function m(p: Partial<Match>): Match {
  return {
    requirement: "req",
    category: "hard_skill",
    type: "must_have",
    years_required: null,
    verdict: "none",
    evidence: [],
    reasoning: "",
    ...p,
  };
}

// ── Rubric math ──────────────────────────────────────────────────────────────
{
  // 1 must_have strong (w3,s1) + 1 preferred none (w1,s0) = 3 / 4 = 75
  const matches = [
    m({ type: "must_have", verdict: "strong", evidence: ["led a team"] }),
    m({ type: "preferred", verdict: "none" }),
  ];
  const s = computeScore(matches);
  assert("weighted fit = 75", s.fit === 75, `got ${s.fit}`);
  assert("must-have coverage = 100", s.mustHaveCoverage === 100, `got ${s.mustHaveCoverage}`);
}

{
  // 2 must_have: one strong, one none → coverage 50%, fit = 3 / 6 = 50
  const matches = [
    m({ type: "must_have", verdict: "strong", evidence: ["x"] }),
    m({ type: "must_have", verdict: "none" }),
  ];
  const s = computeScore(matches);
  assert("fit = 50 with a missing must-have", s.fit === 50, `got ${s.fit}`);
  assert("must-have coverage = 50", s.mustHaveCoverage === 50, `got ${s.mustHaveCoverage}`);
  assert("mustHaveStrong = 1", s.mustHaveStrong === 1);
}

{
  // partial scores 0.5; must_have partial counts toward coverage but not strong
  const matches = [m({ type: "must_have", verdict: "partial", evidence: ["adjacent"] })];
  const s = computeScore(matches);
  assert("single partial must-have → fit 50", s.fit === 50, `got ${s.fit}`);
  assert("partial counts as covered", s.mustHaveCoverage === 100);
  assert("partial does NOT count as strong", s.mustHaveStrong === 0);
}

// ── Evidence invariant ───────────────────────────────────────────────────────
{
  // "strong" with NO evidence must be downgraded to none before scoring.
  const raw = [m({ type: "must_have", verdict: "strong", evidence: [] })];
  const fixed = enforceEvidenceInvariant(raw);
  assert("no-evidence strong downgraded to none", fixed[0].verdict === "none");
  const s = computeScore(fixed);
  assert("unsupported claim cannot inflate score", s.fit === 0, `got ${s.fit}`);
}

{
  // whitespace-only evidence is treated as no evidence
  const raw = [m({ verdict: "partial", evidence: ["   "] })];
  const fixed = enforceEvidenceInvariant(raw);
  assert("whitespace evidence => none", fixed[0].verdict === "none");
}

// ── Determinism ──────────────────────────────────────────────────────────────
{
  const matches = [
    m({ type: "must_have", verdict: "strong", evidence: ["a"] }),
    m({ type: "preferred", verdict: "partial", evidence: ["b"] }),
    m({ type: "must_have", verdict: "none" }),
  ];
  const a = JSON.stringify(computeScore(matches));
  const b = JSON.stringify(computeScore(matches));
  assert("same input → identical score", a === b);
}

// ── Gap classification ───────────────────────────────────────────────────────
{
  const matches = [
    m({ requirement: "R1", type: "must_have", verdict: "none" }),
    m({ requirement: "R2", type: "preferred", verdict: "partial", evidence: ["x"] }),
    m({ requirement: "R3", type: "must_have", verdict: "strong", evidence: ["y"] }),
  ];
  const gaps = deriveGaps(matches);
  assert("strong is not a gap", !gaps.some((g) => g.requirement === "R3"));
  assert("none => real gap", gaps.find((g) => g.requirement === "R1")?.kind === "real");
  assert("partial => hidden gap", gaps.find((g) => g.requirement === "R2")?.kind === "hidden");
  assert("must-have gap sorted first", gaps[0].requirement === "R1");
}

// ── Evidence-in-resume guardrail (anti-hallucination) ────────────────────────
const RESUME =
  "Jane Doe. Senior Data Analyst at Acme (2019-2024). Built Python ETL pipelines, " +
  "led a team of 3 analysts, expert in SQL and Tableau dashboards.";

{
  // A "strong" match whose cited quote is NOT in the resume must be forced to none → score 0.
  const hallucinated = [
    m({
      type: "must_have",
      verdict: "strong",
      evidence: ["Led a team of 500 astronauts on the Mars colony program"],
    }),
  ];
  const fixed = enforceEvidenceInResume(hallucinated, RESUME);
  assert("hallucinated quote forced to none", fixed[0].verdict === "none");
  assert("hallucinated evidence stripped", fixed[0].evidence.length === 0);
  assert("hallucinated match scores 0", computeScore(fixed).fit === 0, `got ${computeScore(fixed).fit}`);
}

{
  // A real verbatim quote survives and still scores.
  const real = [m({ type: "must_have", verdict: "strong", evidence: ["Built Python ETL pipelines"] })];
  const fixed = enforceEvidenceInResume(real, RESUME);
  assert("real quote survives", fixed[0].verdict === "strong");
  assert("real quote scores 100", computeScore(fixed).fit === 100);
}

{
  // A close paraphrase (high token overlap) survives the fuzzy check.
  const paraphrase = [m({ verdict: "strong", evidence: ["led a team of three analysts"] })];
  const fixed = enforceEvidenceInResume(paraphrase, RESUME);
  assert("close paraphrase survives fuzzy match", fixed[0].verdict === "strong");
}

{
  // Mixed evidence: keep the real quote, drop the fabricated one, verdict stays.
  const mixed = [
    m({ verdict: "strong", evidence: ["expert in SQL and Tableau", "ran the Olympic marketing campaign"] }),
  ];
  const fixed = enforceEvidenceInResume(mixed, RESUME);
  assert("verified quote retained", fixed[0].evidence.includes("expert in SQL and Tableau"));
  assert("fabricated quote dropped", !fixed[0].evidence.some((e) => e.includes("Olympic")));
  assert("partially-verified match keeps verdict", fixed[0].verdict === "strong");
}

{
  assert("quoteAppearsInSource: substring true", quoteAppearsInSource("SQL and Tableau", "expert in sql and tableau dashboards"));
  assert("quoteAppearsInSource: unrelated false", !quoteAppearsInSource("quantum cryptography research", "expert in sql and tableau dashboards"));
}

// ── Realistic ceiling ────────────────────────────────────────────────────────
{
  // partial (closeable) → counts as strong at the ceiling; none stays 0.
  const matches = [
    m({ type: "must_have", verdict: "partial", evidence: ["adjacent"] }),
    m({ type: "must_have", verdict: "none" }),
  ];
  const cur = computeScore(matches);
  const ceil = computeCeiling(matches);
  assert("current fit reflects partial", cur.fit === 25, `got ${cur.fit}`); // (3*0.5 + 0)/6 = .25
  assert("ceiling surfaces the partial", ceil.fit === 50, `got ${ceil.fit}`); // (3*1 + 0)/6 = .5
  assert("ceiling leaves real gap at zero", ceil.fit < 100);
}

{
  // No real gaps → ceiling is 100.
  const matches = [
    m({ type: "must_have", verdict: "partial", evidence: ["x"] }),
    m({ type: "preferred", verdict: "partial", evidence: ["y"] }),
  ];
  assert("ceiling = 100 when nothing is a real gap", computeCeiling(matches).fit === 100);
}

// ── Apply verdict (driven by what's missing, never a hard block) ──────────────
{
  // Pivot case: most hard must-haves have no evidence, ceiling stays low.
  const matches = [
    m({ requirement: "FMCG experience", type: "must_have", verdict: "none" }),
    m({ requirement: "In-store promotions", type: "must_have", verdict: "none" }),
    m({ requirement: "Trade marketing", type: "must_have", verdict: "none" }),
    m({ requirement: "Prepare reports", type: "preferred", verdict: "strong", evidence: ["built reports"] }),
  ];
  const v = buildVerdict(matches, computeScore(matches), computeCeiling(matches));
  assert("pivot → rewrite won't close", v.level === "rewrite_wont_close", `got ${v.level}`);
  assert("verdict names a missing must-have", v.reasoning.includes("FMCG"));
  assert("verdict is never a hard block", !/don't apply|do not apply/i.test(v.headline + v.reasoning));
}

{
  // Everything met → strong, apply now.
  const matches = [
    m({ type: "must_have", verdict: "strong", evidence: ["a"] }),
    m({ type: "must_have", verdict: "strong", evidence: ["b"] }),
  ];
  const v = buildVerdict(matches, computeScore(matches), computeCeiling(matches));
  assert("all strong → strong verdict", v.level === "strong");
}

{
  // Closeable: partials only, no real gaps → reachable strong via rewrite.
  const matches = [
    m({ type: "must_have", verdict: "partial", evidence: ["x"] }),
    m({ type: "must_have", verdict: "strong", evidence: ["y"] }),
  ];
  const v = buildVerdict(matches, computeScore(matches), computeCeiling(matches));
  assert("closeable, no real gaps → strong (after surfacing)", v.level === "strong", `got ${v.level}`);
}

// ── Strength-based scoring ──
{
  console.log("\nStrength (0-100) per requirement:");
  assert("no strength → verdict default", matchValue(m({ verdict: "strong" })) === 1);
  assert("strength used", matchValue(m({ verdict: "strong", strength: 72 })) === 0.72);
  assert("partial capped at 60", matchValue(m({ verdict: "partial", strength: 95 })) === 0.6);
  assert("none is always 0", matchValue(m({ verdict: "none", strength: 80 })) === 0);
  const sc = computeScore([
    m({ type: "must_have", verdict: "strong", strength: 80, evidence: ["x"] }),
    m({ type: "preferred", verdict: "strong", strength: 90, evidence: ["y"] }),
  ]);
  assert("all-strong is no longer an automatic 100", sc.fit === 83, String(sc.fit)); // (3*80+90)/4 = 82.5
}

// ── Final fit: keywords blended in, missing must-haves cap it ──
{
  console.log("\nFinal fit:");
  const allStrong = computeScore([
    m({ type: "must_have", verdict: "strong", evidence: ["x"] }),
    m({ type: "must_have", verdict: "strong", evidence: ["y"] }),
  ]);
  const f = finalizeFit(allStrong, 60);
  assert("perfect requirements + 60% keywords → 90, not 100", f.fit === 90, String(f.fit));
  assert("keeps the parts", f.requirementFit === 100 && f.keywordFit === 60 && f.mustHaveCap === undefined);

  const oneMissing = computeScore([
    m({ type: "must_have", verdict: "strong", evidence: ["x"] }),
    m({ type: "must_have", verdict: "strong", evidence: ["x"] }),
    m({ type: "must_have", verdict: "none" }),
    m({ type: "preferred", verdict: "strong", evidence: ["x"] }),
  ]);
  const g = finalizeFit(oneMissing, 100);
  assert("one missing must-have caps at 75", g.fit === 75 && g.mustHaveCap === 75, `${g.fit} ${g.mustHaveCap}`);

  const allMissing = computeScore([m({ type: "must_have", verdict: "none" }), m({ type: "must_have", verdict: "none" }), m({ type: "preferred", verdict: "strong", evidence: ["x"] })]);
  const h = finalizeFit(allMissing, 90);
  assert("all must-haves missing caps at 35", h.fit <= 35, String(h.fit));
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
