// Tests for the ATS check. Run with:  npm run test:ats
import { atsScore, extractKeywords } from "./ats";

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

const JD = `Data Analyst. You will use SQL and Python to build dashboards in Power BI.
Strong SQL skills required. Experience with Power BI dashboards and Excel. Python is a plus.
Work with stakeholders to report on sales data. Power BI reporting.`;

const kw = extractKeywords(JD);
assert("finds sql", kw.includes("sql"), kw.join(", "));
assert("finds python", kw.includes("python"));
assert("finds power bi as a phrase", kw.includes("power bi"), kw.join(", "));
assert("drops stopwords", !kw.includes("the") && !kw.includes("experience") && !kw.includes("skills"));

const good = `Jane Doe
jane@example.com | +973 3333 4444
Experience
Data Analyst at Acme. Built Power BI dashboards with SQL and Python. Reported sales data to stakeholders in Excel.
Education
BSc Business
Skills
SQL, Python, Power BI, Excel`;
const r = atsScore(good, JD);
assert("matches keywords in resume", r.matched.includes("sql") && r.matched.includes("power bi"));
assert("email, phone and sections pass", r.checks.slice(0, 5).every((c) => c.ok), JSON.stringify(r.checks));
assert("short resume fails length check", !r.checks[5].ok);
assert("score between 0 and 100", r.score >= 0 && r.score <= 100);

const bad = atsScore("Hello, I like cooking.", JD);
assert("unrelated resume scores low", bad.score < 20, String(bad.score));
assert("missing keywords listed", bad.missing.includes("sql"));
assert("good beats bad", r.score > bad.score);

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
