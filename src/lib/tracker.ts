// ─── Job tracker: fields, import mapping, dashboard metrics ─────────────────
// Pure functions only (no database), so they are easy to test.

import { canonicalSource } from "./source";

export const STATUSES = ["Applied", "Not applied yet"] as const;
export const RESPONSES = ["No response", "Called for interview", "Offer", "Rejected", "Not interested", "Other"] as const;
export const STAGES = ["None", "Assessment", "Interview", "Other"] as const;

export interface JobInput {
  company: string;
  job_title: string;
  source: string;
  link: string;
  /** yyyy-mm-dd, or null if unknown. */
  date_applied: string | null;
  location: string;
  status: string;
  response: string;
  stage: string;
  contact: string;
  notes: string;
  /** yyyy-mm-dd of the next follow-up. Optional: older databases don't have the column yet. */
  follow_up?: string | null;
}

export interface Job extends JobInput {
  id: string;
  created_at: string;
}

export const EMPTY_JOB: JobInput = {
  company: "",
  job_title: "",
  source: "",
  link: "",
  date_applied: null,
  location: "",
  status: "Applied",
  response: "No response",
  stage: "None",
  contact: "",
  notes: "",
};

// ─── Cleaning values (for imports from older sheets) ────────────────────────

const str = (v: unknown) => (v == null ? "" : String(v).trim());

export function normalizeResponse(v: unknown): string {
  const s = str(v).toLowerCase();
  if (s.includes("reject")) return "Rejected";
  if (s.includes("not interested")) return "Not interested";
  if (/offer|accept|got in|hired/.test(s)) return "Offer";
  if (/interview|intreview|called/.test(s)) return "Called for interview";
  if (s === "other") return "Other";
  return "No response";
}

export function normalizeStage(v: unknown): string {
  const s = str(v).toLowerCase();
  if (s.includes("interview") || s.includes("intreview")) return "Interview";
  if (/ass?ess?ment|asses|test|task/.test(s)) return "Assessment";
  if (s === "other") return "Other";
  return "None";
}

export function normalizeStatus(v: unknown): string {
  const s = str(v).toLowerCase();
  return s.startsWith("not") || s === "no" ? "Not applied yet" : "Applied";
}

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Turn a cell (Date, Excel serial number, or text) into yyyy-mm-dd. */
export function normalizeDate(v: unknown): string | null {
  if (v == null || v === "") return null;
  if (v instanceof Date) return isNaN(v.getTime()) ? null : iso(new Date(v.getTime() + v.getTimezoneOffset() * 60000));
  if (typeof v === "number") {
    // Excel serial date: days since 1899-12-30.
    if (v < 20000 || v > 80000) return null;
    const d = new Date(Date.UTC(1899, 11, 30) + v * 86400000);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
  }
  const s = str(v);
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (m) {
    let [a, b] = [Number(m[1]), Number(m[2])];
    const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    // Day first when the first number can't be a month, else month first.
    const [day, month] = a > 12 ? [a, b] : [b, a];
    if (month > 12 || day > 31) return null;
    return `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }
  const t = Date.parse(s);
  return isNaN(t) ? null : iso(new Date(t));
}

// ─── Import: find the header row and map columns ────────────────────────────

type Field = keyof JobInput;

// Order matters: the first field whose pattern matches a header claims it.
const HEADER_PATTERNS: [Field, RegExp][] = [
  ["link", /link|url|posting/i],
  ["date_applied", /date/i],
  ["company", /company|employer|organi[sz]ation/i],
  ["job_title", /title|role|position|job/i],
  ["source", /source|platform|channel|found/i],
  ["location", /location|country|city/i],
  ["stage", /stage/i],
  ["response", /update|response|result|outcome/i],
  ["status", /status/i],
  ["contact", /contact|recruiter/i],
  ["notes", /note|comment/i],
];

function mapHeader(row: unknown[]): Partial<Record<Field, number>> {
  const map: Partial<Record<Field, number>> = {};
  row.forEach((cell, i) => {
    const h = str(cell);
    if (!h) return;
    const hit = HEADER_PATTERNS.find(([f, re]) => map[f] === undefined && re.test(h));
    if (hit) map[hit[0]] = i;
  });
  return map;
}

/**
 * Turn sheet rows (from CSV or Excel) into jobs. The header row is found
 * automatically in the first 15 rows (it must name at least 3 known columns). Returns null if no usable header exists.
 */
export function rowsToJobs(rows: unknown[][]): JobInput[] | null {
  const headerIdx = rows
    .slice(0, 15)
    .findIndex((r) => {
      const m = mapHeader(r);
      // A real header names several columns, including company or job title.
      return Object.keys(m).length >= 3 && (m.company !== undefined || m.job_title !== undefined);
    });
  if (headerIdx < 0) return null;
  const map = mapHeader(rows[headerIdx]);
  const get = (r: unknown[], f: Field) => (map[f] === undefined ? undefined : r[map[f]!]);

  return rows
    .slice(headerIdx + 1)
    .map((r) => ({
      company: str(get(r, "company")),
      job_title: str(get(r, "job_title")),
      source: str(get(r, "source")),
      link: str(get(r, "link")),
      date_applied: normalizeDate(get(r, "date_applied")),
      location: str(get(r, "location")),
      status: normalizeStatus(get(r, "status")),
      response: normalizeResponse(get(r, "response")),
      stage: normalizeStage(get(r, "stage")),
      contact: str(get(r, "contact")),
      notes: str(get(r, "notes")),
    }))
    .filter((j) => j.company || j.job_title);
}

/** Key used to skip jobs that are already in the tracker when importing. */
export const jobKey = (j: JobInput) =>
  [j.company, j.job_title, j.date_applied ?? ""].map((s) => s.toLowerCase().replace(/\s+/g, " ").trim()).join("|");

// ─── CSV export ─────────────────────────────────────────────────────────────

const CSV_COLUMNS: [Field, string][] = [
  ["company", "Company"],
  ["job_title", "Job Title"],
  ["source", "Source"],
  ["link", "Link to Posting"],
  ["date_applied", "Date Applied"],
  ["location", "Location"],
  ["status", "Application Status"],
  ["response", "Update"],
  ["stage", "Stage"],
  ["contact", "Contact Person"],
  ["notes", "Notes"],
];

export function jobsToCsv(jobs: JobInput[]): string {
  const cell = (v: unknown) => {
    const s = str(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [CSV_COLUMNS.map(([, h]) => h).join(",")];
  for (const j of jobs) lines.push(CSV_COLUMNS.map(([f]) => cell(j[f])).join(","));
  return lines.join("\n");
}

// ─── Dashboard metrics ──────────────────────────────────────────────────────

export interface Count {
  label: string;
  value: number;
}

// Role types, checked in order: the first match wins.
const ROLE_CATEGORIES: [string, RegExp][] = [
  ["Internship / Graduate", /\b(intern(ship)?|graduate|trainee|apprentice(ship)?|fellow(ship)?|entry[- ]level)\b|\bprogram(me)?\b(?!.*manag)/i],
  ["Business Analyst", /business analys/i],
  ["Data & BI", /\b(data|bi|business intelligence|analytics|insights?|reporting)\b/i],
  ["Client & Sales", /account manag|account exec|relationship|\bclient|customer|\bsales|business develop|partnership/i],
  ["Risk & Compliance", /\brisk|complian|\baml\b|\bkyc\b|fraud|regulat|governance/i],
  ["Finance & Accounting", /financ|account|audit|treasury|\bcredit|invest|banking|\btax\b|payroll/i],
  ["Operations", /operation|\bops\b|process|supply chain|logistic|procurement/i],
  ["Marketing & Comms", /marketing|\bbrand|content|communication|social media|\bpr\b|growth/i],
  ["Product", /\bproduct\b/i],
  ["Project & Program", /project|program(me)? manag|\bpmo\b|scrum/i],
  ["Consulting & Strategy", /consult|strateg|advisory/i],
  ["HR & People", /\bhr\b|human resource|talent|recruit|\bpeople\b/i],
  ["Tech & Engineering", /engineer|developer|software|\bit\b|cyber|security|devops|cloud/i],
  ["Research", /research/i],
  ["Admin & Support", /admin|assistant|coordinator|secretar|reception|office|support/i],
  ["Analyst", /analys/i],
  ["General Application", /general|open application|spontaneous/i],
];

/** Every role type, in a fixed order, for filters. */
export const ROLE_TYPES = [...ROLE_CATEGORIES.map(([n]) => n), "Other"];

export function roleCategory(title: string): string {
  return ROLE_CATEGORIES.find(([, re]) => re.test(title))?.[0] ?? "Other";
}

const SENIORITY = /\b(senior|junior|sr|jr|lead|principal|entry[- ]level|i{1,3}|iv|[1-3])\b\.?/gi;
const SMALL = new Set(["and", "of", "the", "for", "in", "to", "&"]);
const KEEP_UPPER = /^(bi|hr|it|ai|ml|pr|qa|ux|ui|aml|kyc|esg|crm|erp|sql|pmo)$/i;

/** A job title cleaned up so the same role groups together:
 *  "Senior Data Analyst (Remote) - Dubai" → "Data Analyst". */
export function roleTitle(title: string): string {
  let t = (title ?? "").replace(/\(.*?\)|\[.*?\]/g, " ").split(/\s[-–|@]\s|\s+at\s+/i)[0];
  t = t.replace(SENIORITY, " ").replace(/[^\p{L}\p{N}&/ ]+/gu, " ").replace(/\s+/g, " ").trim().toLowerCase();
  if (!t) return "";
  return t
    .split(" ")
    .map((w, i) => (KEEP_UPPER.test(w) ? w.toUpperCase() : i && SMALL.has(w) ? w : w[0].toUpperCase() + w.slice(1)))
    .join(" ");
}

/** Count by a key, biggest first; anything past `max` folds into "Other". */
export function countBy(jobs: JobInput[], key: (j: JobInput) => string, max = 6): Count[] {
  const m = new Map<string, { label: string; value: number }>();
  for (const j of jobs) {
    const label = key(j).trim() || "Unspecified";
    const k = label.toLowerCase();
    const e = m.get(k) ?? { label, value: 0 };
    e.value++;
    m.set(k, e);
  }
  const sorted = Array.from(m.values()).sort((a, b) => b.value - a.value);
  if (sorted.length <= max) return sorted;
  const rest = sorted.slice(max - 1).reduce((s, c) => s + c.value, 0);
  return [...sorted.slice(0, max - 1), { label: "Other", value: rest }];
}

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Applications per month, from the first to the last month with data (last 12 at most). */
function monthly(jobs: JobInput[]): Count[] {
  const keys = jobs.map((j) => j.date_applied?.slice(0, 7)).filter((k): k is string => Boolean(k));
  if (keys.length === 0) return [];
  const counts = new Map<string, number>();
  keys.forEach((k) => counts.set(k, (counts.get(k) ?? 0) + 1));
  const sorted = Array.from(counts.keys()).sort();
  let [y, mo] = sorted[0].split("-").map(Number);
  const [ly, lm] = sorted[sorted.length - 1].split("-").map(Number);
  const out: Count[] = [];
  while (y < ly || (y === ly && mo <= lm)) {
    const k = `${y}-${String(mo).padStart(2, "0")}`;
    out.push({ label: `${MONTHS[mo - 1]} ${y}`, value: counts.get(k) ?? 0 });
    if (++mo > 12) [y, mo] = [y + 1, 1];
  }
  return out.slice(-12);
}

export interface Metrics {
  total: number;
  awaiting: number;
  rejected: number;
  offers: number;
  interviews: number;
  assessments: number;
  rejectionRate: number;
  interviewRate: number;
  assessmentRate: number;
  progressRate: number;
  monthly: Count[];
  byLocation: Count[];
  bySource: Count[];
  byRole: Count[];
  byStage: Count[];
}

export function computeMetrics(jobs: JobInput[]): Metrics {
  const total = jobs.length;
  const count = (fn: (j: JobInput) => boolean) => jobs.filter(fn).length;
  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);
  const interviews = count((j) => j.stage === "Interview");
  const assessments = count((j) => j.stage === "Assessment");
  const rejected = count((j) => j.response === "Rejected");
  return {
    total,
    awaiting: count((j) => j.response === "No response"),
    rejected,
    offers: count((j) => j.response === "Offer"),
    interviews,
    assessments,
    rejectionRate: pct(rejected),
    interviewRate: pct(interviews),
    assessmentRate: pct(assessments),
    progressRate: pct(interviews + assessments),
    monthly: monthly(jobs),
    byLocation: countBy(jobs, (j) => j.location),
    bySource: countBy(jobs, (j) => canonicalSource(j.source)),
    byRole: countBy(jobs, (j) => roleCategory(j.job_title), 7),
    byStage: countBy(jobs, (j) => j.stage, 4),
  };
}

// ─── One company's history ──────────────────────────────────────────────────

/** "Bahrain Fintech Bay W.L.L." and "bahrain fintech bay" are the same company. */
export function companyKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9؀-ۿ]+/g, " ")
    .replace(/\b(inc|llc|ltd|limited|co|corp|corporation|company|plc|gmbh|wll|w l l|bsc|b s c|spc|group|holding|holdings)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export interface ContactBit {
  text: string;
  kind: "email" | "phone" | "link" | "text";
}

/** Split a free-text contact field into emails, phones, links and names. */
export function contactBits(text: string): ContactBit[] {
  const out: ContactBit[] = [];
  for (const raw of text.split(/[\n,;]+|\s\|\s|\s\/\s/)) {
    const t = raw.trim();
    if (!t) continue;
    const email = t.match(/[\w.+-]+@[\w-]+\.[\w.-]+/);
    if (email) {
      const rest = t.replace(email[0], "").replace(/[<>()]/g, "").trim();
      if (rest) out.push({ text: rest, kind: "text" });
      out.push({ text: email[0], kind: "email" });
    } else if (/^(https?:\/\/|www\.|linkedin\.com)/i.test(t)) out.push({ text: t, kind: "link" });
    else if (/^\+?[\d\s()-]{7,}$/.test(t)) out.push({ text: t, kind: "phone" });
    else out.push({ text: t, kind: "text" });
  }
  return out;
}

export interface CompanySummary {
  name: string;
  jobs: Job[];
  applied: number;
  interviews: number;
  offers: number;
  rejected: number;
  waiting: number;
  first: string | null;
  last: string | null;
  contacts: ContactBit[];
  locations: string[];
  sources: string[];
}

/** Everything tracked for one company, newest first. */
export function companySummary(all: Job[], company: string): CompanySummary {
  const key = companyKey(company);
  const jobs = all
    .filter((j) => (key ? companyKey(j.company) === key : !j.company.trim()))
    .sort((a, b) => (b.date_applied ?? b.created_at).localeCompare(a.date_applied ?? a.created_at));
  const applied = jobs.filter((j) => j.status === "Applied");
  const dates = applied.map((j) => j.date_applied).filter((d): d is string => Boolean(d)).sort();
  const seen = new Set<string>();
  const contacts = jobs
    .flatMap((j) => contactBits(j.contact))
    .filter((c) => {
      const k = c.text.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  const list = (vals: string[]) => Array.from(new Set(vals.map((v) => v.trim()).filter(Boolean)));
  return {
    name: jobs[0]?.company.trim() || company.trim(),
    jobs,
    applied: applied.length,
    interviews: jobs.filter((j) => j.response === "Called for interview" || j.stage === "Interview").length,
    offers: jobs.filter((j) => j.response === "Offer").length,
    rejected: jobs.filter((j) => j.response === "Rejected").length,
    waiting: applied.filter((j) => j.response === "No response").length,
    first: dates[0] ?? null,
    last: dates[dates.length - 1] ?? null,
    contacts,
    locations: list(jobs.map((j) => j.location)),
    sources: list(jobs.map((j) => canonicalSource(j.source))),
  };
}
