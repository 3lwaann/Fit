// Tests for the optional Master Profile Bank. Run with:  npm run test:bank
import { bankToPrompt, detectBankUsed, emptyBank, isBankEmpty, normalizeBank, splitSkills } from "./bank";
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

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
