// Tests for dashboard insights. Run with:  npm run test:insights
import { computeInsights, filterByRange } from "./insights";
import { EMPTY_JOB, type JobInput } from "./tracker";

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

const NOW = Date.parse("2026-06-10T12:00:00Z"); // a Wednesday
const daysAgo = (n: number) => new Date(NOW - n * 86_400_000).toISOString().slice(0, 10);
const job = (p: Partial<JobInput>): JobInput => ({ ...EMPTY_JOB, company: "Co", job_title: "Analyst", ...p });

// 20 applications over the last ~60 days; 2 interviews (1 became an offer), 1 assessment, 3 rejections.
const jobs: JobInput[] = Array.from({ length: 20 }, (_, i) => job({ date_applied: daysAgo(i * 3), source: i % 2 ? "LinkedIn" : "Email" }));
jobs[2] = { ...jobs[2], stage: "Interview", response: "Called for interview" };
jobs[4] = { ...jobs[4], stage: "Interview", response: "Offer" };
jobs[6] = { ...jobs[6], stage: "Assessment" };
jobs[8] = { ...jobs[8], response: "Rejected" };
jobs[10] = { ...jobs[10], response: "Rejected" };
jobs[12] = { ...jobs[12], response: "Rejected" };
jobs.push(job({ status: "Not applied yet", date_applied: daysAgo(1) }));

const r = computeInsights(jobs, "all", NOW);
assert("counts only applied jobs", r.applied === 20 && r.notApplied === 1, `${r.applied} ${r.notApplied}`);
assert("responses include rejections and progress", r.responded === 6, String(r.responded));
assert("interviews include offers", r.interviews === 2 && r.offers === 1);
assert("1 interview per 10 applications", r.perInterview === 10, String(r.perInterview));
assert("1 offer per 20", r.perOffer === 20);
assert("rates", r.interviewRate === 10 && r.responseRate === 30 && r.rejectionRate === 15);
assert("funnel never grows", r.funnel.every((s, i) => i === 0 || s.value <= r.funnel[i - 1].value), JSON.stringify(r.funnel));
assert("funnel step shares", r.funnel[1].ofPrevious === 30 && r.funnel[2].value === 3);
assert("pace from last 4 weeks", r.pace === 2.5, String(r.pace)); // 10 apps in 28 days (0..27 step 3)
assert("12 weekly buckets", r.weekly.length === 12);
assert("this week counted", r.thisWeek === 1 && r.lastWeek === 3, `${r.thisWeek} ${r.lastWeek}`);
assert("streak", r.streakWeeks >= 8, String(r.streakWeeks));
assert("forecast apps", r.forecast.apps === 11, String(r.forecast.apps));
assert("forecast interviews", r.forecast.interviews === 1.1, String(r.forecast.interviews));
assert("weeks to next interview", r.forecast.weeksToInterview === 4, String(r.forecast.weeksToInterview));
assert("follow-ups are 7-30 days old with no response", r.followUps.every((f) => f.days >= 7 && f.days <= 30) && r.followUps.length > 0);
assert("follow-ups oldest first", r.followUps[0].days >= r.followUps[r.followUps.length - 1].days);
assert("ghosted older than 30 days", r.ghosted > 0);
assert("source stats", r.sources.length === 2 && r.sources.every((s) => s.apps === 10));

const last30 = filterByRange(jobs, "30", NOW);
assert("range filter", last30.length === 11, String(last30.length));
const last7 = filterByRange(jobs, "7", NOW);
assert("7-day range", last7.length === 4 && computeInsights(jobs, "7", NOW).applied === 3, String(last7.length));
const empty = computeInsights([], "all", NOW);
assert("empty data is safe", empty.applied === 0 && empty.perInterview === null && empty.forecast.weeksToInterview === null);
assert("empty roles are safe", empty.roles.length === 0 && empty.topTitles.length === 0);

const mixed = computeInsights(
  [
    job({ job_title: "Data Analyst", date_applied: daysAgo(1), response: "Called for interview" }),
    job({ job_title: "Senior Data Analyst (Remote)", date_applied: daysAgo(2) }),
    job({ job_title: "Data analyst - Dubai", date_applied: daysAgo(3), response: "Rejected" }),
    job({ job_title: "Accountant", date_applied: daysAgo(4) }),
    job({ job_title: "Data Analyst", date_applied: daysAgo(5), status: "Not applied yet" }),
  ],
  "all",
  NOW,
);
assert("roles counted by type", mixed.roles[0].label === "Data & BI" && mixed.roles[0].apps === 3 && mixed.roles[1].label === "Finance & Accounting", JSON.stringify(mixed.roles));
assert("role reply and interview rates", mixed.roles[0].responseRate === 66.7 && mixed.roles[0].interviewRate === 33.3, JSON.stringify(mixed.roles[0]));
assert("titles grouped after clean-up", mixed.topTitles[0].label === "Data Analyst" && mixed.topTitles[0].value === 3, JSON.stringify(mixed.topTitles));
assert("not-applied jobs skipped in roles", mixed.roles.reduce((n, r) => n + r.apps, 0) === 4);

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
