// "Do next" on Home: the few things worth doing today, most urgent first. Pure functions.
// Following up works best one to two weeks after applying, at most twice, so that is what gets suggested.

import { boardStage, followUp } from "./board";
import { inDays, isToSend, keyDates, progress, type Master } from "./masters";
import { dueState, type Outreach } from "./outreach";
import { contactBits, type Job } from "./tracker";

export type StepKind = "due" | "interview" | "outreach" | "masters" | "quiet" | "apply";
export interface NextStep {
  /** Stays the same for the same reason, so "not now" can hide it. */
  id: string;
  kind: StepKind;
  job?: Job;
  person?: Outreach;
  master?: Master;
  title: string;
  sub: string;
  why: string;
}

const DAY = 86_400_000;
const utc = (d: string) => Date.parse(`${d}T00:00:00Z`);
const daysSince = (d: string, today: string) => Math.round((utc(today) - utc(d)) / DAY);

const days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;

export const FROM_DAYS = 7;
export const TO_DAYS = 21;
const MAX_FOLLOW_UPS = 2;

const LOG = /^Followed up on (\d{4}-\d{2}-\d{2})$/gm;
/** Days this job was followed up on, oldest first. Kept as plain lines in the job's notes. */
export const followedUp = (notes: string): string[] => Array.from(notes.matchAll(LOG), (m) => m[1]).sort();
export const logFollowUp = (notes: string, today: string): string =>
  followedUp(notes).includes(today) ? notes : `${notes.trimEnd()}${notes.trim() ? "\n" : ""}Followed up on ${today}`;

export function nextSteps(jobs: Job[], outreach: Outreach[], today: string, hidden: Record<string, string> = {}, masters: Master[] = []): NextStep[] {
  const out: (NextStep & { rank: number })[] = [];
  const add = (rank: number, s: NextStep) => {
    if (!(hidden[s.id] >= today)) out.push({ ...s, rank });
  };
  for (const j of jobs) {
    const stage = boardStage(j);
    const base = { job: j, title: j.company || "Unknown company", sub: j.job_title || "Untitled role" };
    if (stage === "Interviewing") {
      const f = followUp(j.follow_up, today);
      const day = f.state === "today" ? "Follow up today" : f.state === "overdue" ? `Follow-up ${days(-f.days)} late` : null;
      if (day) add(f.state === "overdue" ? 0 : 1, { ...base, id: `due:${j.id}:${j.follow_up}`, kind: "due", why: day });
      else add(2, { ...base, id: `interview:${j.id}`, kind: "interview", why: j.stage === "Assessment" ? "Assessment" : "Interview" });
      continue;
    }
    if (stage === "Saved") {
      const age = daysSince(j.created_at.slice(0, 10), today);
      if (age <= 30) add(5 + age / 100, { ...base, id: `apply:${j.id}`, kind: "apply", why: "Saved, not applied" });
      continue;
    }
    if (stage !== "Applied") continue;
    const f = followUp(j.follow_up, today);
    if (f.state === "overdue" || f.state === "today") {
      add(f.state === "overdue" ? 0 : 1, { ...base, id: `due:${j.id}:${j.follow_up}`, kind: "due", why: f.state === "today" ? "Follow up today" : `Follow-up ${days(-f.days)} late` });
      continue;
    }
    if (f.state !== "none" || !j.date_applied) continue;
    const log = followedUp(j.notes);
    const age = daysSince(log[log.length - 1] ?? j.date_applied, today);
    if (log.length < MAX_FOLLOW_UPS && age >= FROM_DAYS && age <= TO_DAYS)
      // A job with a contact is one you can really write to. Older ones first within the window.
      add(4 - (j.contact.trim() ? 0.5 : 0) - age / 100, { ...base, id: `quiet:${j.id}:${log.length}`, kind: "quiet", why: `No reply in ${days(age)}` });
  }
  for (const o of outreach) {
    const d = dueState(o, today);
    if (d === "none") continue;
    const late = o.follow_up ? daysSince(o.follow_up, today) : 0;
    add(d === "overdue" ? 0.5 : d === "today" ? 1.5 : 3, {
      id: `outreach:${o.id}:${o.follow_up ?? o.date_sent}`,
      kind: "outreach",
      person: o,
      title: o.person || "Someone",
      sub: [o.headline, o.company].filter(Boolean).join(", ") || "LinkedIn",
      why: d === "overdue" ? `Follow-up ${days(late)} late` : d === "today" ? "Follow up today" : "No reply yet",
    });
  }
  for (const m of masters) {
    const d = keyDates(m, today).find((x) => x.kind !== "next" || worthIt(m, x.days));
    if (!d || d.days > 30 || d.days < (d.kind === "next" ? -21 : -7)) continue;
    const { done, total } = progress(m);
    const left = isToSend(m) && total > done ? `${total - done} thing${total - done === 1 ? "" : "s"} left` : "";
    add(d.days < 0 ? 0.4 : d.days <= 3 ? 0.2 + d.days / 100 : d.days <= 14 ? 1.2 + d.days / 100 : 3.2 + d.days / 100, {
      id: `masters:${m.id}:${d.kind}:${d.date}`,
      kind: "masters",
      master: m,
      title: m.university || "Unknown university",
      sub: [m.program, left].filter(Boolean).join(", ") || "Masters",
      why: masterWhy(m, d.kind, d.days),
    });
  }
  // A short list gets done. With hundreds of applications, only the best few of each kind show.
  const left: Partial<Record<StepKind, number>> = { quiet: 6, apply: 3 };
  return out
    .sort((a, b) => a.rank - b.rank)
    .filter((s) => left[s.kind] === undefined || left[s.kind]!-- > 0)
    .map(({ rank: _r, ...s }) => s);
}

/** An interview shows a week before, an offer to answer for a month, and an answer only once it is late. */
const worthIt = (m: Master, days: number) => (m.status === "Offer" ? true : m.status === "Interview" ? days <= 7 && days >= 0 : days < 0);

function masterWhy(m: Master, kind: "deadline" | "funding" | "next", n: number): string {
  if (kind === "next") return m.status === "Offer" ? (n < 0 ? `Offer reply was due ${inDays(n)}` : `Reply to the offer ${inDays(n)}`) : m.status === "Interview" ? `Interview ${inDays(n)}` : `Answer was due ${inDays(n)}`;
  const what = kind === "funding" ? "Scholarship deadline" : "Deadline";
  return n < 0 ? `${what} was ${inDays(n)}` : `${what} ${inDays(n)}`;
}

/** Opens Analyze with this job filled in. */
export const analyzeLink = (j: Pick<Job, "link" | "company" | "job_title">) => {
  const p = new URLSearchParams();
  if (j.link) p.set("link", j.link);
  if (j.company) p.set("company", j.company);
  if (j.job_title) p.set("title", j.job_title);
  return `/analyze?${p}`;
};

// ─── The message ────────────────────────────────────────────────────────────

export type NoteKind = "email" | "linkedin" | "thanks";
export const NOTE_KINDS: { value: NoteKind; label: string }[] = [
  { value: "email", label: "Email" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "thanks", label: "Thank you" },
];

const longDate = (d: string) => new Date(utc(d)).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

/** Who to write to: a name only when the contact field clearly holds one. */
export function contactOf(j: Pick<Job, "contact">): { first: string; email: string } {
  const bits = contactBits(j.contact);
  const name = bits.find((b) => b.kind === "text" && /^[A-Z][\p{L}'’-]+(?: [A-Z][\p{L}'’.-]+){0,3}$/u.test(b.text) && !/\b(hr|team|recruit|talent|department|manager|careers?|linkedin|office|company)\b/i.test(b.text));
  return { first: name?.text.split(" ")[0] ?? "", email: bits.find((b) => b.kind === "email")?.text ?? "" };
}

/** A short message with only what the tracker knows. Nothing to fill in, nothing made up. */
export function followUpNote(j: Job, kind: NoteKind, me: string): { subject: string; body: string } {
  const { first } = contactOf(j);
  const role = j.job_title ? `the ${j.job_title} role` : "the role";
  const at = j.company ? ` at ${j.company}` : "";
  const when = j.date_applied ? ` on ${longDate(j.date_applied)}` : "";
  const again = followedUp(j.notes).length > 0;
  const hello = first ? `Hi ${first},` : "Hello,";
  const interviewing = boardStage(j) === "Interviewing";
  const sign = me ? `\n${me}` : "";
  if (kind === "thanks")
    return {
      subject: `Thank you${j.job_title ? `, ${j.job_title} interview` : ""}`,
      body: `${hello}\n\nThank you for your time and for telling me more about ${role}${at}. I enjoyed the conversation and I'd be glad to join the team.\n\nIf you need anything else from me, just let me know.\n\nBest regards,${sign}`,
    };
  if (kind === "linkedin")
    return {
      subject: "",
      body: interviewing
        ? `${hello.replace("Hello,", "Hi,")} thank you again for the talk about ${role}${at}. Is there any news on the next step? Happy to send anything you need.${sign}`
        : `${hello.replace("Hello,", "Hi,")} I applied for ${role}${at}${when} and I'm still very interested. Are you the right person to ask about it, or could you point me to them? Thank you!${sign}`,
    };
  const open = interviewing
    ? `Thank you again for speaking with me about ${role}${at}. I'm still very interested and wanted to ask if there is any news on the next step.`
    : again
      ? `I wrote to you a little while ago about ${role}${at}. I'm still interested, so I wanted to check once more if the position is open.`
      : `I applied for ${role}${at}${when}. I'm still very interested and wanted to ask if there is any update.`;
  return {
    subject: `${j.job_title || "My"} application${j.company ? `, ${j.company}` : ""}`,
    body: `${hello}\n\n${open}\n\nI'm happy to send anything else you need.\n\nBest regards,${sign}`,
  };
}

export const mailLink = (to: string, subject: string, body: string) =>
  `mailto:${encodeURIComponent(to).replace(/%40/g, "@")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
