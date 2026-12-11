// Tests for tracker import, cleaning and metrics. Run with:  npm run test:tracker
import { computeMetrics, jobsToCsv, normalizeDate, normalizeResponse, normalizeStage, rowsToJobs, roleCategory } from "./tracker";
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

// CSV round trip
const csv = jobsToCsv(jobs);
const back = rowsToJobs(Papa.parse<string[]>(csv).data)!;
assert("CSV export re-imports the same jobs", JSON.stringify(back) === JSON.stringify(jobs));

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
