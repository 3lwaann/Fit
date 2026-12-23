// Tests for masters applications. Run with:  npx tsx src/lib/masters.test.ts
import {
  DEFAULT_CHECKLIST,
  EMPTY_MASTER,
  MASTER_STATUSES,
  countryFromLink,
  fromRow,
  inDays,
  keyDates,
  masterKey,
  mastersSummary,
  nextDateLabel,
  setMasterStatus,
  sortMasters,
  startingChecklist,
  toRow,
  type Master,
} from "./masters";
import { nextSteps } from "./nextSteps";

let failed = 0;
let passed = 0;
function eq(name: string, got: unknown, want: unknown) {
  if (JSON.stringify(got) === JSON.stringify(want)) passed++;
  else {
    failed++;
    console.log(`FAIL ${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
  }
}
const T = "2026-12-23";
const m = (id: string, p: Partial<Master> = {}): Master => ({ ...EMPTY_MASTER, id, created_at: "2026-12-01T00:00:00Z", university: id, program: "MSc Data Science", ...p });

// ── Status ──
eq("submitting stamps today", setMasterStatus(m("a"), "Submitted", T), { status: "Submitted", next_date: null, date_submitted: T });
eq("a date you set yourself is kept", setMasterStatus(m("a", { date_submitted: "2026-12-01" }), "Submitted", T).date_submitted, undefined);
eq("an old interview date doesn't turn into an offer date", setMasterStatus(m("a", { status: "Interview", next_date: "2027-01-05" }), "Offer", T).next_date, null);
eq("back to preparing means not sent", setMasterStatus(m("a", { status: "Submitted", date_submitted: T }), "Preparing", T).date_submitted, null);
eq("the same status changes nothing", setMasterStatus(m("a"), "Shortlisted", T), {});
eq("final statuses have no next date", MASTER_STATUSES.filter((s) => !nextDateLabel(s)), ["Shortlisted", "Preparing", "Enrolled", "Rejected"]);

// ── Dates ──
eq("deadline and scholarship, nearest first", keyDates(m("a", { deadline: "2027-01-15", funding_deadline: "2027-01-05" }), T).map((d) => [d.kind, d.days, d.tone]), [["funding", 13, "near"], ["deadline", 23, "near"]]);
eq("a scholarship date that passed is dropped", keyDates(m("a", { deadline: "2027-01-15", funding_deadline: "2026-12-01" }), T).map((d) => d.kind), ["deadline"]);
eq("a missed deadline stays visible", keyDates(m("a", { deadline: "2026-12-20" }), T).map((d) => [d.days, d.tone]), [[-3, "late"]]);
eq("after sending, the deadline is history", keyDates(m("a", { status: "Submitted", deadline: "2026-12-20" }), T), []);
eq("after sending, the answer date counts", keyDates(m("a", { status: "Submitted", next_date: "2027-03-01" }), T)[0].label, "Answer expected by");
eq("rejected has no dates", keyDates(m("a", { status: "Rejected", next_date: "2027-03-01", deadline: "2027-03-01" }), T), []);
eq("words for days", [0, 1, 12, -1, -3].map(inDays), ["today", "tomorrow", "in 12 days", "yesterday", "3 days ago"]);

// ── Order and numbers ──
const list = [
  m("rejected", { status: "Rejected" }),
  m("waiting", { status: "Submitted" }),
  m("no date"),
  m("late one", { deadline: "2027-03-01" }),
  m("offer", { status: "Offer" }),
  m("first", { status: "Preparing", deadline: "2027-01-10" }),
];
eq("order", sortMasters(list, T).map((x) => x.id), ["first", "late one", "no date", "offer", "waiting", "rejected"]);
eq("numbers", mastersSummary(list, T), { total: 6, toSend: 3, sent: 3, waiting: 1, offers: 1, next: { university: "first", days: 18 } });
eq("a passed deadline is not the next one", mastersSummary([m("x", { deadline: "2026-12-01" })], T).next, null);
eq("empty", mastersSummary([], T), { total: 0, toSend: 0, sent: 0, waiting: 0, offers: 0, next: null });

// ── Checklist ──
eq("first program gets the usual list", startingChecklist([]).map((c) => c.name), DEFAULT_CHECKLIST);
const one = m("one", { checklist: [{ name: "Personal statement", done: true }, { name: "Transcript", done: true }, { name: "English test", done: false }, { name: "Portfolio", done: true }] });
eq("the next one copies it, and keeps what you already have", startingChecklist([one]), [
  { name: "Personal statement", done: false },
  { name: "Transcript", done: true },
  { name: "English test", done: false },
  { name: "Portfolio", done: false },
]);
eq("the latest program is copied", startingChecklist([one, m("two", { created_at: "2026-12-10T00:00:00Z", checklist: [{ name: "Transcript", done: false }] })]), [{ name: "Transcript", done: true }]);

// ── Saving ──
const full = m("full", { country: "Ireland", fees: "€20,000", notes: "x", checklist: [{ name: "CV", done: true }], deadline: "2027-01-01" });
eq("nothing is lost when saved and read back", fromRow({ id: "full", created_at: full.created_at, ...toRow(full) }), { ...EMPTY_MASTER, ...full });
eq("no id or date is sent when saving", Object.keys(toRow(full)), ["university", "program", "status", "deadline", "details"]);
eq("an empty row still opens", fromRow({ id: "x", created_at: "", university: "U", program: "", status: "?", deadline: null, details: null }).checklist.length, DEFAULT_CHECKLIST.length);
eq("an empty checklist stays empty", fromRow({ id: "x", created_at: "", university: "U", program: "", status: "Preparing", deadline: null, details: { checklist: [] } }).checklist, []);

// ── Helpers ──
eq("same program", masterKey({ university: "University of Leeds", program: "MSc, Data Science" }), masterKey({ university: "university of leeds", program: "MSc Data Science" }));
eq("Arabic names are not all the same", masterKey({ university: "جامعة البحرين", program: "" }) === masterKey({ university: "جامعة الكويت", program: "" }), false);
eq("country from the link", ["https://www.lse.ac.uk/x", "https://www.columbia.edu", "https://www.tcd.ie/courses", "https://example.com", "nope"].map(countryFromLink), ["United Kingdom", "United States", "Ireland", "", ""]);

// ── On Home ──
const home = (...x: Master[]) => nextSteps([], [], T, {}, x).map((s) => [s.title, s.why, s.sub]);
eq("a deadline within a month shows, with what is left", home(m("Leeds", { deadline: "2027-01-10", checklist: [{ name: "CV", done: true }, { name: "Transcript", done: false }] })), [["Leeds", "Deadline in 18 days", "MSc Data Science, 1 thing left"]]);
eq("far deadlines stay quiet", home(m("Leeds", { deadline: "2027-05-01" })), []);
eq("a deadline missed long ago stays quiet", home(m("Leeds", { deadline: "2026-11-01" })), []);
eq("a deadline just missed shows", home(m("Leeds", { deadline: "2026-12-22" }))[0][1], "Deadline was yesterday");
eq("the interview shows close to the day", home(m("Leeds", { status: "Interview", next_date: "2026-12-24" }), m("Kent", { status: "Interview", next_date: "2027-01-30" })), [["Leeds", "Interview tomorrow", "MSc Data Science"]]);
eq("an answer shows once it is late", home(m("Leeds", { status: "Submitted", next_date: "2026-12-20" }), m("Kent", { status: "Submitted", next_date: "2026-12-24" })), [["Leeds", "Answer was due 3 days ago", "MSc Data Science"]]);
eq("an offer needs a reply", home(m("Leeds", { status: "Offer", next_date: "2027-01-01" }))[0][1], "Reply to the offer in 9 days");
eq("the nearest deadline comes first", home(m("B", { deadline: "2027-01-15" }), m("A", { deadline: "2026-12-26" })).map((x) => x[0]), ["A", "B"]);

console.log(`${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
