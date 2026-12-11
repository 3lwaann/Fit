// Tests for the tailored-resume rewrite guard.  Run with:  npm run test:rewrite
import { summaryText, validateRewrite } from "./rewriteGuard";
import { borrowedTerms, dropUnknownSkills, skillBacked, unknownSkills } from "./rewriteGuard";
import { summaryProblem, tailorProblems } from "./generate";
import { unchangedShare } from "./rewriteGuard";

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

const ORIGINAL = `Jane Doe
jane@example.com

Experience
Data Analyst — Acme Corp (2019–2022)
- Built Python ETL pipelines feeding daily dashboards
- Prepared monthly performance reports for leadership

Projects
Brainsell — Consumer Research Study (2021)
- Surveyed 200 consumers on brand perception
- Analyzed responses in SQL and visualized in Tableau

Skills
Python, SQL, Tableau
`;

// ── Legitimate rewrite: reword + reorder only, same structure/dates ──────────
{
  const good = `Jane Doe
jane@example.com

Experience
Data Analyst — Acme Corp (2019–2022)
- Prepared monthly performance reports for company leadership
- Designed and built Python ETL pipelines powering daily dashboards

Projects
Brainsell — Consumer Research Study (2021)
- Analyzed survey responses in SQL; visualized findings in Tableau
- Surveyed 200 consumers on brand perception

Skills
SQL, Python, Tableau
`;
  const r = validateRewrite(ORIGINAL, good);
  assert("legitimate reword/reorder passes", r.ok, JSON.stringify(r.violations));
}

// ── THE bug: project promoted into an employment "Experience" entry ──────────
{
  const bad = `Jane Doe

Experience
Data Analyst — Acme Corp (2019–2022)
- Built Python ETL pipelines
Researcher — Independent (2021)
- Brainsell: surveyed 200 consumers on brand perception
- Analyzed responses in SQL

Skills
Python, SQL, Tableau
`;
  const r = validateRewrite(ORIGINAL, bad);
  assert("project→experience promotion fails", !r.ok);
  assert(
    "flags the invented 'Researcher — Independent' entry",
    r.violations.some((v) => v.kind === "invented_entry"),
    JSON.stringify(r.violations),
  );
  assert(
    "flags Brainsell moved into Experience",
    r.violations.some((v) => v.kind === "category_changed"),
    JSON.stringify(r.violations),
  );
}

// ── Invented employer / title ─────────────────────────────────────────────────
{
  const bad = `Experience
Senior Data Scientist — Globex Inc (2019–2022)
- Built Python ETL pipelines
`;
  const r = validateRewrite(ORIGINAL, bad);
  assert("invented employer/title fails", !r.ok);
  assert("flagged as invented_entry", r.violations.some((v) => v.kind === "invented_entry"));
}

// ── Invented year ─────────────────────────────────────────────────────────────
{
  const bad = ORIGINAL.replace("(2019–2022)", "(2017–2022)");
  const r = validateRewrite(ORIGINAL, bad);
  assert("invented year (2017) fails", !r.ok);
  assert("flagged as invented_date", r.violations.some((v) => v.kind === "invented_date"));
}

// ── Merged date span across two separate items ───────────────────────────────
{
  // Acme is 2019–2022 and Brainsell is 2021; merging into one 2019–2021 span is invented.
  const bad = `Experience
Data Analyst — Acme Corp (2019–2021)
- Built Python ETL pipelines
- Surveyed 200 consumers on brand perception
`;
  const r = validateRewrite(ORIGINAL, bad);
  assert("merged date span fails", !r.ok);
  assert("flagged as merged_date_range", r.violations.some((v) => v.kind === "merged_date_range"));
}

// ── Identity: a resume validates against itself ──────────────────────────────
{
  const r = validateRewrite(ORIGINAL, ORIGINAL);
  assert("original validates against itself", r.ok, JSON.stringify(r.violations));
}


// ── Summary: rewriting it for the job is allowed, and required ─────────────
{
  const withSummary = ORIGINAL.replace("jane@example.com\n", "jane@example.com\n\nSummary\nAnalyst who likes data.\n");
  const tailored = withSummary.replace(
    "Analyst who likes data.",
    "Data Analyst focused on reporting, with hands-on Python, SQL and Tableau, building dashboards for leadership.",
  );
  assert("tailored summary passes the guard", validateRewrite(withSummary, tailored).ok, JSON.stringify(validateRewrite(withSummary, tailored).violations));
  assert("summary text is found", summaryText(withSummary) === "analyst who likes data.", summaryText(withSummary));
  assert("unchanged summary is flagged", summaryProblem(withSummary, withSummary)?.includes("unchanged") === true);
  assert("missing summary is flagged", summaryProblem(ORIGINAL, ORIGINAL)?.includes("no SUMMARY") === true);
  assert("tailored summary is fine", summaryProblem(withSummary, tailored) === null);
  const added = ORIGINAL.replace("jane@example.com\n", "jane@example.com\n\nSUMMARY\nData Analyst with Python, SQL and Tableau, turning data into reports for leadership.\n");
  assert("added summary passes the guard", validateRewrite(ORIGINAL, added).ok, JSON.stringify(validateRewrite(ORIGINAL, added).violations));
  assert("summary with a new year still fails", !validateRewrite(withSummary, withSummary.replace("likes data.", "likes data since 2015.")).ok);
}


// ── Tailoring must actually change the wording ─────────────────────────────
{
  const withSummary = ORIGINAL.replace("jane@example.com\n", "jane@example.com\n\nSummary\nAnalyst who likes data.\n");
  assert("copy is 100% unchanged", unchangedShare(withSummary, withSummary) === 1, String(unchangedShare(withSummary, withSummary)));
  assert("copy is flagged as not tailored", tailorProblems(withSummary, withSummary).some((p) => p.includes("copied unchanged")));
  const rewritten = `Jane Doe
jane@example.com

SUMMARY
Data Analyst skilled in Python ETL, SQL and Tableau reporting for leadership.

EXPERIENCE
Data Analyst — Acme Corp (2019–2022)
- Delivered monthly performance reporting to company leadership
- Engineered Python ETL pipelines powering daily KPI dashboards

PROJECTS
Brainsell — Consumer Research Study (2021)
- Ran consumer research with 200 survey respondents on brand perception
- Modelled survey data in SQL and presented insights in Tableau

SKILLS
SQL, Python, Tableau, Stakeholder communication
`;
  assert("full rewrite counts as tailored", tailorProblems(withSummary, rewritten).length === 0, JSON.stringify(tailorProblems(withSummary, rewritten)));
  assert("full rewrite passes the guard (soft skill added)", validateRewrite(withSummary, rewritten).ok, JSON.stringify(validateRewrite(withSummary, rewritten).violations));
}


// ── Headings the old check missed ("Relevant Experience" after "Projects") ──
{
  const original = `Ali Nadeer
ali@x.com | Bahrain

ACADEMIC PROJECTS
Market Entry Study | University of Bahrain (2023)
- Analysed the fintech market for a new product

RELEVANT EXPERIENCE
Business Development Analyst | Bahrain FinTech Bay | 2024 - Present
- Prepared partner reports
Research Intern | Nadher Media | 2023 - 2024
- Researched audience trends
Events Management Intern | INJAZ Bahrain | 2022 - 2023
- Ran a youth program for 200 students

SKILLS
Excel, Research`;
  const rewritten = `Ali Nadeer
ali@x.com | Bahrain

SUMMARY
Business development analyst with fintech research and partner reporting experience.

EXPERIENCE
Business Development Analyst | Bahrain FinTech Bay | 2024 - Present
- Delivered partner performance reporting
Research Intern | Nadher Media | 2023 - 2024
- Analysed audience trends to guide content
Events Management Intern | INJAZ Bahrain | 2022 - 2023
- Led a youth program for 200 students

PROJECTS
Market Entry Study | University of Bahrain (2023)
- Assessed the fintech market for a new product

SKILLS
Microsoft Excel, Market Research, Stakeholder communication`;
  const r = validateRewrite(original, rewritten);
  assert("internships under 'Relevant Experience' aren't called projects", r.ok, JSON.stringify(r.violations));
  const moved = rewritten.replace("EXPERIENCE\nBusiness", "EXPERIENCE\nMarket Entry Study | University of Bahrain | 2023\n- Led the study\nBusiness");
  assert("a real project moved into Experience is still caught", !validateRewrite(original, moved).ok);
  const pm = `Jane Doe
jane@x.com

EXPERIENCE
Project Manager | Acme | 2020 - 2022
- Ran projects

SKILLS
Planning`;
  assert("'Project Manager' is a role, not a heading", validateRewrite(pm, pm.replace("Ran projects", "Delivered projects on time")).ok);
}

// ── Nothing the profile doesn't have ──
{
  const facts = `Sara Ali
EXPERIENCE
Research Intern | BFB | 2023
- Analysed payment data in Excel and SQL
SKILLS
Programming Languages: Python | SQL
Tools: MS Excel | Power BI
Soft Skills: Teamwork`;
  const out = `Sara Ali
SUMMARY
Analyst who works with data.
HIGHLIGHTED SKILLS
Data Analytics: SQL | Python | Tableau | Microsoft Excel
Soft Skills: Teamwork | Stakeholder Management
Languages: Arabic (Native)
EXPERIENCE
Research Intern | BFB | 2023
- Analysed payment data in Excel and SQL`;
  assert("Microsoft Excel is backed by MS Excel", skillBacked(facts, "Microsoft Excel"));
  assert("Tableau is not backed", !skillBacked(facts, "Tableau"));
  const unknown = unknownSkills(facts + "\nArabic", out);
  assert("unknown skills found", JSON.stringify(unknown) === '["Tableau","Stakeholder Management"]', JSON.stringify(unknown));
  const cleaned = dropUnknownSkills(facts + "\nArabic", out);
  assert("unknown skills removed, rest kept", cleaned.includes("Data Analytics: SQL | Python | Microsoft Excel") && cleaned.includes("Soft Skills: Teamwork\n"), cleaned);
  assert("bullets untouched by skill cleanup", cleaned.includes("- Analysed payment data in Excel and SQL"));
  const borrowed = borrowedTerms(facts, out + "\n- Built dashboards in Tableau", ["Tableau", "Looker", "SQL"]);
  assert("job-only terms caught", JSON.stringify(borrowed) === '["Tableau"]', JSON.stringify(borrowed));
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
