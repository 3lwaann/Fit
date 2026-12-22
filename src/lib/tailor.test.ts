// Tests for tailoring: whatever the job, the CV must stay true, complete and on the page.
import { readFileSync } from "fs";
import { buildPlan, canTailor, cvAsText, fingerprint, newState, parseCv, planText, polishBody, readJob, type Plan, type TailorState } from "./tailor";
import { checkLine, checkSummary } from "./lineGuard";
import { checkPolish } from "./polish";
import { postLines } from "./jobPost";
import { parseMeaning } from "./library/meaning";
import { findSkills, provenBy } from "./library/skills";
import { unknownSkills, validateRewrite } from "./rewriteGuard";
import { resumePages } from "./resumePdf";

let passed = 0;
let failed = 0;
function assert(name: string, cond: boolean, detail?: string) {
  if (cond) passed++;
  else {
    failed++;
    console.error(`  ✗ ${name}${detail ? `: ${detail}` : ""}`);
  }
}
const file = readFileSync("public/meaning-v1.bin");
const meaning = parseMeaning(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer);

// Made-up people.
const GRAD = `Sara Ali
Data Analyst | Business Informatics Graduate
Manama, Bahrain | +973 3300 0000 | sara@example.com

SUMMARY
Graduate who likes data and business.

HIGHLIGHTED SKILLS
Programming Languages: Python | PostgreSQL
Tools: MS Excel | Power BI | Tableau | Canva | Jira
Domain Knowledge: Financial analysis | Market research | AML | Process mapping
Soft Skills: Teamwork | Communication
Languages: English (fluent) | Arabic (native)

EXPERIENCE
Research Intern | Gulf Fintech Lab | Manama | Jun 2024 - Dec 2024
- Responsible for collecting data on 40 fintech companies in order to support a market report.
- Helped the team prepare weekly reports for managers
- Organized office events and welcomed visitors
- Built a Power BI dashboard that tracked startup funding across 6 countries
- Conducted competitor analysis of digital wallets

Operations Intern | Harbor Bank | Manama | Jan 2023 - May 2023
- Reconciled daily card transactions in MS Excel and flagged errors
- Assisted with customer queries at the front desk
- Mapped the account opening process and suggested 3 fixes
- Filed documents

PROJECTS
Customer Churn Model | Python, scikit-learn | 2024
- Trained a random forest model on 7,000 customer records with 81% accuracy
- Cleaned and joined 4 data tables using pandas

Sales Dashboard | Tableau | 2023
- Built an interactive sales dashboard for a retail dataset
- Wrote SQL queries to summarize monthly revenue

Library App | Java | 2022
- Developed a simple desktop app for book loans

Travel Blog | WordPress | 2021
- Wrote 12 articles on places to visit

EDUCATION
BSc Business Informatics | University of Bahrain | 2020 - 2024
High School Diploma | Sacred School | 2020

CERTIFICATIONS
Google Data Analytics | Coursera | 2024
First Aid | Red Crescent | 2022

INTERESTS
Chess, football`;
const ACCOUNTANT = `Omar Khan
omar@example.com | +973 3600 1111

Professional Summary
Accountant with 6 years of experience in retail and trading companies.

Work Experience
Senior Accountant
Delta Trading Co, Manama
Jan 2021 - Present
• Manage accounts payable and receivable for 3 branches
• Prepare month-end closing and VAT returns
• Supervise 2 junior accountants
Accountant, Bright Retail
Mar 2018 - Dec 2020
• Prepare bank reconciliations and journal entries
• Processed payroll for 85 staff
• Was responsible for handling supplier invoices

Education
Bachelor of Commerce, University of Karachi, 2017

Skills
QuickBooks, Tally ERP, Advanced Excel, IFRS, VAT, payroll

Languages
English, Urdu, Hindi`;
const JOBS: [string, string, string][] = [
  [
    "Business Analyst (Remote)",
    "Acme Payments",
    "About us\nAcme is a leading fintech.\n\nResponsibilities\n- Gather business requirements and write BRDs\n- Map processes and suggest process improvements\n- Build dashboards in Power BI and report KPIs to management\n\nRequirements\n- Strong SQL and Microsoft Excel\n- Knowledge of payments and reconciliation\n- Jira and Confluence\n\nNice to have\n- Python\n- Knowledge of AML/KYC\n\nBenefits\n- Health insurance, travel allowance",
  ],
  [
    "Data Scientist",
    "Nova",
    "We are hiring a Data Scientist. You must have Python, scikit-learn, pandas and SQL. Experience with machine learning models is required. TensorFlow is a plus. AWS preferred.",
  ],
  [
    "Customer Service Representative",
    "Blue Telecom",
    "Answer customer enquiries by phone and email, resolve complaints, update the CRM and keep records. Requirements: fluent English and Arabic, Microsoft Office. Salesforce is an advantage.",
  ],
  ["Financial Accountant", "Kite", "Handle general ledger, month end closing, financial reporting under IFRS and variance analysis. Use SAP or Oracle. CPA preferred."],
  ["Marketing Coordinator", "Bloom", "Plan social media content, run events and write articles. Canva and Google Analytics needed."],
  ["Nurse", "City Hospital", "Give medication, monitor vital signs and keep patient records."],
  ["Astronaut", "", "Fly to space."],
];
const plan = (cv: string, [jobTitle, company, jdText]: [string, string, string], patch: Partial<TailorState> = {}, m: typeof meaning | null = meaning): Plan =>
  buildPlan({ cvText: cv, jobTitle, company, jdText, measure: resumePages, meaning: m }, { ...newState(cv), ...patch });
const wordsIn = (t: string) => t.match(/[\p{L}\d@.%+]{3,}/gu) ?? [];
const numbers = (t: string) => (t.replace(/(\d),(?=\d{3})/g, "$1").match(/\d+/g) ?? []) as string[];

// ── Reading a CV ──
const g = parseCv(GRAD);
const a = parseCv(ACCOUNTANT);
assert("reads the name, titles and contact", g.name === "Sara Ali" && g.titles.length === 2 && g.contact.length === 1);
assert("reads every section", g.sections.map((s) => s.kind).join() === "summary,skills,experience,projects,education,certs,interests", g.sections.map((s) => s.kind).join());
assert("reads roles and bullets", g.sections[2].entries.map((e) => e.bullets.length).join() === "5,4");
assert("joins a role spread over three lines", a.sections[1].entries[0].header === "Senior Accountant | Delta Trading Co, Manama | Jan 2021 - Present", a.sections[1].entries[0].header);
assert("knows which role is current", a.sections[1].entries[0].current === true && a.sections[1].entries[1].current === false);
assert("says when a CV can't be read", canTailor(g) && canTailor(a) && !canTailor(parseCv("Jane Doe\njane@x.com\nEXPERIENCE\nAnalyst")) && !canTailor(parseCv("")));

// ── Reading a job post ──
const lines = postLines(JOBS[0][2]);
assert(
  "a task is not taken for a heading",
  lines.some((l) => l.text.includes("Gather business requirements") && l.part === "duty"),
);
assert(
  "parts of the post are told apart",
  lines.some((l) => l.text.includes("SQL") && l.part === "must") &&
    lines.some((l) => l.text.includes("Python") && l.part === "nice") &&
    lines.every((l) => !l.text.includes("allowance") || l.part === "skip"),
);
const ba = readJob(...JOBS[0]);
assert("finds the kind of job", ba.family.id === "business-analysis" || /business/i.test(ba.family.name), ba.family.id);
assert("asks are split into single requests", ba.asks.some((x) => x.text === "write BRDs") && !ba.asks.some((x) => /allowance|leading fintech/.test(x.text)), ba.asks.map((x) => x.text).join(" / "));

// ── The rules that hold for every CV and every job ──
for (const [who, cv] of [
  ["grad", GRAD],
  ["accountant", ACCOUNTANT],
] as const)
  for (const job of JOBS)
    for (const pages of [1, 2] as const)
      for (const m of [meaning, null]) {
        const at = `${who}, ${job[0]}, ${pages}p${m ? "" : ", no model"}`;
        const p = plan(cv, job, { pages, wording: "lib" }, m);
        const facts = `${cv}\n${job[0]} ${job[1]}`;
        const extra = numbers(p.text).filter((n) => !numbers(facts).includes(n));
        assert(`${at}: no new numbers`, !extra.length, extra.join());
        const known = new Set(findSkills(cv).flatMap((f) => provenBy(f.skill).map((s) => s.name)));
        const goal = `${job[0]} ${job[1]} ${p.family.goal}`;
        const added = findSkills(p.text).filter((f) => !known.has(f.skill.name) && !findSkills(goal).some((x) => x.skill === f.skill) && !goal.toLowerCase().includes(f.text.toLowerCase()));
        assert(`${at}: no new skills`, !added.length, added.map((f) => f.text).join());
        assert(`${at}: passes the fact check`, validateRewrite(cv, p.text).violations.length === 0, JSON.stringify(validateRewrite(cv, p.text).violations.slice(0, 2)));
        assert(
          `${at}: skills are backed`,
          unknownSkills(cv, p.text)
            .filter((s) => !cv.toLowerCase().includes(s.toLowerCase()))
            .every((s) => known.has(findSkills(s)[0]?.skill.name ?? "")),
          unknownSkills(cv, p.text).join(),
        );
        assert(`${at}: fits`, p.pages <= pages, String(p.pages));
        const jobs = p.sections.filter((s) => s.kind === "experience").flatMap((s) => s.entries);
        assert(
          `${at}: every job stays, newest first`,
          jobs.every((e) => e.on && e.bullets.some((b) => b.on)) &&
            jobs.map((e) => e.header).join() ===
              parseCv(cv)
                .sections.filter((s) => s.kind === "experience")
                .flatMap((s) => s.entries.map((e) => e.header))
                .join(),
        );
        assert(`${at}: no holes in the text`, !/undefined|null|NaN| {2}|\|\s*\||\.\./.test(p.text), p.text.match(/.*(undefined|null|NaN| {2}|\|\s*\||\.\.).*/)?.[0]);
        assert(`${at}: never says they had this job`, !p.titles.some((t) => t.toLowerCase() === job[0].toLowerCase()));
        for (const s of p.summaries.filter((x) => x.id.startsWith("lib")))
          assert(
            `${at}: summary is true (${s.label})`,
            checkSummary(cv, s.text, { title: job[0], company: job[1], missing: [], titles: p.titles }).why !== "new number" && !s.text.includes(" ."),
            s.text,
          );
      }

// ── Choosing ──
const one = plan(GRAD, JOBS[0]);
const text = (p: Plan) => p.text;
assert("the best lines are kept", /Power BI dashboard/.test(text(one)) && /account opening process/.test(text(one)) && !/Filed documents/.test(text(one)));
assert("uses the job's name for the same tool", /Microsoft Excel/.test(text(one)) && !/MS Excel/.test(text(one)));
assert("shows the family of a tool", /SQL \(PostgreSQL\)/.test(text(one)));
assert("a different job gives a different CV", text(plan(GRAD, JOBS[2])) !== text(one));
assert(
  "finds proof by meaning",
  one.asks.some((x) => /Map processes/.test(x.text) && x.state === "shown") && one.asks.some((x) => x.text === "write BRDs" && x.state === "none"),
  JSON.stringify(one.asks.map((x) => [x.text, x.state])),
);
assert("missing skills are named, not added", one.missing.some((x) => x.name === "Confluence") && !/Confluence/.test(text(one)));
const heading = plan(GRAD, JOBS[1])
  .skills.map((r) => r.label)
  .join();
assert("a heading claims nothing new", !/Statistics/.test(heading), heading);

// ── The person's choices ──
const off = one.skills.flatMap((r) => r.items).find((k) => k.text === "Python")!;
assert(
  "a skill can be switched off",
  !planText(plan(GRAD, JOBS[0], { on: { [off.id]: false } }))
    .split("EXPERIENCE")[0]
    .includes("Python"),
);
assert("a confirmed skill is added", /Confluence/.test(text(plan(GRAD, JOBS[0], { added: ["Confluence"] }))));
const filed = parseCv(GRAD).sections[2].entries[1].bullets[3];
assert("a line can be switched back on", /Filed documents/.test(text(plan(GRAD, JOBS[0], { on: { [filed.id]: true } }))));
assert("own words are used", /Filed 200 papers/.test(text(plan(GRAD, JOBS[0], { on: { [filed.id]: true }, pick: { [filed.id]: "custom" }, custom: { [filed.id]: "Filed 200 papers" } }))));
assert("wording can stay as written", /Responsible for collecting/.test(text(plan(GRAD, JOBS[0], { wording: "own", pages: 2 }))));
const ids = one.sections.map((s) => s.id);
assert("sections can be moved", plan(GRAD, JOBS[0], { order: [ids[1], ids[0], ...ids.slice(2)] }).sections[0].id === ids[1]);
assert("two pages hold more than one", text(plan(GRAD, JOBS[0], { pages: 2 })).length > text(one).length);
assert("a changed CV is noticed", fingerprint(GRAD) !== fingerprint(`${GRAD}.`));
assert("same input, same CV", text(plan(GRAD, JOBS[0])) === text(one));

// ── The check on AI lines ──
const H = "Research Intern | Gulf Fintech Lab | Manama | Jun 2024 - Dec 2024";
for (const [ok, from, to] of [
  [true, "Helped the team prepare weekly reports for managers", "Supported the team in preparing weekly reports for managers"],
  [false, "Helped the team prepare weekly reports for managers", "Prepared weekly reports for managers"],
  [true, "Built a Power BI dashboard that tracked startup funding across 6 countries", "Developed a Power BI dashboard tracking startup funding across 6 countries"],
  [false, "Built a Power BI dashboard that tracked startup funding across 6 countries", "Developed a Power BI dashboard tracking startup funding across 6 countries, improving decisions"],
  [false, "Built a Power BI dashboard that tracked startup funding across 6 countries", "Led development of a Power BI dashboard tracking startup funding across 6 countries"],
  [false, "Built a Power BI dashboard that tracked startup funding across 6 countries", "Developed a Power BI dashboard tracking startup funding"],
  [false, "Conducted competitor analysis of digital wallets", "Conducted competitor analysis of 12 digital wallets"],
  [false, "Conducted competitor analysis of digital wallets", "Conducted competitor analysis of digital wallets using SQL"],
  [true, "Conducted competitor analysis of digital wallets", "Analyzed competing digital wallets"],
  [true, "Reconciled daily card transactions in MS Excel and flagged errors", "Performed daily reconciliation of card transactions in Microsoft Excel and flagged errors"],
  [false, "Reconciled daily card transactions in MS Excel and flagged errors", "Reconciled daily card transactions and flagged errors"],
  [false, "Organized office events and welcomed visitors", "Coordinated office events for Google and greeted visitors"],
  [false, "Filed documents", "Managed a document archive for senior stakeholders"],
] as const)
  assert(`AI line ${ok ? "kept" : "refused"}: ${to}`, checkLine(from, to, H).ok === ok, checkLine(from, to, H).why);

const body = polishBody(one, { cvText: GRAD, jobTitle: "Business Analyst", company: "Acme Payments", jdText: JOBS[0][2], measure: resumePages });
assert("only the chosen lines are sent", body.lines.length > 4 && body.lines.length < 14 && body.lines.every((l) => GRAD.includes(l.text)), String(body.lines.length));
assert("lines sent once aren't sent again", polishBody(one, { cvText: GRAD, jobTitle: "", company: "", jdText: "", measure: resumePages }, new Set(body.lines.map((l) => l.id))).lines.length === 0);
const bi = body.lines.find((l) => /Power BI/.test(l.text))!;
const mapped = body.lines.find((l) => /Mapped/.test(l.text))!;
const r = checkPolish(body, {
  summaries: [
    "Data Analyst with a background in Business Informatics who works with SQL, Power BI and Excel. Built a dashboard on startup funding across 6 countries and reconciled daily card transactions at Harbor Bank. Looking to bring process mapping to a Business Analyst role at Acme Payments.",
    "Business Analyst with a background in Business Informatics who works with SQL, Power BI and Excel. Built a dashboard on startup funding across 6 countries at Gulf Fintech Lab. Looking to join Acme Payments.",
    "Data Analyst with five years of experience in SQL, Power BI and Confluence across banking teams. Built a dashboard on startup funding across 6 countries at Gulf Fintech Lab. Looking to join Acme Payments.",
  ],
  bullets: [
    { id: bi.id, text: "Developed a Power BI dashboard tracking startup funding across 6 countries." },
    { id: mapped.id, text: "Led process mapping that cut account opening time by 30%" },
    { id: "made-up", text: "Won an award for best intern of the year" },
  ],
});
assert("true AI lines are used, false ones thrown away", r.kept === 2 && r.dropped === 3 && r.summaries.length === 1 && !r.bullets[mapped.id] && !r.bullets["made-up"], JSON.stringify(r));
assert("AI wording lands on the CV", /Developed a Power BI dashboard tracking/.test(text(plan(GRAD, JOBS[0], { ai: { ...r, tried: [] } }))));
assert("a broken AI answer changes nothing", checkPolish(body, {}).kept === 0 && checkPolish(body, { bullets: [null as never, { id: bi.id, text: undefined as never }] }).kept === 0);

// ── Other ways a CV can be laid out ──
const CVS: Record<string, string> = {
  datesOwnLine: `LINA HASSAN
Muharraq, Bahrain
+973 3311 2222 | lina@example.com

PROFILE
Marketing graduate with event experience.

WORK EXPERIENCE
Marketing Assistant
Bloom Agency
Mar 2022 - Present
• Planned 12 Instagram posts a week for 4 clients
• Wrote captions and short articles
• Helped run 3 launch events with up to 200 guests

Sales Associate
Style Store
Jan 2020 - Feb 2022
• Served customers and handled the till
• Reached 110% of the sales target in 2021

EDUCATION
Bachelor of Marketing
University of Bahrain
2016 - 2020

SKILLS
Canva, Instagram, Google Analytics, Microsoft Office
LANGUAGES
Arabic, English`,
  datesLeft: `Ahmed Saleh
ahmed@example.com | 0097333445566

Experience:
2021 - 2024   IT Support Officer, Gulf Net
- Fixed laptops, printers and network problems for 120 users
- Set up Windows and Office 365 accounts
2019 - 2021   Technician, PC World
- Repaired computers

Education:
2015 - 2019   BSc Computer Science, AUB

Technical Skills:
Windows, Office 365, Active Directory, Cisco`,
  noBullets: `Maria Santos
Staff Nurse
maria@example.com, +973 3900 1111

SUMMARY
Nurse with five years in busy wards.

PROFESSIONAL EXPERIENCE
Staff Nurse, City Hospital, 2019 to Present
Cared for up to 8 patients per shift and gave medication on time.
Trained 4 new nurses.

Nurse Intern, Care Clinic, 2018 to 2019
Took vital signs and kept patient records.

EDUCATION
BSc Nursing, Manila University, 2018

LICENSES
Registered Nurse, NHRA`,
  wrapped: `JOHN MILLER
Project Engineer | john@example.com | +44 7700 900123

EXPERIENCE
Project Engineer | BuildCo | London | 2020 - Present
- Managed the site works for a 12 storey office building and reported
progress to the client every week
- Checked drawings in AutoCAD and solved 40 design clashes with the
architect
Site Engineer | Roads Ltd | Leeds | 2017 - 2020
- Set out levels and lines for 5 km of road

KEY SKILLS
• AutoCAD
• Primavera P6
• Site supervision

EDUCATION
BEng Civil Engineering | Leeds University | 2017`,
  skillsList: `Noor Ali
noor@example.com
Core Competencies
Recruitment • Onboarding • Payroll • HRIS
Employment History
HR Officer – Al Noor Group (Bahrain) – 2020–2023
– Hired 45 people across 6 departments
– Ran onboarding and payroll for 300 staff
– Kept employee records up to date
HR Assistant – Smart Co – 2018–2020
– Booked interviews and answered staff questions
Academic Background
BBA Human Resources – UoB – 2018`,
};
const FOR: [string, string, string][] = [
  ["Marketing Coordinator", "Zed", "Plan social media, run events, write articles. Canva and Google Analytics needed. Requirements: 2 years of experience, English and Arabic."],
  ["IT Support Specialist", "Net", "Support users with Windows, Office 365 and Active Directory. Fix hardware and network issues. Requirements: ticketing system, customer service."],
  ["Registered Nurse", "Hosp", "Give medication, monitor vital signs, keep patient records, train new staff."],
  ["Site Engineer", "Bld", "Supervise site works, AutoCAD, Primavera P6, report progress to client."],
  ["HR Generalist", "Org", "Recruitment, onboarding, payroll, employee relations, HRIS."],
];
const lost = (a: string, b: string) => wordsIn(a.toLowerCase()).filter((w) => !b.toLowerCase().includes(w));
const HEAD: Record<string, string[]> = {
  datesOwnLine: ["Marketing Assistant | Bloom Agency | Mar 2022 - Present", "Sales Associate | Style Store | Jan 2020 - Feb 2022"],
  datesLeft: ["IT Support Officer, Gulf Net | 2021 - 2024", "Technician, PC World | 2019 - 2021"],
  noBullets: ["Staff Nurse, City Hospital | 2019 to Present", "Nurse Intern, Care Clinic | 2018 to 2019"],
  wrapped: ["Project Engineer | BuildCo | London | 2020 - Present", "Site Engineer | Roads Ltd | Leeds | 2017 - 2020"],
  skillsList: ["HR Officer | Al Noor Group (Bahrain) | 2020–2023", "HR Assistant | Smart Co | 2018–2020"],
};
Object.entries(CVS).forEach(([k, cv], i) => {
  const c = parseCv(cv);
  const heads = c.sections.filter((x) => x.kind === "experience").flatMap((x) => x.entries.map((e) => e.header));
  assert(`${k}: roles are read`, heads.join() === HEAD[k].join(), heads.join(" / "));
  assert(`${k}: every role has its lines`, canTailor(c) && c.sections.filter((x) => x.kind === "experience").every((x) => x.entries.every((e) => e.bullets.length)));
  assert(`${k}: a place or an email is not a title`, !c.titles.some((t) => /@|,|\d/.test(t)), c.titles.join());
  assert(`${k}: no word is lost`, !lost(cv, cvAsText(c)).length, lost(cv, cvAsText(c)).join());
  for (const [job, at] of [
    [FOR[i], "its job"],
    [JOBS[0], "another job"],
  ] as const) {
    const p = plan(cv, job);
    assert(
      `${k}, ${at}: true and on one page`,
      p.pages <= 1 && validateRewrite(cv, p.text).violations.length === 0 && numbers(p.text).every((n) => numbers(cv).includes(n)),
      JSON.stringify(validateRewrite(cv, p.text).violations.slice(0, 2)),
    );
  }
});
assert(
  "a CV in our own format stays the same",
  cvAsText(parseCv(GRAD)) === GRAD.replace(/\n\n(?=(?:[A-Z][a-z]+ )+\| )/g, "\n") || cvAsText(parseCv(cvAsText(parseCv(GRAD)))) === cvAsText(parseCv(GRAD)),
);
for (const [title, id] of [
  ["IT Support Specialist", "it"],
  ["Credit Risk Analyst", "risk"],
  ["Investment Banking Analyst", "investment"],
  ["Customer Support Agent", "service"],
  ["Data Analyst", "data"],
  ["Procurement Officer", "supply"],
  ["Cybersecurity Analyst", "it"],
] as const)
  assert(`${title} is ${id}`, readJob(title, "", "").family.id === id, readJob(title, "", "").family.id);

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
