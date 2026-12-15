// ─── Pipeline board: columns, moves, follow-ups, funnel, timeline ───────────
// A job is stored with three fields (status, response, stage). The board shows them as
// one column. Pure functions only, so they are easy to test.

import type { JobInput } from "./tracker";

export const BOARD = ["Saved", "Applied", "Interviewing", "Offer", "Rejected"] as const;
export type BoardStage = (typeof BOARD)[number];

type Fields = Pick<JobInput, "status" | "response" | "stage">;

/** The one column a job belongs to. The most final outcome wins. */
export function boardStage(j: Fields): BoardStage {
  if (j.response === "Rejected" || j.response === "Not interested") return "Rejected";
  if (j.response === "Offer") return "Offer";
  if (j.response === "Called for interview" || j.stage === "Interview" || j.stage === "Assessment") return "Interviewing";
  return j.status === "Applied" ? "Applied" : "Saved";
}

/** The field changes that put a job in a column. Only fields that change are returned. */
export function moveTo(j: JobInput, stage: BoardStage, today: string): Partial<JobInput> {
  switch (stage) {
    case "Saved":
      return { status: "Not applied yet", response: "No response", stage: "None" };
    case "Applied":
      return { status: "Applied", response: "No response", stage: "None", ...(j.date_applied ? {} : { date_applied: today }) };
    case "Interviewing":
      return {
        status: "Applied",
        response: "Called for interview",
        ...(j.stage === "Interview" || j.stage === "Assessment" ? {} : { stage: "Interview" }),
        ...(j.date_applied ? {} : { date_applied: today }),
      };
    case "Offer":
      return { status: "Applied", response: "Offer", ...(j.date_applied ? {} : { date_applied: today }) };
    case "Rejected":
      return { status: "Applied", response: "Rejected", ...(j.date_applied ? {} : { date_applied: today }) };
  }
}

// ─── Follow-ups ─────────────────────────────────────────────────────────────

const DAY = 86_400_000;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const utc = (d: string) => Date.parse(`${d}T00:00:00Z`);

/** yyyy-mm-dd plus n days. */
export function addDays(date: string, n: number): string {
  return new Date(utc(date) + n * DAY).toISOString().slice(0, 10);
}

export type FollowUpState = "none" | "overdue" | "today" | "soon" | "later";

/** How close a follow-up date is. days is negative when it has passed. */
export function followUp(date: string | null | undefined, today: string): { state: FollowUpState; days: number } {
  if (!date || !ISO.test(date)) return { state: "none", days: 0 };
  const days = Math.round((utc(date) - utc(today)) / DAY);
  return { state: days < 0 ? "overdue" : days === 0 ? "today" : days <= 3 ? "soon" : "later", days };
}

/** Jobs that are still open (not rejected, no offer yet) are the ones worth following up. */
const isOpen = (j: Fields) => ["Applied", "Interviewing"].includes(boardStage(j));

// ─── Funnel bar ─────────────────────────────────────────────────────────────

export interface Funnel {
  applied: number;
  saved: number;
  /** Percent of applications with any reply, whole number. */
  responseRate: number;
  interviewing: number;
  dueFollowUps: number;
}

export function funnel(jobs: JobInput[], today: string): Funnel {
  const applied = jobs.filter((j) => j.status === "Applied");
  const replied = applied.filter((j) => j.response !== "No response" || j.stage !== "None");
  return {
    applied: applied.length,
    saved: jobs.filter((j) => boardStage(j) === "Saved").length,
    responseRate: applied.length ? Math.round((replied.length / applied.length) * 100) : 0,
    interviewing: jobs.filter((j) => boardStage(j) === "Interviewing").length,
    dueFollowUps: jobs.filter((j) => isOpen(j) && ["overdue", "today"].includes(followUp(j.follow_up, today).state)).length,
  };
}

// ─── Timeline ───────────────────────────────────────────────────────────────

export interface TimelineEvent {
  label: string;
  /** yyyy-mm-dd, or null for the current state. */
  date: string | null;
  kind: "added" | "check" | "applied" | "followup" | "now";
}

/** What we know about a job, in date order, ending with where it stands now.
 *  Built from the job's own dates and its latest check, so it never invents history. */
export function timeline(
  j: JobInput & { created_at?: string },
  check?: { id: string; created_at: string; fit?: number } | null,
): TimelineEvent[] {
  const events: TimelineEvent[] = [];
  if (j.created_at) events.push({ label: "Added to tracker", date: j.created_at.slice(0, 10), kind: "added" });
  if (j.status === "Applied" && j.date_applied) events.push({ label: "Applied", date: j.date_applied, kind: "applied" });
  if (check) events.push({ label: "Checked and tailored", date: check.created_at.slice(0, 10), kind: "check" });
  if (j.follow_up) events.push({ label: "Follow up", date: j.follow_up, kind: "followup" });
  events.sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
  events.push({ label: `Now: ${boardStage(j).toLowerCase()}`, date: null, kind: "now" });
  return events;
}
