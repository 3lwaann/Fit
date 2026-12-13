// Tests for the optional Master Profile Bank. Run with:  npm run test:bank
import { bankToPrompt, detectBankUsed, emptyBank, isBankEmpty, normalizeBank, profileToResume, splitSkills } from "./bank";
import { rawToBank } from "./structure";
import { classify } from "./resumePdf";
import { validateRewrite } from "./rewriteGuard";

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

// Empty and junk input never break anything
assert("empty bank is empty", isBankEmpty(emptyBank()));
assert("null becomes an empty bank", isBankEmpty(normalizeBank(null)));
assert("junk becomes an empty bank", isBankEmpty(normalizeBank({ skills: "x", entries: 5, identity: [] })));
assert("empty bank gives no prompt", bankToPrompt(emptyBank()) === "");
assert("blank entries still count as empty", isBankEmpty(normalizeBank({ entries: [{ title: " ", bullets: "" }] })));

// Skills
assert("bulk paste splits", JSON.stringify(splitSkills("Python, SQL; Excel\n- Tableau\n\n")) === '["Python","SQL","Excel","Tableau"]');
const dup = normalizeBank({ skills: [{ name: "SQL" }, { name: "sql" }, { name: "Python", category: "Languages", level: "Expert", years: 3 }] });
assert("duplicate skills removed", dup.skills.length === 2);
assert("bad category becomes Other", dup.skills[0].category === "Other" && dup.skills[1].category === "Languages");
const many = normalizeBank({ skills: Array.from({ length: 150 }, (_, i) => ({ name: `Skill ${i}` })) });
assert("150 skills are kept", many.skills.length === 150);

// Prompt text
const bank = normalizeBank({
  identity: { headline: "Data analyst" },
  summaries: [{ label: "Data", text: "Analyst who turns data into decisions." }],
  skills: [
    { name: "Power BI", category: "Tools", level: "Advanced" },
    { name: "Forecasting", category: "Domain knowledge" },
    { name: "Python", category: "Languages" },
  ],
  entries: [
    { kind: "Project", title: "Sales Forecast Model", org: "University", start: "2023", end: "2023", bullets: "- Built a forecast in Python\n- Cut error by 12%", tags: ["forecasting"] },
  ],
  credentials: [{ kind: "Certification", name: "Google Data Analytics Certificate", issuer: "Coursera", date: "2024" }],
  extras: { languages: "English, Arabic" },
});
const prompt = bankToPrompt(bank);
assert("prompt has every section", ["SUMMARY VERSIONS", "SKILLS", "Tools: Power BI Advanced", "EXPERIENCE AND PROJECTS", "Sales Forecast Model", "Google Data Analytics", "Languages spoken"].every((t) => prompt.includes(t)), prompt);
assert("prompt is capped", bankToPrompt(many, 200).length < 260);

// What was used
const resume = `Jane Doe
jane@x.com

EXPERIENCE
Data Analyst | Acme | 2022 - 2024
- Built weekly reports in Python

SKILLS
Python, Excel`;
const tailored = `Jane Doe
jane@x.com

SUMMARY
Data analyst with Python, Power BI and forecasting skills.

EXPERIENCE
Data Analyst | Acme | 2022 - 2024
- Delivered weekly KPI reporting in Python

PROJECTS
Sales Forecast Model | University | 2023
- Built a forecast in Python that cut error by 12%

CERTIFICATIONS
Google Data Analytics Certificate | Coursera | 2024

SKILLS
Python, Power BI, Forecasting, Excel`;
const used = detectBankUsed(resume, bank, tailored);
assert("new bank skills detected", JSON.stringify(used.skills) === '["Power BI","Forecasting"]', JSON.stringify(used.skills));
assert("skills already on the CV aren't counted", !used.skills.includes("Python"));
assert("bank project and certificate detected", used.items.includes("Sales Forecast Model at University") && used.items.includes("Google Data Analytics Certificate"), JSON.stringify(used.items));
assert("nothing used when the bank isn't used", detectBankUsed(resume, bank, resume).skills.length === 0 && detectBankUsed(resume, bank, resume).items.length === 0);

// The fact check accepts bank facts, and still rejects made-up ones
assert("bank dates pass the fact check", validateRewrite(`${resume}\n\n${prompt}`, tailored).ok, JSON.stringify(validateRewrite(`${resume}\n\n${prompt}`, tailored).violations));
assert("without the bank, its dates fail", !validateRewrite(resume, tailored).ok);
assert("made-up year still fails with a bank", !validateRewrite(`${resume}\n\n${prompt}`, tailored.replace("2023", "2019")).ok);

// ─── Profile → resume, and resume → profile sections ─────────────────────────
{
  const raw = `Sara Ali
sara@mail.com | Manama

SUMMARY
Analyst who likes data.

RELEVANT EXPERIENCE
Research Intern | Bahrain Fintech Bay | 2023
- Analysed payment data

PROJECTS
Budget App | Personal | 2022
- Built a budget tracker`;
  // The AI wrongly calls the internship a project and the app a job: code puts them back.
  const b = rawToBank(
    {
      identity: { email: "sara@mail.com", location: "Manama" },
      summary: "Analyst who likes data.",
      entries: [
        { kind: "Project", title: "Research Intern", org: "Bahrain Fintech Bay", start: "2023", bullets: ["- Analysed payment data"] },
        { kind: "Work", title: "Budget App", org: "Personal", start: "2022", bullets: ["Built a budget tracker"] },
      ],
      skills: [{ name: "Python", category: "Languages" }],
      credentials: [{ kind: "Degree", name: "BSc Finance", issuer: "UOB", date: "2024" }],
      languages: "Arabic, English",
    },
    raw,
  );
  assert("internship under Experience becomes Work", b.entries[0].kind === "Work", b.entries[0].kind);
  assert("item under Projects becomes Project", b.entries[1].kind === "Project", b.entries[1].kind);
  assert("bullet marks are stripped", b.entries[0].bullets === "Analysed payment data");

  const cv = profileToResume(b, "Sara Ali");
  const order = ["SUMMARY", "HIGHLIGHTED SKILLS", "EXPERIENCE", "PROJECTS", "EDUCATION"].map((h) => cv.split("\n").indexOf(h));
  assert("sections in order", order.every((n, i) => n > 0 && (i === 0 || n > order[i - 1])), JSON.stringify(order));
  assert("role line has title, org and date", cv.includes("Research Intern | Bahrain Fintech Bay | 2023"));
  assert("contact line", cv.split("\n")[1] === "Manama | sara@mail.com");
  assert("spoken languages under skills", cv.includes("Languages: Arabic, English"));
  assert("programming languages named clearly", cv.includes("Programming Languages: Python"));
  const kinds = classify(cv.split("\n"));
  assert("PDF layout reads name and headings", kinds[0].kind === "name" && kinds.some((l) => l.kind === "heading" && l.text === "EXPERIENCE"));
  assert("empty profile gives just the name", profileToResume(normalizeBank({}), "Sara") === "Sara");
  assert("underscore name cleaned", profileToResume(normalizeBank({}), "ali_nadeer") === "Ali Nadeer", profileToResume(normalizeBank({}), "ali_nadeer"));
}

// "Other" items get their own headings; school goes under Education
{
  const b = normalizeBank({
    entries: [{ kind: "Other", other: "Publications", title: "Paper on payments", bullets: "Published in a journal" }],
    credentials: [
      { kind: "School", name: "IB Diploma", issuer: "Bahrain School", date: "2020" },
      { kind: "Other", other: "Diploma", name: "Diploma in Banking", issuer: "BIBF" },
    ],
    skills: [{ name: "Arabic calligraphy", category: "Other", other: "Creative" }, { name: "Chess", category: "Other" }],
  });
  const cv = profileToResume(b, "Sara");
  assert("other entry under its own heading", /PUBLICATIONS\nPaper on payments/.test(cv), cv);
  assert("school under Education", /EDUCATION\nIB Diploma \| Bahrain School \| 2020/.test(cv), cv);
  assert("other credential under its own heading", /DIPLOMA\nDiploma in Banking \| BIBF/.test(cv));
  assert("other skill groups named (with | between items)", /Creative: Arabic calligraphy/.test(cv));
  assert("other skill groups named", cv.includes("Creative: Arabic calligraphy") && cv.includes("Other: Chess"));
}

// Newest first, education inline, skills with | between items
{
  const b = normalizeBank({
    entries: [
      { kind: "Work", title: "Old Job", org: "A", start: "Jan 2019", end: "Dec 2019" },
      { kind: "Work", title: "Current Job", org: "B", start: "Mar 2023", end: "Present" },
      { kind: "Work", title: "Mid Job", org: "C", start: "Feb 2021", end: "Jun 2022" },
    ],
    credentials: [{ kind: "Degree", name: "BSc Finance", issuer: "UOB", date: "2024", details: "GPA 3.7" }],
    skills: [{ name: "SQL", category: "Tools" }, { name: "Excel", category: "Tools" }],
    identity: { nationality: "Bahraini", phone: "+973 1111", headline: "Data Analyst | Fintech" },
  });
  const cv = profileToResume(b, "Sara");
  assert("reverse chronological", cv.indexOf("Current Job") < cv.indexOf("Mid Job") && cv.indexOf("Mid Job") < cv.indexOf("Old Job"));
  assert("education detail inline", cv.includes("BSc Finance | UOB | 2024 (GPA 3.7)"));
  assert("skills joined with |", cv.includes("Tools: SQL | Excel"));
  assert("titles then nationality line", cv.split("\n")[1] === "Data Analyst | Fintech" && cv.split("\n")[2].startsWith("Bahraini | +973 1111"));
  const kinds = classify(cv.split("\n"));
  assert("skills line isn't styled as a role", kinds.find((l) => l.text.startsWith("Tools:"))?.kind === "text");
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
