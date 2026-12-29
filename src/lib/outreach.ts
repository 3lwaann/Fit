// LinkedIn outreach: the people you message, and where each conversation stands.
// Pure functions only, so they are easy to test.

import { followUp } from "./board";

export const OUTREACH_STATUSES = ["Sent", "Replied", "Call set", "Referred"] as const;
/** "To send" is no longer offered, but someone saved with it keeps it: the message was never sent. */
export type OutreachStatus = (typeof OUTREACH_STATUSES)[number] | "To send";
export const statusLabel = (s: OutreachStatus) => (s === "Sent" ? "Sent, no reply" : s);

export const OUTREACH_GOALS = ["Ask for a job", "Referral", "Advice"] as const;

/** The choices to show, plus the saved one when it is from the older, longer list. */
export const withSaved = <T extends string>(options: readonly T[], saved: T): T[] => (options.includes(saved) ? [...options] : [...options, saved]);

/** Reads older entries into today's shorter lists, where the meaning is the same. */
export function fromSaved<T extends { status: string; goal: string }>(o: T): T {
  return { ...o, status: o.status === "No reply" ? "Sent" : o.status, goal: o.goal === "Ask about a job" ? "Ask for a job" : o.goal };
}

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
  photo?: string; // a small picture, as a data URL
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
  goal: "Ask for a job",
  status: "Sent",
  date_sent: null,
  follow_up: null,
  message: "",
  notes: "",
};

const REPLIED: OutreachStatus[] = ["Replied", "Call set", "Referred"];
const OPEN: OutreachStatus[] = ["Sent", "Replied", "Call set"];

/** Field changes when you pick a status. Sending sets today's date. A follow-up is only ever set by hand. */
export function setStatus(o: OutreachInput, status: OutreachStatus, today: string): Partial<OutreachInput> {
  const patch: Partial<OutreachInput> = { status };
  if (status === "Sent" && !o.date_sent) patch.date_sent = today;
  if (status === "Referred") patch.follow_up = null;
  return patch;
}

/** Whether a conversation needs attention today: the follow-up date you set has come. */
export function dueState(o: OutreachInput, today: string): "none" | "overdue" | "today" {
  if (!OPEN.includes(o.status)) return "none";
  const f = followUp(o.follow_up, today);
  if (f.state === "overdue") return "overdue";
  if (f.state === "today") return "today";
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
  if (/^ACoA[\w-]{20,}$/.test(slug)) return ""; // LinkedIn's internal kind: a code, not a name
  const parts = slug.split("-").filter(Boolean);
  while (parts.length > 1 && /\d/.test(parts[parts.length - 1])) parts.pop();
  if (!parts.length || parts.some((p) => /\d/.test(p))) return "";
  return parts.map((p) => p[0].toUpperCase() + p.slice(1).toLowerCase()).join(" ");
}
