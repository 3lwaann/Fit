// Tests for putting job-relevant bullets and skills first. Run with:  npx tsx src/lib/tailorOrder.test.ts
import { orderForJob } from "./tailorOrder";

let failed = 0;
let passed = 0;
function assert(name: string, cond: boolean, detail?: string) {
  if (cond) passed++;
  else {
    failed++;
    console.log(`FAIL ${name}${detail ? `: ${detail}` : ""}`);
  }
}

const cv = `Sara Ali
Data Analyst
sara@example.com

SUMMARY
Data analyst who builds reports.

HIGHLIGHTED SKILLS
Tools: Python | Excel | SQL | Power BI
Languages: English | Arabic

EXPERIENCE
Research Intern | Bahrain Fintech Bay | Manama | 2023
- Organized team events
- Analysed payment data in Excel
- Built supplier cost reports in SQL

EDUCATION
BSc Finance | University of Bahrain | 2023`;

const out = orderForJob(cv, ["supplier", "cost", "excel"]);
const lines = out.split("\n");
const exp = lines.indexOf("Research Intern | Bahrain Fintech Bay | Manama | 2023");
assert("best bullet first", lines[exp + 1] === "- Built supplier cost reports in SQL", out);
assert("weak bullet last", lines[exp + 3] === "- Organized team events", out);
assert("skills reordered", out.includes("Tools: Excel | Python | SQL | Power BI"), out);
assert("languages kept last", out.includes("Languages: English | Arabic"));
assert("same lines, nothing added", [...out.split("\n")].sort().join() !== "" && out.split("\n").length === cv.split("\n").length);
assert("same words", out.split(/\s+/).sort().join(" ") === cv.split(/\s+/).sort().join(" "));
assert("no terms, no change", orderForJob(cv, []) === cv);

console.log(`${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
