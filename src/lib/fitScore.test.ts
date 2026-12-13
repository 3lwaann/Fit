// Tests for the no-AI fit score. Run with:  npx tsx src/lib/fitScore.test.ts
import { buildFitProfile, estimateFit, jobLevel } from "./fitScore";

let failed = 0;
let passed = 0;
function assert(name: string, cond: boolean, detail?: string) {
  if (cond) passed++;
  else {
    failed++;
    console.log(`FAIL ${name}${detail ? `: ${detail}` : ""}`);
  }
}

const resume = `Sara Ali
Business Research and Data Analysis | Business Development Analyst
Manama, Bahrain | sara@example.com

SUMMARY
Business Development Analyst who turns market research into reports with Excel and SQL.

EXPERIENCE
Business Development Analyst | Acme | Manama | 2024 - Present
- Built market research reports for 5 projects
Research Intern | Bahrain Fintech Bay | Manama | 2023
- Analysed payment data

EDUCATION
BSc Banking and Finance | University of Bahrain | 2023
`;

const p = buildFitProfile(resume);
const fit = (t: string) => estimateFit(t, p);
const show = (t: string) => JSON.stringify(fit(t));

assert("same job scores high", fit("Business Development Analyst")!.label === "High", show("Business Development Analyst"));
assert("data analyst high", fit("Data Analyst")!.score >= 70, show("Data Analyst"));
assert("buyer is low", fit("Procurement Buyer")!.label === "Low", show("Procurement Buyer"));
assert("buyer below analyst", fit("Project Buyer Trainee")!.score < fit("Business Analyst")!.score);
assert("director capped", fit("Director of Business Development")!.score <= 55, show("Director of Business Development"));
assert("director flagged", fit("Director of Business Development")!.tooSenior);
assert("internship ok", fit("Finance Internship")!.score >= 60, show("Finance Internship"));
assert("general application has no score", fit("General Application") === null);
assert("nurse is low", fit("Registered Nurse")!.label === "Low", show("Registered Nurse"));
assert("buyer trainee is low", fit("Project Buyer Trainee")!.label === "Low", show("Project Buyer Trainee"));
assert("never above 90", fit("Senior Business Development Analyst")!.score <= 90);
assert("levels", jobLevel("Senior Analyst") === 3 && jobLevel("Graduate Program") === 0 && jobLevel("Analyst") === 2);
assert("scores in range", ["Accountant", "Operations Specialist", "BI Developer"].every((t) => { const s = fit(t)?.score ?? 50; return s >= 0 && s <= 100; }));

console.log(`${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
