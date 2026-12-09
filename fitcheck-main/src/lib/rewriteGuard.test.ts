// Tests for the tailored-resume rewrite guard.  Run with:  npm run test:rewrite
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

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
