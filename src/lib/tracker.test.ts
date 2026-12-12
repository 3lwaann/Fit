// Tests for tracker import, cleaning and metrics. Run with:  npm run test:tracker
import { companyKey, companySummary, contactBits, computeMetrics, jobsToCsv, normalizeDate, normalizeResponse, normalizeStage, rowsToJobs, roleCategory, roleTitle } from "./tracker";
import Papa from "papaparse";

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

// Cleaning values from older sheets
assert("typo 'Called for Intreview' maps", normalizeResponse("Called for Intreview") === "Called for interview");
assert("'Got In YAY!!' maps to Offer", normalizeResponse("Got In YAY!!") === "Offer");
assert("blank response is No response", normalizeResponse("") === "No response");
assert("'Assesment' typo maps", normalizeStage("Assesment") === "Assessment");
assert("'Nothing' stage maps to None", normalizeStage("Nothing") === "None");
assert("ISO date", normalizeDate("2026-05-07") === "2026-05-07");
assert("day-first date", normalizeDate("25/04/2026") === "2026-04-25");
assert("Excel serial date", normalizeDate(46149) === "2026-05-07", String(normalizeDate(46149)));
assert("Date object", normalizeDate(new Date(Date.UTC(2026, 4, 7))) === "2026-05-07");
assert("junk date is null", normalizeDate("soon") === null);

// Header row not on the first line, extra "NO" column, blank rows
const rows: unknown[][] = [
  [],
  ["NO", "Company", "Job Title", "Source", "Link to Posting", "Date Applied", "Location", "Application Status", "Update", "Stage", "Contact Person", "Notes / Comments"],
  [1, "Acme", "Data Analyst", "LinkedIn", "https://x.test/1", "2026-04-29", "Bahrain", "Applied", "No response", "Nothing", "", ""],
  [2, "Beta", "Marketing Intern", "Career Page", "", "2026-05-02", "Remote", "Applied", "Rejected", "Assesment", "", "note"],
  [3, "Gamma", "Operations Coordinator", "linkedin", "", "2026-05-20", "", "Applied", "Called for Intreview", "Interview", "Sam", ""],
  [4, "", "", "", "", "", "", "", "", "", "", ""],
];
const jobs = rowsToJobs(rows)!;
assert("finds header and 3 jobs", jobs?.length === 3, String(jobs?.length));
assert("maps link column", jobs[0].link === "https://x.test/1");
assert("maps response column (Update)", jobs[1].response === "Rejected");
assert("maps notes", jobs[1].notes === "note" && jobs[2].contact === "Sam");
assert("no header returns null", rowsToJobs([["a", "b"], [1, 2]]) === null);

// Metrics
const m = computeMetrics(jobs);
assert("total", m.total === 3);
assert("awaiting / rejected", m.awaiting === 1 && m.rejected === 1);
assert("interviews / assessments", m.interviews === 1 && m.assessments === 1);
assert("rates", m.rejectionRate === 33 && m.progressRate === 67);
assert("monthly fills months", m.monthly.map((c) => c.label).join() === "Apr 2026,May 2026" && m.monthly[1].value === 2);
assert("source groups case-insensitively", m.bySource[0].value === 2, JSON.stringify(m.bySource));
assert("blank location is Unspecified", m.byLocation.some((c) => c.label === "Unspecified"));
assert("role categories", roleCategory("Marketing Intern") === "Internship / Graduate" && roleCategory("Chef") === "Other");
assert("graduate surveyor is graduate", roleCategory("Graduate Surveyor") === "Internship / Graduate");
assert("building program is graduate", roleCategory("Building Program") === "Internship / Graduate");
assert("program manager is not graduate", roleCategory("Program Manager") === "Project & Program");
assert("client management", roleCategory("Associate, Client Management") === "Client & Sales");
assert("account manager is client, accountant is finance", roleCategory("Account Manager") === "Client & Sales" && roleCategory("Accountant") === "Finance & Accounting");
assert("operations specialist", roleCategory("Operations Specialist") === "Operations");
assert("BI developer is data", roleCategory("BI Developer") === "Data & BI");
assert("business analyst", roleCategory("Senior Business Analyst") === "Business Analyst");
assert("AML analyst is risk", roleCategory("AML Analyst") === "Risk & Compliance");
assert("roleTitle strips seniority and extras", roleTitle("Senior Data Analyst (Remote) - Dubai") === "Data Analyst", roleTitle("Senior Data Analyst (Remote) - Dubai"));
assert("roleTitle keeps acronyms", roleTitle("jr. BI developer") === "BI Developer", roleTitle("jr. BI developer"));
assert("roleTitle small words", roleTitle("Head of Risk and Compliance") === "Head of Risk and Compliance");
assert("roleTitle empty", roleTitle("  ") === "");

// CSV round trip
const csv = jobsToCsv(jobs);
const back = rowsToJobs(Papa.parse<string[]>(csv).data)!;
assert("CSV export re-imports the same jobs", JSON.stringify(back) === JSON.stringify(jobs));

// Company details
{
  const mk = (company: string, extra: Record<string, unknown>) =>
    ({ id: Math.random().toString(), created_at: "2024-01-01", company, job_title: "Analyst", source: "", link: "", date_applied: null, location: "", status: "Applied", response: "No response", stage: "None", contact: "", notes: "", ...extra }) as never;
  assert("company names match across suffixes", companyKey("Bahrain Fintech Bay W.L.L.") === companyKey("bahrain fintech bay"));
  assert("different companies stay apart", companyKey("Bank ABC") !== companyKey("ABC"));
  const bits = contactBits("Sara Ali <sara@bfb.bh>, +973 3333 4444; https://linkedin.com/in/sara");
  assert("contact split into kinds", JSON.stringify(bits.map((b) => b.kind)) === '["text","email","phone","link"]', JSON.stringify(bits));
  const all = [
    mk("Acme Inc.", { date_applied: "2024-03-01", response: "Rejected", contact: "hr@acme.com" }),
    mk("acme", { date_applied: "2024-05-10", stage: "Interview", contact: "HR@acme.com" }),
    mk("Acme", { status: "Not applied yet" }),
    mk("Other", { date_applied: "2024-04-01" }),
  ];
  const s = companySummary(all, "ACME");
  assert("all roles at the company found", s.jobs.length === 3);
  assert("applied count skips not-applied", s.applied === 2);
  assert("interviews and rejections counted", s.interviews === 1 && s.rejected === 1);
  assert("first and last applied dates", s.first === "2024-03-01" && s.last === "2024-05-10");
  assert("contacts deduped", s.contacts.length === 1 && s.contacts[0].kind === "email");
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
