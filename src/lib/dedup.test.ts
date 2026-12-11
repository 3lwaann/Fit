// Tests for analysis dedup on save. Run with:  npm run test:dedup
import { upsert, type NewAnalysis } from "./store";
import type { SavedAnalysis } from "./types";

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

const input = (jdText: string, fit: number): NewAnalysis =>
  ({ jobTitle: "Analyst", company: "Acme", sourceUrl: null, jdText, report: { score: { fit } } }) as any;

let list: SavedAnalysis[] = [];

// 1) First save inserts.
const r1 = upsert(list, input("Job description ONE.", 50));
list = r1.list;
assert("first save inserts", r1.updated === false);
assert("one row after first save", list.length === 1);

// 2) Identical re-run updates the same row (no duplicate).
const r2 = upsert(list, input("Job description ONE.", 80));
list = r2.list;
assert("identical re-run updates, not inserts", r2.updated === true);
assert("same id reused", r2.id === r1.id, `r1=${r1.id} r2=${r2.id}`);
assert("still one row after re-run", list.length === 1);
assert("score refreshed in place", list[0].report.score.fit === 80);

// 3) A genuinely different JD inserts a new row.
const r3 = upsert(list, input("A totally different job posting.", 10));
list = r3.list;
assert("different JD inserts new row", r3.updated === false && r3.id !== r1.id);
assert("two rows now", list.length === 2);

// 4) Whitespace-only differences are treated as the same JD.
const r4 = upsert(list, input("  Job   description\n\n ONE. ", 70));
list = r4.list;
assert("whitespace variant matches existing", r4.updated === true && r4.id === r1.id);
assert("still two rows total", list.length === 2);

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
