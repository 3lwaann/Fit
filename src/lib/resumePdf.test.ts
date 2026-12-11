// Tests for the resume PDF layout. Run with:  npm run test:pdf
import { classify, plain, resumeToPdf } from "./resumePdf";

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

const resume = `Jane Doe
jane@example.com | +971 50 000 0000 | Dubai

SUMMARY
Analyst with 3 years of experience.

Experience
Data Analyst | Acme | Dubai | Jan 2022 - Present
- Built dashboards in Power BI.
• Cut report time by 40%.

SKILLS
SQL, Python, Excel`;

const kinds = classify(resume.split("\n")).filter((x) => x.kind !== "blank").map((x) => x.kind);
assert("name first", kinds[0] === "name");
assert("contact line", kinds[1] === "contact");
assert("uppercase heading", kinds[2] === "heading");
assert("plain-word heading", kinds[4] === "heading", kinds.join(","));
assert("role line", kinds[5] === "role", kinds.join(","));
assert("bullets", kinds[6] === "bullet" && kinds[7] === "bullet");
assert("skills line is text", kinds[9] === "text", kinds.join(","));
assert("plain() fixes quotes and dashes", plain("“Led” – team’s **work**") === "\"Led\" - team's work");

const blob = resumeToPdf(resume);
assert("makes a PDF", blob.size > 1000 && blob.type === "application/pdf", `${blob.size} ${blob.type}`);

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
