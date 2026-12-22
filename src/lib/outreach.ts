// LinkedIn outreach: the people you message, and where each conversation stands.
// Pure functions only, so they are easy to test.

import { addDays, followUp } from "./board";

export const OUTREACH_STATUSES = ["To send", "Sent", "Replied", "Call set", "Referred", "No reply"] as const;
export type OutreachStatus = (typeof OUTREACH_STATUSES)[number];

export const OUTREACH_GOALS = ["Referral", "Ask about a job", "Coffee chat", "Advice", "Other"] as const;

export interface OutreachInput {
  person: string;
  headline: string; // their role, e.g. "Talent Partner"
  company: string;
  profile_url: string;
  goal: string;
  status: OutreachStatus;
  date_sent: string | null;
  follow_up: string | null;
  message: string; // what you wrote
  notes: string;
}

export interface Outreach extends OutreachInput {
  id: string;
  created_at: string;
}

export const EMPTY_OUTREACH: OutreachInput = {
  person: "",
  headline: "",
  company: "",
  profile_url: "",
  goal: "Referral",
  status: "Sent",
  date_sent: null,
  follow_up: null,
  message: "",
  notes: "",
};

/** How many days after sending, with no reply, a gentle nudge makes sense. */
export const NUDGE_AFTER_DAYS = 5;

const DAY = 86_400_000;
const utc = (d: string) => Date.parse(`${d}T00:00:00Z`);
const daysBetween = (from: string, to: string) => Math.round((utc(to) - utc(from)) / DAY);

const REPLIED: OutreachStatus[] = ["Replied", "Call set", "Referred"];
const OPEN: OutreachStatus[] = ["Sent", "Replied", "Call set"];

/** Field changes when you pick a status. Sending sets today's date and a nudge date. */
export function setStatus(o: OutreachInput, status: OutreachStatus, today: string): Partial<OutreachInput> {
  const patch: Partial<OutreachInput> = { status };
  if (status === "Sent" && !o.date_sent) {
    patch.date_sent = today;
    if (!o.follow_up) patch.follow_up = addDays(today, NUDGE_AFTER_DAYS);
  }
  if (status === "Referred" || status === "No reply") patch.follow_up = null;
  return patch;
}

/** Whether a conversation needs attention today: its follow-up is due, or a sent message
 *  has had no answer for a few days and has no follow-up date yet. */
export function dueState(o: OutreachInput, today: string): "none" | "overdue" | "today" | "nudge" {
  if (!OPEN.includes(o.status)) return "none";
  const f = followUp(o.follow_up, today);
  if (f.state === "overdue") return "overdue";
  if (f.state === "today") return "today";
  if (!o.follow_up && o.status === "Sent" && o.date_sent && daysBetween(o.date_sent, today) >= NUDGE_AFTER_DAYS) return "nudge";
  return "none";
}

export interface OutreachFunnel {
  sent: number;
  toSend: number;
  replyRate: number; // percent of sent messages that got an answer
  calls: number;
  due: number;
}

export function outreachFunnel(list: OutreachInput[], today: string): OutreachFunnel {
  const sent = list.filter((o) => o.status !== "To send");
  const replied = sent.filter((o) => REPLIED.includes(o.status));
  return {
    sent: sent.length,
    toSend: list.length - sent.length,
    replyRate: sent.length ? Math.round((replied.length / sent.length) * 100) : 0,
    calls: list.filter((o) => o.status === "Call set").length,
    due: list.filter((o) => dueState(o, today) !== "none").length,
  };
}

/** Is this the same person at the same company? Used to stop double entries. */
export const outreachKey = (o: Pick<OutreachInput, "person" | "company">) =>
  `${o.person}|${o.company}`.toLowerCase().replace(/[^a-z0-9|]+/g, "");

/** Accept "linkedin.com/in/x" or a full link; return a clean https link, or "" if empty. */
export function cleanProfileUrl(raw: string): string {
  const t = raw.trim();
  if (!t) return "";
  const withScheme = /^https?:\/\//i.test(t) ? t : `https://${t}`;
  try {
    const u = new URL(withScheme);
    return u.hostname.includes(".") ? u.toString() : t;
  } catch {
    return t;
  }
}

/** Guess a name from a LinkedIn link: linkedin.com/in/dana-li-7a3b21 gives "Dana Li".
 *  Returns "" when the link has no readable name. */
export function nameFromProfileUrl(url: string): string {
  const m = url.match(/linkedin\.com\/in\/([^/?#]+)/i);
  if (!m) return "";
  let slug = m[1];
  try {
    slug = decodeURIComponent(slug);
  } catch {
    /* keep the raw text */
  }
  const parts = slug.split("-").filter(Boolean);
  while (parts.length > 1 && /\d/.test(parts[parts.length - 1])) parts.pop();
  if (!parts.length || parts.some((p) => /\d/.test(p))) return "";
  return parts.map((p) => p[0].toUpperCase() + p.slice(1).toLowerCase()).join(" ");
}
