// Tests for analysis dedup on save. Run with:  npm run test:dedup
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

// Point the DB at a throwaway file BEFORE importing the queries module.
const TMP = path.join(os.tmpdir(), `fitcheck-dedup-${process.pid}-${Date.now()}.db`);
process.env.DATABASE_PATH = TMP;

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

// Minimal report shape (saveAnalysis only reads score.{fit,mustHaveCoverage} + stringifies it).
const report = (fit: number, mhc: number) =>
  ({
    score: { fit, mustHaveCoverage: mhc },
    requirements: [],
    matches: [],
    ceiling: { fit, mustHaveCoverage: mhc },
    oneLineRead: "",
    verdict: { level: "stretch", headline: "", reasoning: "" },
    gaps: [],
    suggestions: [],
    subjectiveTraits: [],
  }) as any;

const base = { jobTitle: "Analyst", company: "Acme", sourceUrl: null, requirements: [] as any };

function cleanup() {
  for (const ext of ["", "-wal", "-shm"]) {
    try {
      fs.rmSync(TMP + ext);
    } catch {
      /* ignore */
    }
  }
}

async function run() {
  const q = await import("./queries");

  // 1) First save inserts.
  const r1 = q.saveAnalysis({ ...base, jdText: "Job description ONE.", report: report(50, 60) });
  assert("first save inserts", r1.updated === false);
  assert("one row after first save", q.listAnalyses().length === 1);

  // 2) Identical re-run updates the same row (no duplicate).
  const r2 = q.saveAnalysis({ ...base, jdText: "Job description ONE.", report: report(80, 90) });
  assert("identical re-run updates, not inserts", r2.updated === true);
  assert("same row id reused", r2.id === r1.id, `r1=${r1.id} r2=${r2.id}`);
  assert("still one row after re-run", q.listAnalyses().length === 1);
  assert("score refreshed in place", q.getAnalysis(r1.id)!.fit_score === 80);

  // 3) A genuinely different JD inserts a new row.
  const r3 = q.saveAnalysis({ ...base, jdText: "A totally different job posting.", report: report(10, 10) });
  assert("different JD inserts new row", r3.updated === false && r3.id !== r1.id);
  assert("two rows now", q.listAnalyses().length === 2);

  // 4) Whitespace-only differences are treated as the same JD.
  const r4 = q.saveAnalysis({ ...base, jdText: "  Job   description\n\n ONE. ", report: report(70, 70) });
  assert("whitespace variant matches existing", r4.updated === true && r4.id === r1.id);
  assert("still two rows total", q.listAnalyses().length === 2);

  cleanup();
  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

run().catch((e) => {
  cleanup();
  console.error(e);
  process.exit(1);
});
