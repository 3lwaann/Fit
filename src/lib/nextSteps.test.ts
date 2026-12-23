// Tests for "Do next" and follow-up messages.
import { analyzeLink, contactOf, followedUp, followUpNote, logFollowUp, mailLink, nextSteps } from "./nextSteps";
import { EMPTY_OUTREACH, type Outreach } from "./outreach";
import { EMPTY_JOB, type Job } from "./tracker";

let passed = 0;
let failed = 0;
function assert(name: string, cond: boolean, detail?: string) {
  if (cond) passed++;
  else {
    failed++;
    console.error(`  ✗ ${name}${detail ? `: ${detail}` : ""}`);
  }
}
const eq = (name: string, got: unknown, want: unknown) => assert(name, JSON.stringify(got) === JSON.stringify(want), `${JSON.stringify(got)} instead of ${JSON.stringify(want)}`);

// ── Do next ──
const T = "2026-12-22";
const job = (id: string, more: Partial<Job>): Job => ({ ...EMPTY_JOB, id, created_at: "2026-12-01", company: id, job_title: "Analyst", date_applied: "2026-12-01", ...more });
const person = (id: string, more: Partial<Outreach>): Outreach => ({ ...EMPTY_OUTREACH, id, created_at: "2026-12-01", person: id, date_sent: "2026-12-10", ...more });
const jobs = [
  job("fresh", { date_applied: "2026-12-19" }),
  job("quiet", { date_applied: "2026-12-12" }),
  job("contact", { date_applied: "2026-12-14", contact: "Dana Li, dana@corp.com" }),
  job("old", { date_applied: "2026-10-01" }),
  job("late", { follow_up: "2026-12-20" }),
  job("later", { date_applied: "2026-12-10", follow_up: "2026-12-29" }),
  job("talk", { stage: "Interview" }),
  job("lost", { stage: "Interview", response: "Rejected" }),
  job("saved", { status: "Not applied yet", date_applied: null, created_at: "2026-12-15T10:00:00Z" }),
  job("twice", { date_applied: "2026-11-20", notes: "Followed up on 2026-12-01\nFollowed up on 2026-12-10" }),
  job("once", { date_applied: "2026-11-25", notes: "Nice office\nFollowed up on 2026-12-12" }),
];
const steps = nextSteps(jobs, [person("Omar", { follow_up: "2026-12-22" }), person("done", { status: "Referred" })], T);
eq("the right things, most urgent first", steps.map((s) => s.title), ["late", "Omar", "talk", "contact", "quiet", "once", "saved"]);
eq("hiding one for a week works", nextSteps(jobs, [], T, { [steps[0].id]: "2026-12-29" }).some((s) => s.title === "late"), false);
eq("and it comes back after", nextSteps(jobs, [], T, { [steps[0].id]: "2026-12-21" })[0].title, "late");
eq("sent messages are logged once a day", logFollowUp(logFollowUp("Call Dana", T), T), `Call Dana\nFollowed up on ${T}`);
eq("log is read back", followedUp(`x\nFollowed up on ${T}`), [T]);
assert("the list stays short", nextSteps(Array.from({ length: 200 }, (_, i) => job(`c${i}`, { date_applied: "2026-12-10" })), [], T).length === 6);
assert("nothing to do is fine", nextSteps([], [], T).length === 0);

// ── Messages ──
const dana = job("Corp", { contact: "Dana Li, dana@corp.com", date_applied: "2026-12-04" });
eq("finds the name and email", contactOf(dana), { first: "Dana", email: "dana@corp.com" });
eq("a team isn't a person", contactOf({ contact: "HR Team, jobs@corp.com" }).first, "");
eq("a phone isn't a person", contactOf({ contact: "+973 3300 0000" }).first, "");
const mail = followUpNote(dana, "email", "Sara Ali");
assert("email says who, what and when", mail.body.startsWith("Hi Dana,\n\nI applied for the Analyst role at Corp on 4 December.") && mail.body.endsWith("Best regards,\nSara Ali"), mail.body);
for (const kind of ["email", "linkedin", "thanks"] as const)
  for (const j of [dana, job("", { job_title: "", company: "", date_applied: null }), job("X", { stage: "Interview" }), job("X", { notes: `Followed up on 2026-12-10` })]) {
    const n = followUpNote(j, kind, "");
    assert(`${kind} has no gaps`, !/undefined|null|\[|  |—| ,/.test(n.subject + n.body) && n.body.length > 60, n.body);
  }
assert("a second message reads like one", /wrote to you/.test(followUpNote(job("X", { notes: "Followed up on 2026-12-10" }), "email", "").body));
assert("mail link is safe", mailLink("a@b.com", "Hi & bye", "Line 1\nLine 2") === "mailto:a@b.com?subject=Hi%20%26%20bye&body=Line%201%0ALine%202");
eq("job link for Analyze", analyzeLink(job("A & B", { link: "https://x.com/1?a=b" })), "/analyze?link=https%3A%2F%2Fx.com%2F1%3Fa%3Db&company=A+%26+B&title=Analyst");

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
