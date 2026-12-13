// Tests for the resume PDF layout. Run with:  npm run test:pdf
import { cvFileName, nameFromResume, classify, plain, resumeName, resumeToPdf } from "./resumePdf";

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
assert("name in capitals, underscores become spaces", resumeName("ali_nadeer") === "ALI NADEER", resumeName("ali_nadeer"));
assert("name with dot joiner", resumeName("ali.nadeer") === "ALI NADEER", resumeName("ali.nadeer"));
assert("initial kept", resumeName("J. Smith") === "J. SMITH", resumeName("J. Smith"));
assert("classify cleans the name line", classify(["ali_nadeer", "Analyst"])[0].text === "ALI NADEER");
assert("contact line", kinds[1] === "contact");
assert("uppercase heading", kinds[2] === "heading");
assert("plain-word heading", kinds[4] === "heading", kinds.join(","));
assert("role line", kinds[5] === "role", kinds.join(","));
assert("bullets", kinds[6] === "bullet" && kinds[7] === "bullet");
assert("skills line is text", kinds[9] === "text", kinds.join(","));
assert("plain() fixes quotes and dashes", plain("“Led” – team’s **work**") === "\"Led\" - team's work");

const blob = resumeToPdf(resume);
assert("makes a PDF", blob.size > 1000 && blob.type === "application/pdf", `${blob.size} ${blob.type}`);


assert("cv file name", cvFileName("Ali Nadeer") === "ali_nadeer_cv.pdf", cvFileName("Ali Nadeer"));
assert("cv file name tidies spaces and accents", cvFileName("  José  O'Brien ") === "jose_o_brien_cv.pdf", cvFileName("  José  O'Brien "));
assert("cover letter file name", cvFileName("ali nadeer", "cover_letter") === "ali_nadeer_cover_letter.pdf");
assert("no name", cvFileName("") === "cv.pdf");
assert("Arabic name kept", cvFileName("علي نادر") === "علي_نادر_cv.pdf", cvFileName("علي نادر"));
assert("name from resume", nameFromResume("\nJane Doe\njane@x.com") === "Jane Doe" && nameFromResume("jane@x.com | 050") === "");

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
