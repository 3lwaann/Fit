// ─── Dashboard insights ─────────────────────────────────────────────────────
// Rates, odds ("1 interview per N applications"), pace, a simple 30-day forecast,
// follow-up reminders and which sources work best. Pure functions, easy to test.
import { canonicalSource } from "./source";
import { computeMetrics, countBy, MONTHS, roleCategory, roleTitle, type Count, type JobInput } from "./tracker";

export type Range = "all" | "7" | "30" | "90" | "365";
export const RANGES: { value: Range; label: string }[] = [
  { value: "7", label: "7d" },
  { value: "30", label: "30d" },
  { value: "90", label: "90d" },
  { value: "365", label: "1y" },
  { value: "all", label: "All" },
];

const DAY = 86_400_000;
const time = (d: string) => Date.parse(`${d}T00:00:00Z`);
const ageDays = (d: string, now: number) => Math.floor((now - time(d)) / DAY);

export const isApplied = (j: JobInput) => j.status === "Applied";
export const gotResponse = (j: JobInput) => j.response !== "No response" || j.stage !== "None";
export const reachedInterview = (j: JobInput) =>
  j.stage === "Interview" || j.response === "Called for interview" || j.response === "Offer";
export const reachedAssessment = (j: JobInput) => j.stage === "Assessment";
export const gotOffer = (j: JobInput) => j.response === "Offer";

export function filterByRange<T extends JobInput>(jobs: T[], range: Range, now = Date.now()): T[] {
  if (range === "all") return jobs;
  const from = now - Number(range) * DAY;
  return jobs.filter((j) => j.date_applied && time(j.date_applied) >= from);
}

/** Percent with one decimal, e.g. 3.6. */
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : 0);
/** "1 in N" ratio, or null when it never happened. */
const oneIn = (n: number, d: number) => (n ? Math.max(1, Math.round(d / n)) : null);

/** Monday 00:00 UTC of the week containing t. */
function weekStart(t: number): number {
  const d = new Date(t);
  const day = (d.getUTCDay() + 6) % 7;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - day * DAY;
}

export interface FunnelStep {
  label: string;
  value: number;
  /** Share of all applications. */
  ofTotal: number;
  /** Share of the step before. */
  ofPrevious: number;
}

export interface SourceStat {
  label: string;
  apps: number;
  responseRate: number;
  interviewRate: number;
}

export interface FollowUp<T> {
  job: T;
  days: number;
}

export interface Insights<T extends JobInput = JobInput> {
  applied: number;
  notApplied: number;
  responded: number;
  assessments: number;
  interviews: number;
  offers: number;
  rejected: number;
  awaiting: number;
  responseRate: number;
  interviewRate: number;
  offerRate: number;
  rejectionRate: number;
  perResponse: number | null;
  perInterview: number | null;
  perOffer: number | null;
  funnel: FunnelStep[];
  /** Applications per week over the last 4 weeks. */
  pace: number;
  thisWeek: number;
  lastWeek: number;
  streakWeeks: number;
  weekly: Count[];
  forecast: {
    apps: number;
    interviews: number;
    offers: number;
    /** Applications until the next expected interview, at the current interview rate. */
    appsToInterview: number | null;
    /** Weeks until the next expected interview, at the current pace. */
    weeksToInterview: number | null;
  };
  followUps: FollowUp<T>[];
  ghosted: number;
  sources: SourceStat[];
  monthly: Count[];
  byLocation: Count[];
  byRole: Count[];
  byStage: Count[];
  /** Role types with how each one performs, most applied first. */
  roles: SourceStat[];
  /** The job titles you apply to most, cleaned up (top 6). */
  topTitles: Count[];
}

export function computeInsights<T extends JobInput>(allJobs: T[], range: Range = "all", now = Date.now()): Insights<T> {
  const jobs = filterByRange(allJobs, range, now).filter(isApplied);
  const applied = jobs.length;
  const count = (fn: (j: JobInput) => boolean) => jobs.filter(fn).length;

  const responded = count(gotResponse);
  const progressed = count((j) => reachedAssessment(j) || reachedInterview(j));
  const interviews = count(reachedInterview);
  const offers = count(gotOffer);
  const rejected = count((j) => j.response === "Rejected");

  const step = (label: string, value: number, prev: number): FunnelStep => ({
    label,
    value,
    ofTotal: pct(value, applied),
    ofPrevious: pct(value, prev),
  });
  const funnel = [
    step("Applied", applied, applied),
    step("Got a response", responded, applied),
    step("Assessment or interview", progressed, responded),
    step("Interview", interviews, progressed),
    step("Offer", offers, interviews),
  ];

  // Pace and weekly activity always use every dated application, whatever the range.
  const dated = allJobs.filter((j) => isApplied(j) && j.date_applied).map((j) => time(j.date_applied!));
  const thisWeekStart = weekStart(now);
  const inWeek = (start: number) => dated.filter((t) => t >= start && t < start + 7 * DAY).length;
  const weekly: Count[] = [];
  for (let i = 11; i >= 0; i--) {
    const start = thisWeekStart - i * 7 * DAY;
    const d = new Date(start);
    weekly.push({ label: `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`, value: inWeek(start) });
  }
  const thisWeek = inWeek(thisWeekStart);
  const lastWeek = inWeek(thisWeekStart - 7 * DAY);
  // Streak: weeks in a row with at least one application (this week may still be empty).
  let streakWeeks = 0;
  for (let start = thisWeek ? thisWeekStart : thisWeekStart - 7 * DAY; inWeek(start) > 0; start -= 7 * DAY) streakWeeks++;

  const pace = Math.round((dated.filter((t) => t > now - 28 * DAY && t <= now).length / 4) * 10) / 10;
  const interviewRate = pct(interviews, applied);
  const offerRate = pct(offers, applied);
  const perInterview = oneIn(interviews, applied);
  const apps30 = Math.round((pace * 30) / 7);

  // Follow-ups: applied 7–30 days ago with no response yet. Older ones count as ghosted.
  const waiting = jobs
    .filter((j) => j.date_applied && !gotResponse(j))
    .map((j) => ({ job: j, days: ageDays(j.date_applied!, now) }));
  const followUps = waiting
    .filter((w) => w.days >= 7 && w.days <= 30)
    .sort((a, b) => b.days - a.days);
  const ghosted = waiting.filter((w) => w.days > 30).length;

  // Source performance (only sources with at least 3 applications).
  const groups = new Map<string, { label: string; jobs: JobInput[] }>();
  for (const j of jobs) {
    const label = canonicalSource(j.source) || "Unspecified";
    const g = groups.get(label.toLowerCase()) ?? { label, jobs: [] };
    g.jobs.push(j);
    groups.set(label.toLowerCase(), g);
  }
  const sources = Array.from(groups.values())
    .filter((g) => g.jobs.length >= 3)
    .map((g) => ({
      label: g.label,
      apps: g.jobs.length,
      responseRate: pct(g.jobs.filter(gotResponse).length, g.jobs.length),
      interviewRate: pct(g.jobs.filter((j) => reachedAssessment(j) || reachedInterview(j)).length, g.jobs.length),
    }))
    .sort((a, b) => b.interviewRate - a.interviewRate || b.responseRate - a.responseRate || b.apps - a.apps);

  // Role types: how many you apply to, and how each one does.
  const roleGroups = new Map<string, JobInput[]>();
  for (const j of jobs) {
    const r = roleCategory(j.job_title);
    roleGroups.set(r, [...(roleGroups.get(r) ?? []), j]);
  }
  const roles = Array.from(roleGroups.entries())
    .map(([label, g]) => ({
      label,
      apps: g.length,
      responseRate: pct(g.filter(gotResponse).length, g.length),
      interviewRate: pct(g.filter((j) => reachedAssessment(j) || reachedInterview(j)).length, g.length),
    }))
    .sort((a, b) => b.apps - a.apps || a.label.localeCompare(b.label));

  const titleCounts = new Map<string, Count>();
  for (const j of jobs) {
    const t = roleTitle(j.job_title);
    if (!t) continue;
    const c = titleCounts.get(t.toLowerCase()) ?? { label: t, value: 0 };
    c.value++;
    titleCounts.set(t.toLowerCase(), c);
  }
  const topTitles = Array.from(titleCounts.values())
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))
    .slice(0, 6);

  const m = computeMetrics(jobs);
  return {
    applied,
    notApplied: filterByRange(allJobs, range, now).length - applied,
    responded,
    assessments: count(reachedAssessment),
    interviews,
    offers,
    rejected,
    awaiting: applied - responded,
    responseRate: pct(responded, applied),
    interviewRate,
    offerRate,
    rejectionRate: pct(rejected, applied),
    perResponse: oneIn(responded, applied),
    perInterview,
    perOffer: oneIn(offers, applied),
    funnel,
    pace,
    thisWeek,
    lastWeek,
    streakWeeks,
    weekly,
    forecast: {
      apps: apps30,
      interviews: Math.round((apps30 * interviewRate) / 100 * 10) / 10,
      offers: Math.round((apps30 * offerRate) / 100 * 10) / 10,
      appsToInterview: perInterview,
      weeksToInterview: perInterview && pace ? Math.max(1, Math.round(perInterview / pace)) : null,
    },
    followUps: followUps as FollowUp<T>[],
    ghosted,
    sources,
    monthly: m.monthly,
    byLocation: m.byLocation,
    byRole: m.byRole,
    roles,
    topTitles,
    byStage: countBy(jobs, (j) => j.stage, 4),
  };
}
