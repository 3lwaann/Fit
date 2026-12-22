// Tests for interview prep, "Do next" and follow-up messages.
import { buildPrep, prepText, questionFor } from "./prep";
import { COMMON, QUESTIONS } from "./library/questions";
import { FAMILIES } from "./library/roles";
import { analyzeLink, contactOf, followedUp, followUpNote, logFollowUp, mailLink, nextSteps } from "./nextSteps";
import { EMPTY_OUTREACH, type Outreach } from "./outreach";
import { EMPTY_JOB, type Job } from "./tracker";
import type { AnalysisReport, Match } from "./types";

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

// ── Questions ──
for (const [req, want] of [
  ["Strong SQL skills", "What have you used SQL for? Give me one example."],
  ["3+ years of experience in data analysis", "Tell me about your experience with data analysis."],
  ["Ability to work under pressure", "Tell me about a time you had to work under pressure."],
  ["Gather business requirements and write BRDs", "Tell me about a time you had to gather business requirements and write BRDs."],
  ["Fluent English and Arabic", "Can we do part of this interview in Arabic?"],
  ["Minimum 2 years' experience in a customer service role", "Tell me about your experience in a customer service role."],
] as const)
  eq(req, questionFor(req), want);
eq("a trait that is a noun", questionFor("Excellent communication skills", true), "Tell me about a time your communication skills made a difference.");
eq("a trait that isn't", questionFor("Team player", true), 'The post says "Team player". When did you show that?');
assert("every kind of job has questions", FAMILIES.every((f) => QUESTIONS[f.id]?.ask.length === 3 && QUESTIONS[f.id].back.length === 2), FAMILIES.filter((f) => !QUESTIONS[f.id]).map((f) => f.id).join());
const bank = [...COMMON, ...Object.values(QUESTIONS).flatMap((q) => [...q.ask, ...q.back])];
assert("no question is in the library twice", new Set(bank).size === bank.length);

const RESUME = `Sara Ali
Data Analyst | Business Informatics Graduate
Manama, Bahrain | +973 3300 0000 | sara@example.com

SUMMARY
Graduate who likes data and business.

HIGHLIGHTED SKILLS
Tools: Microsoft Excel | Power BI | SQL

EXPERIENCE
Research Intern | Gulf Fintech Lab | Manama | Jun 2024 - Dec 2024
- Built a Power BI dashboard that tracked startup funding across 6 countries
- Organized office events

Operations Intern | Harbor Bank | Manama | Jan 2023 - May 2023
- Reconciled daily card transactions in Microsoft Excel and flagged errors

PROJECTS
Customer Churn Model | Python | 2024
- Trained a random forest model on 7,000 customer records with 81% accuracy

EDUCATION
BSc Business Informatics | University of Bahrain | 2020 - 2024`;
const match = (requirement: string, verdict: Match["verdict"], evidence: string[], more: Partial<Match> = {}): Match => ({ requirement, category: "hard_skill", type: "must_have", years_required: null, verdict, evidence, reasoning: "", ...more });
const report = {
  matches: [
    match("Experience with Power BI dashboards", "strong", ["Power BI", "Built a Power BI dashboard that tracked startup funding across 6 countries"]),
    match("Microsoft Excel", "partial", ["Reconciled daily card transactions in Microsoft Excel"]),
    match("Confluence", "none", [], { type: "preferred" }),
    match("Bachelor's degree in Business", "strong", ["BSc Business Informatics"], { category: "qualification" }),
  ],
  subjectiveTraits: ["Team player"],
} as unknown as AnalysisReport;
const p = buildPrep({ resume: RESUME, report, title: "Business Analyst", company: "Acme", jdText: "Map processes. Requirements: Power BI, Excel." });
const by = (t: string) => p.questions.find((q) => q.ask === t)!;
assert("a real line is shown as proof, not a word from the skills list", /tracked startup funding/.test(by("Experience with Power BI dashboards").proof!.line) && by("Experience with Power BI dashboards").proof!.where === "Research Intern, Gulf Fintech Lab", JSON.stringify(by("Experience with Power BI dashboards").proof));
assert("states follow the check", by("Microsoft Excel").state === "close" && by("Confluence").state === "none" && !by("Confluence").proof);
assert("a missing skill gets honest advice", /say so/.test(by("Confluence").tip));
assert("no question about a degree", !p.questions.some((q) => /degree/i.test(q.text)));
assert("traits become questions", Boolean(by("Team player")));
assert("the company is named", p.questions.some((q) => q.text === "Why do you want to work at Acme?"));
assert("question ids are unique", new Set(p.questions.map((q) => q.id)).size === p.questions.length);
assert("numbers come from the CV, without years", p.numbers.length === 2 && p.numbers[0].numbers[0] === "6" && p.numbers[1].numbers.join() === "7,000,81%", JSON.stringify(p.numbers));
assert("the intro uses their own title and last role", /^Data Analyst, last role: Research Intern at Gulf Fintech Lab$/.test(p.intro[0].text), p.intro[0].text);
assert("the copy holds their notes", prepText(p, { notes: { [by("Confluence").id]: "Used Notion instead" }, ready: [] }, "Business Analyst", "Acme").includes("    Used Notion instead"));
const bare = buildPrep({ resume: "Just some text", report: { matches: [] } as unknown as AnalysisReport, title: "", company: "", jdText: "" });
assert("works with almost nothing", bare.questions.length >= 7 && bare.intro.every((i) => i.text.trim() && !/undefined/.test(i.text)));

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
