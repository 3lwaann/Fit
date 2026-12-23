// Masters applications: the programs, their dates, and what is still missing for each.
// Pure functions only, so they are easy to test.

import { followUp } from "./board";

export const MASTER_STATUSES = ["Shortlisted", "Preparing", "Submitted", "Interview", "Offer", "Waitlisted", "Enrolled", "Rejected"] as const;
export type MasterStatus = (typeof MASTER_STATUSES)[number];

export interface CheckItem {
  name: string;
  done: boolean;
}

/** Everything that isn't searched or sorted in the database lives in one "details" field there,
 *  so a new detail never needs a database change. */
export interface MasterDetails {
  country: string;
  link: string;
  intake: string; // "September 2027"
  fees: string;
  funding: string; // scholarship name or amount
  funding_deadline: string | null;
  date_submitted: string | null;
  /** The next date after applying. What it means depends on the status, see nextDateLabel. */
  next_date: string | null;
  checklist: CheckItem[];
  notes: string;
}

export interface MasterInput extends MasterDetails {
  university: string;
  program: string;
  status: MasterStatus;
  deadline: string | null;
}

export interface Master extends MasterInput {
  id: string;
  created_at: string;
}

/** What most programs ask for. Each program has its own copy that can be changed. */
export const DEFAULT_CHECKLIST = ["Personal statement", "CV", "Transcript", "Degree certificate", "Reference 1", "Reference 2", "English test", "Passport copy", "Application fee"];
export const MORE_ITEMS = ["GMAT or GRE", "Portfolio", "Research proposal", "Scholarship form"];
/** Once you have one of these, you have it for every program. */
const SHARED = /^(transcript|degree certificate|english test|passport copy|gmat or gre)$/i;

export const EMPTY_MASTER: MasterInput = {
  university: "",
  program: "",
  status: "Shortlisted",
  deadline: null,
  country: "",
  link: "",
  intake: "",
  fees: "",
  funding: "",
  funding_deadline: null,
  date_submitted: null,
  next_date: null,
  checklist: DEFAULT_CHECKLIST.map((name) => ({ name, done: false })),
  notes: "",
};

/** Not sent yet, so the deadline and the checklist matter. */
export const isToSend = (m: Pick<MasterInput, "status">) => m.status === "Shortlisted" || m.status === "Preparing";
/** Sent, and no final answer yet. */
export const isWaiting = (m: Pick<MasterInput, "status">) => ["Submitted", "Interview", "Waitlisted"].includes(m.status);

/** A new program starts with the list of your latest one, and what you already have stays ticked. */
export function startingChecklist(list: Master[]): CheckItem[] {
  const have = new Set(list.flatMap((m) => m.checklist.filter((c) => c.done && SHARED.test(c.name)).map((c) => c.name.toLowerCase())));
  const latest = [...list].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  const names = latest?.checklist.length ? latest.checklist.map((c) => c.name) : DEFAULT_CHECKLIST;
  return names.map((name) => ({ name, done: have.has(name.toLowerCase()) }));
}

/** Field changes when you pick a status. */
export function setMasterStatus(m: MasterInput, status: MasterStatus, today: string): Partial<MasterInput> {
  if (status === m.status) return {};
  // The next date belonged to the old status ("Interview on"), so it doesn't carry over.
  const patch: Partial<MasterInput> = { status, next_date: null };
  if (status === "Submitted" && !m.date_submitted) patch.date_submitted = today;
  if (isToSend({ status })) patch.date_submitted = null;
  return patch;
}

/** What the next date means now, or null when there is nothing left to wait for. */
export function nextDateLabel(status: MasterStatus): string | null {
  if (status === "Submitted" || status === "Waitlisted") return "Answer expected by";
  if (status === "Interview") return "Interview on";
  if (status === "Offer") return "Reply to the offer by";
  return null;
}

export const progress = (m: Pick<MasterInput, "checklist">) => ({ done: m.checklist.filter((c) => c.done).length, total: m.checklist.length });

export type DateTone = "late" | "soon" | "near" | "calm";
export interface KeyDate {
  kind: "deadline" | "funding" | "next";
  label: string;
  date: string;
  days: number; // negative when it has passed
  tone: DateTone;
}

const toneOf = (days: number): DateTone => (days < 0 ? "late" : days <= 7 ? "soon" : days <= 30 ? "near" : "calm");

/** The dates that still matter for a program, nearest first. */
export function keyDates(m: MasterInput, today: string): KeyDate[] {
  const out: KeyDate[] = [];
  const add = (kind: KeyDate["kind"], label: string, date: string | null) => {
    const f = followUp(date, today);
    if (f.state !== "none") out.push({ kind, label, date: date!, days: f.days, tone: toneOf(f.days) });
  };
  if (isToSend(m)) {
    add("deadline", "Deadline", m.deadline);
    // A scholarship date that has passed is gone. It should not hide the real deadline.
    if (followUp(m.funding_deadline, today).days >= 0) add("funding", "Scholarship deadline", m.funding_deadline);
  } else {
    const label = nextDateLabel(m.status);
    if (label) add("next", label, m.next_date);
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** "in 12 days", "tomorrow", "today", "3 days ago". */
export function inDays(days: number): string {
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
}

/** Work first (nearest deadline on top), then answers you wait for, then what is decided. */
export function sortMasters<T extends Master>(list: T[], today: string): T[] {
  const group = (m: T) => (isToSend(m) ? 0 : m.status === "Offer" ? 1 : isWaiting(m) ? 2 : m.status === "Enrolled" ? 3 : 4);
  return [...list].sort((a, b) => group(a) - group(b) || (keyDates(a, today)[0]?.date ?? "9999").localeCompare(keyDates(b, today)[0]?.date ?? "9999") || a.university.localeCompare(b.university));
}

export interface MastersSummary {
  total: number;
  toSend: number;
  sent: number;
  waiting: number;
  offers: number;
  next: { days: number; university: string } | null;
}

export function mastersSummary(list: Master[], today: string): MastersSummary {
  const coming = list
    .filter(isToSend)
    .map((m) => ({ university: m.university, days: followUp(m.deadline, today).state === "none" ? -1 : followUp(m.deadline, today).days }))
    .filter((d) => d.days >= 0)
    .sort((a, b) => a.days - b.days);
  const toSend = list.filter(isToSend).length;
  return {
    total: list.length,
    toSend,
    sent: list.length - toSend,
    waiting: list.filter(isWaiting).length,
    offers: list.filter((m) => m.status === "Offer" || m.status === "Enrolled").length,
    next: coming[0] ?? null,
  };
}

/** Is this the same program at the same university? Used to stop double entries. */
export const masterKey = (m: Pick<MasterInput, "university" | "program">) => `${m.university}|${m.program}`.toLowerCase().replace(/[^\p{L}\p{N}|]+/gu, "");

// ─── The saved row ──────────────────────────────────────────────────────────

export interface MasterRow {
  id: string;
  created_at: string;
  university: string;
  program: string;
  status: string;
  deadline: string | null;
  details: Partial<MasterDetails> | null;
}

export function fromRow(r: MasterRow): Master {
  const d = r.details ?? {};
  return {
    ...EMPTY_MASTER,
    ...d,
    checklist: Array.isArray(d.checklist) ? d.checklist.filter((c) => c?.name).map((c) => ({ name: String(c.name), done: Boolean(c.done) })) : EMPTY_MASTER.checklist.map((c) => ({ ...c })),
    id: r.id,
    created_at: r.created_at,
    university: r.university,
    program: r.program,
    status: (MASTER_STATUSES as readonly string[]).includes(r.status) ? (r.status as MasterStatus) : "Shortlisted",
    deadline: r.deadline,
  };
}

export function toRow(m: MasterInput): Omit<MasterRow, "id" | "created_at"> {
  const { university, program, status, deadline, country, link, intake, fees, funding, funding_deadline, date_submitted, next_date, checklist, notes } = m;
  return { university, program, status, deadline, details: { country, link, intake, fees, funding, funding_deadline, date_submitted, next_date, checklist, notes } };
}

// ─── Country from the link ──────────────────────────────────────────────────

const ENDINGS: Record<string, string> = {
  uk: "United Kingdom", edu: "United States", ie: "Ireland", de: "Germany", nl: "Netherlands", fr: "France", es: "Spain", it: "Italy", pt: "Portugal",
  ch: "Switzerland", at: "Austria", be: "Belgium", se: "Sweden", no: "Norway", dk: "Denmark", fi: "Finland", pl: "Poland", cz: "Czechia", hu: "Hungary",
  tr: "Turkey", ca: "Canada", au: "Australia", nz: "New Zealand", sg: "Singapore", hk: "Hong Kong", my: "Malaysia", jp: "Japan", kr: "South Korea",
  cn: "China", in: "India", bh: "Bahrain", sa: "Saudi Arabia", ae: "United Arab Emirates", qa: "Qatar", kw: "Kuwait", om: "Oman", jo: "Jordan", eg: "Egypt", lb: "Lebanon",
};

/** The country a university link points to, or "" when the address doesn't say. */
export function countryFromLink(link: string): string {
  try {
    const host = new URL(link).hostname.toLowerCase();
    return ENDINGS[host.split(".").pop() ?? ""] ?? "";
  } catch {
    return "";
  }
}
