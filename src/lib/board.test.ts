// Tests for the board columns, moves, follow-ups and funnel. Run with:  npx tsx src/lib/board.test.ts
import { BOARD, addDays, boardStage, followUp, funnel, moveTo, timeline } from "./board";
import { addMonths, monthDays } from "./calendar";
import { EMPTY_JOB, type JobInput } from "./tracker";

let failed = 0;
let passed = 0;
function eq(name: string, got: unknown, want: unknown) {
  if (JSON.stringify(got) === JSON.stringify(want)) passed++;
  else {
    failed++;
    console.log(`FAIL ${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
  }
}
const job = (p: Partial<JobInput> = {}): JobInput => ({ ...EMPTY_JOB, company: "Acme", job_title: "Analyst", date_applied: "2026-12-01", ...p });
const TODAY = "2026-12-15";

eq("columns", BOARD, ["Saved", "Applied", "Interviewing", "Offer", "Rejected"]);

// Every state lands in exactly one column.
eq("not applied yet is saved", boardStage(job({ status: "Not applied yet" })), "Saved");
eq("plain applied", boardStage(job()), "Applied");
eq("called for interview", boardStage(job({ response: "Called for interview" })), "Interviewing");
eq("assessment stage counts as interviewing", boardStage(job({ stage: "Assessment" })), "Interviewing");
eq("interview stage", boardStage(job({ stage: "Interview" })), "Interviewing");
eq("offer", boardStage(job({ response: "Offer", stage: "Interview" })), "Offer");
eq("rejected beats interview stage", boardStage(job({ response: "Rejected", stage: "Interview" })), "Rejected");
eq("not interested is rejected", boardStage(job({ response: "Not interested" })), "Rejected");
eq("other stage stays applied", boardStage(job({ stage: "Other" })), "Applied");

// Moving a card sets the fields so the card lands in that column and nowhere else.
for (const from of [job(), job({ status: "Not applied yet", date_applied: null }), job({ response: "Rejected" }), job({ response: "Offer" })]) {
  for (const to of BOARD) {
    const next = { ...from, ...moveTo(from, to, TODAY) };
    eq(`move to ${to}`, boardStage(next), to);
  }
}
eq("saved leaves the date alone", moveTo(job(), "Saved", TODAY).date_applied, undefined);
eq("applied sets today when empty", moveTo(job({ status: "Not applied yet", date_applied: null }), "Applied", TODAY).date_applied, TODAY);
eq("applied keeps an existing date", moveTo(job({ status: "Not applied yet" }), "Applied", TODAY).date_applied, undefined);
eq("interviewing keeps assessment", moveTo(job({ stage: "Assessment" }), "Interviewing", TODAY).stage, undefined);
eq("interviewing sets stage", moveTo(job(), "Interviewing", TODAY).stage, "Interview");

// Follow-ups
eq("add days", addDays("2026-12-30", 3), "2027-01-02");
eq("none", followUp(null, TODAY).state, "none");
eq("overdue", followUp("2026-12-10", TODAY), { state: "overdue", days: -5 });
eq("today", followUp(TODAY, TODAY).state, "today");
eq("soon", followUp("2026-12-17", TODAY).state, "soon");
eq("later", followUp("2026-12-25", TODAY).state, "later");
eq("bad date", followUp("soon", TODAY).state, "none");

// Funnel bar
const set: JobInput[] = [
  job({ follow_up: "2026-12-10" }), // applied, overdue
  job({ response: "Called for interview", follow_up: TODAY }), // interviewing, due today
  job({ response: "Offer", follow_up: "2026-12-10" }), // offer: no more follow-ups needed
  job({ response: "Rejected", follow_up: "2026-12-10" }), // closed
  job({ status: "Not applied yet", date_applied: null }),
];
const f = funnel(set, TODAY);
eq("total applied excludes saved", f.applied, 4);
eq("saved", f.saved, 1);
eq("response rate", f.responseRate, 75);
eq("interviewing", f.interviewing, 1);
eq("follow-ups due only for open jobs", f.dueFollowUps, 2);
eq("empty funnel", funnel([], TODAY), { applied: 0, saved: 0, responseRate: 0, interviewing: 0, dueFollowUps: 0 });

// Timeline: what we know. Dated events in date order, then the current state.
const t = timeline(
  { ...job({ response: "Called for interview", stage: "Interview", follow_up: "2026-12-20" }), created_at: "2026-11-30T10:00:00Z" },
  { id: "a1", created_at: "2026-12-02T09:00:00Z", fit: 71 },
);
eq("timeline order", t.map((e) => [e.label, e.date]), [
  ["Added to tracker", "2026-11-30"],
  ["Applied", "2026-12-01"],
  ["Checked and tailored", "2026-12-02"],
  ["Follow up", "2026-12-20"],
  ["Now: interviewing", null],
]);
eq("saved job has no applied event", timeline({ ...job({ status: "Not applied yet", date_applied: null }), created_at: "2026-11-30T10:00:00Z" }).map((e) => e.label), ["Added to tracker", "Now: saved"]);

// The date picker's month grid.
const jan = monthDays("2027-01");
eq("month starts on the Sunday before", [jan.length, jan[0], jan[41]], [42, "2026-12-27", "2027-02-06"]);
eq("a month that starts on Sunday", monthDays("2026-11")[0], "2026-11-01");
eq("short months keep the last day", [addMonths("2027-01-31", 1), addMonths("2028-01-31", 1), addMonths("2027-03-31", -1)], ["2027-02-28", "2028-02-29", "2027-02-28"]);
eq("across years", [addMonths("2026-12-23", 1), addMonths("2027-01-10", -1), addMonths("2026-12-23", 12)], ["2027-01-23", "2026-12-10", "2027-12-23"]);

console.log(`${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
