// ─── Profile ────────────────────────────────────────────────────────────────
// The candidate's structured profile: contact, summary, roles, projects,
// skills, education. Uploading a resume fills it in; the user checks it.
// The resume text every job check reads is made from it (profileToResume).

import { defaultPrefs, normalizePrefs, type AiPrefs } from "./writing";

export const SKILL_CATEGORIES = ["Languages", "Frameworks", "Tools", "Domain knowledge", "Soft skills", "Other"] as const;
export type SkillCategory = (typeof SKILL_CATEGORIES)[number];
export const SKILL_LEVELS = ["", "Beginner", "Intermediate", "Advanced", "Expert"] as const;

export const ENTRY_KINDS = ["Work", "Freelance", "Project", "Academic", "Extracurricular", "Volunteer", "Other"] as const;
export const CRED_KINDS = ["Degree", "School", "Bootcamp", "Course", "Certification", "Award", "Other"] as const;

export interface BankSkill {
  name: string;
  category: SkillCategory;
  level?: string;
  years?: number | null;
  /** Your own category name when category is "Other". */
  other?: string;
}
export interface BankSummary {
  label: string;
  text: string;
}
export interface BankEntry {
  id: string;
  kind: (typeof ENTRY_KINDS)[number];
  title: string;
  org: string;
  location: string;
  start: string;
  end: string;
  bullets: string;
  tags: string[];
  /** Your own section name when kind is "Other", e.g. "Publications". */
  other?: string;
}
export interface BankCredential {
  id: string;
  kind: (typeof CRED_KINDS)[number];
  name: string;
  issuer: string;
  date: string;
  details: string;
  /** Your own type name when kind is "Other", e.g. "Diploma". */
  other?: string;
}
export interface MasterProfile {
  identity: { headline: string; nationality: string; email: string; phone: string; location: string; linkedin: string; github: string; portfolio: string };
  summaries: BankSummary[];
  skills: BankSkill[];
  entries: BankEntry[];
  credentials: BankCredential[];
  extras: { languages: string; interests: string; volunteer: string };
  /** How the AI should write for this person. */
  ai: AiPrefs;
}

/** What a tailored resume took from the bank (shown as badges). */
export interface BankUsed {
  skills: string[];
  items: string[];
}

export const emptyBank = (): MasterProfile => ({
  identity: { headline: "", nationality: "", email: "", phone: "", location: "", linkedin: "", github: "", portfolio: "" },
  summaries: [],
  skills: [],
  entries: [],
  credentials: [],
  extras: { languages: "", interests: "", volunteer: "" },
  ai: defaultPrefs(),
});

export const newId = () => Math.random().toString(36).slice(2, 10);

const s = (v: unknown, max = 2000) => (typeof v === "string" ? v.slice(0, max) : "");
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const oneOf = <T extends readonly string[]>(list: T, v: unknown, fallback: T[number]): T[number] =>
  (list as readonly string[]).includes(v as string) ? (v as T[number]) : fallback;

/** Clean any stored value into a full MasterProfile (never throws). */
export function normalizeBank(raw: unknown): MasterProfile {
  const r = obj(raw);
  const id = obj(r.identity);
  const ex = obj(r.extras);
  const seen = new Set<string>();
  return {
    identity: {
      headline: s(id.headline, 200),
      nationality: s(id.nationality, 60),
      email: s(id.email, 160),
      phone: s(id.phone, 60),
      location: s(id.location, 120),
      linkedin: s(id.linkedin, 300),
      github: s(id.github, 300),
      portfolio: s(id.portfolio, 300),
    },
    summaries: arr(r.summaries)
      .map((x) => ({ label: s(obj(x).label, 60), text: s(obj(x).text, 1500) }))
      .slice(0, 12),
    skills: arr(r.skills)
      .map((x) => {
        const o = obj(x);
        const years = typeof o.years === "number" && o.years >= 0 && o.years < 60 ? Math.round(o.years * 10) / 10 : null;
        return {
          name: s(o.name, 80).trim(),
          category: oneOf(SKILL_CATEGORIES, o.category, "Other"),
          level: oneOf(SKILL_LEVELS, o.level, ""),
          years,
          other: s(o.other, 60).trim(),
        };
      })
      .filter((k) => {
        const key = k.name.toLowerCase();
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 400),
    entries: arr(r.entries)
      .map((x) => {
        const o = obj(x);
        return {
          id: s(o.id, 20) || newId(),
          kind: oneOf(ENTRY_KINDS, o.kind, "Project"),
          title: s(o.title, 120),
          org: s(o.org, 120),
          location: s(o.location, 120),
          start: s(o.start, 40),
          end: s(o.end, 40),
          bullets: s(o.bullets, 4000),
          tags: arr(o.tags).map((t) => s(t, 40).trim()).filter(Boolean).slice(0, 20),
          other: s(o.other, 60).trim(),
        };
      })
      .slice(0, 60),
    credentials: arr(r.credentials)
      .map((x) => {
        const o = obj(x);
        return {
          id: s(o.id, 20) || newId(),
          kind: oneOf(CRED_KINDS, o.kind, "Course"),
          name: s(o.name, 160),
          issuer: s(o.issuer, 120),
          date: s(o.date, 40),
          details: s(o.details, 600),
          other: s(o.other, 60).trim(),
        };
      })
      .slice(0, 60),
    extras: { languages: s(ex.languages, 500), interests: s(ex.interests, 800), volunteer: s(ex.volunteer, 1500) },
    ai: normalizePrefs(r.ai),
  };
}

/** True when the bank has nothing the AI could use. */
export function isBankEmpty(b: MasterProfile): boolean {
  return (
    b.summaries.every((x) => !x.text.trim()) &&
    b.skills.length === 0 &&
    b.entries.every((e) => !e.title.trim() && !e.bullets.trim()) &&
    b.credentials.every((c) => !c.name.trim()) &&
    !b.extras.languages.trim() &&
    !b.extras.interests.trim() &&
    !b.extras.volunteer.trim() &&
    !b.identity.headline.trim()
  );
}

/** "Python, SQL; Excel\nTableau" → ["Python", "SQL", "Excel", "Tableau"] */
export function splitSkills(text: string): string[] {
  return text
    .split(/[,;\n\t•]+/)
    .map((t) => t.replace(/^[-*\s]+/, "").trim())
    .filter((t) => t.length > 0 && t.length <= 80);
}

export const entryLabel = (e: { title: string; org: string }) => [e.title.trim(), e.org.trim()].filter(Boolean).join(" at ");

/** The bank as plain text for the AI, capped so prompts stay small. */
export function bankToPrompt(b: MasterProfile, maxChars = 14_000): string {
  const parts: string[] = [];
  const id = b.identity;
  if (id.headline) parts.push(`Headline: ${id.headline}`);
  const summaries = b.summaries.filter((x) => x.text.trim());
  if (summaries.length) parts.push(`SUMMARY VERSIONS\n${summaries.map((x) => `- [${x.label || "General"}] ${x.text.trim()}`).join("\n")}`);
  if (b.skills.length) {
    const byCat = SKILL_CATEGORIES.map((c) => {
      const list = b.skills.filter((k) => k.category === c);
      if (!list.length) return "";
      return `${c === "Other" ? "Other" : c}: ${list.map((k) => [k.name, k.level, k.years ? `${k.years} yrs` : ""].filter(Boolean).join(" ")).join(", ")}`;
    }).filter(Boolean);
    parts.push(`SKILLS\n${byCat.join("\n")}`);
  }
  const entries = b.entries.filter((e) => e.title.trim() || e.bullets.trim());
  if (entries.length) {
    parts.push(
      `EXPERIENCE AND PROJECTS\n${entries
        .map((e) => {
          const head = [`[${e.kind === "Other" && e.other ? e.other : e.kind}] ${e.title}`, e.org, e.location, [e.start, e.end].filter(Boolean).join(" - ")].filter(Boolean).join(" | ");
          const bullets = e.bullets
            .split("\n")
            .map((l) => l.trim().replace(/^[-*•]\s*/, ""))
            .filter(Boolean)
            .map((l) => `  - ${l}`)
            .join("\n");
          return `${head}${e.tags.length ? ` (tags: ${e.tags.join(", ")})` : ""}\n${bullets}`;
        })
        .join("\n")}`,
    );
  }
  const creds = b.credentials.filter((c) => c.name.trim());
  if (creds.length) {
    parts.push(`EDUCATION, CERTIFICATIONS AND AWARDS\n${creds.map((c) => `- [${c.kind === "Other" && c.other ? c.other : c.kind}] ${[c.name, c.issuer, c.date].filter(Boolean).join(" | ")}${c.details ? `: ${c.details}` : ""}`).join("\n")}`);
  }
  const ex = b.extras;
  if (ex.languages.trim()) parts.push(`Languages spoken: ${ex.languages.trim()}`);
  if (ex.volunteer.trim()) parts.push(`Volunteering: ${ex.volunteer.trim()}`);
  if (ex.interests.trim()) parts.push(`Interests: ${ex.interests.trim()}`);
  const text = parts.join("\n\n");
  return text.length > maxChars ? `${text.slice(0, maxChars)}\n(…more in the bank, cut for length)` : text;
}

const norm = (t: string) => ` ${t.toLowerCase().replace(/[^a-z0-9+#.]+/g, " ").replace(/\s+/g, " ").trim()} `;
const has = (hay: string, needle: string) => {
  const n = norm(needle);
  return n.trim().length > 0 && hay.includes(n);
};

/**
 * What the tailored resume took from the bank: bank skills that appear in the
 * result but not in the original resume, and bank roles/projects/credentials
 * whose names appear in the result but not in the resume. Worked out in code,
 * not taken from the AI's word.
 */
export function detectBankUsed(original: string, bank: MasterProfile, tailored: string): BankUsed {
  const before = norm(original);
  const after = norm(tailored);
  const skills = bank.skills.map((k) => k.name).filter((n) => has(after, n) && !has(before, n));
  const items: string[] = [];
  for (const e of bank.entries) {
    const key = e.title.trim().length >= 4 ? e.title : "";
    if (key && has(after, key) && !has(before, key)) items.push(entryLabel(e));
  }
  for (const c of bank.credentials) {
    if (c.name.trim().length >= 4 && has(after, c.name) && !has(before, c.name)) items.push(c.name.trim());
  }
  return { skills: Array.from(new Set(skills)), items: Array.from(new Set(items)) };
}

// ─── Profile → resume text ──────────────────────────────────────────────────

/** Which resume section an entry type belongs to. */
export const ENTRY_SECTION: Record<BankEntry["kind"], "EXPERIENCE" | "PROJECTS" | "LEADERSHIP AND ACTIVITIES" | "OTHER"> = {
  Work: "EXPERIENCE",
  Freelance: "EXPERIENCE",
  Project: "PROJECTS",
  Academic: "PROJECTS",
  Extracurricular: "LEADERSHIP AND ACTIVITIES",
  Volunteer: "LEADERSHIP AND ACTIVITIES",
  Other: "OTHER",
};

/** Heading for an "Other" item: the user's own name for it, in capitals. */
const otherHeading = (name: string | undefined, fallback: string) => (name?.trim() ? name.trim().toUpperCase() : fallback);

const bulletLines = (t: string) =>
  t
    .split("\n")
    .map((l) => l.trim().replace(/^[-*•◦]\s*/, ""))
    .filter(Boolean)
    .map((l) => `- ${l}`);

/**
 * The profile as a plain resume with standard headings, so every role sits
 * under EXPERIENCE and every project under PROJECTS. This is the text the job
 * checks and tailoring read.
 */
export function profileToResume(b: MasterProfile, name: string): string {
  const out: string[] = [];
  const id = b.identity;
  // "ali_nadeer" → "Ali Nadeer" so every resume and the AI start from a clean name.
  const clean = name.replace(/_+/g, " ").replace(/\s+/g, " ").trim();
  const proper = clean === clean.toLowerCase() ? clean.replace(/(^|[\s'-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()) : clean;
  if (proper) out.push(proper);
  if (id.headline.trim()) out.push(id.headline.trim());
  const contact = [id.nationality, id.location, id.phone, id.email, id.linkedin, id.github, id.portfolio].map((x) => x.trim()).filter(Boolean);
  if (contact.length) out.push(contact.join(" | "));

  const section = (title: string, lines: string[]) => {
    if (lines.length) out.push("", title, ...lines);
  };
  const entryLines = (list: BankEntry[]) => {
    const lines: string[] = [];
    for (const e of newestFirst(list)) {
      if (lines.length) lines.push("");
      const dates = [e.start.trim(), e.end.trim()].filter(Boolean).join(" - ");
      lines.push([e.title.trim(), e.org.trim(), e.location.trim(), dates].filter(Boolean).join(" | "));
      lines.push(...bulletLines(e.bullets));
    }
    return lines;
  };
  const ex = b.extras;

  // Order from the coaching guide: contact, brand statement, highlighted skills, experience, projects, education.
  const summary = b.summaries.find((x) => x.text.trim());
  section("SUMMARY", summary ? [summary.text.trim()] : []);

  const skillLines = SKILL_CATEGORIES.filter((c) => c !== "Other").map((c) => {
    const list = b.skills.filter((k) => k.category === c).map((k) => k.name);
    return list.length ? `${c === "Languages" ? "Programming Languages" : c.replace(/\b[a-z]/g, (m) => m.toUpperCase())}: ${list.join(" | ")}` : "";
  }).filter(Boolean);
  const otherSkills = b.skills.filter((k) => k.category === "Other");
  for (const group of Array.from(new Set(otherSkills.map((k) => k.other?.trim() || "Other")))) {
    skillLines.push(`${group}: ${otherSkills.filter((k) => (k.other?.trim() || "Other") === group).map((k) => k.name).join(" | ")}`);
  }
  if (ex.languages.trim()) skillLines.push(`Languages: ${ex.languages.trim()}`);
  section("HIGHLIGHTED SKILLS", skillLines);

  const entries = b.entries.filter((e) => e.title.trim() || e.bullets.trim());
  section("EXPERIENCE", entryLines(entries.filter((e) => ENTRY_SECTION[e.kind] === "EXPERIENCE")));
  section("PROJECTS", entryLines(entries.filter((e) => ENTRY_SECTION[e.kind] === "PROJECTS")));

  const creds = b.credentials.filter((c) => c.name.trim());
  const credLines = (list: BankCredential[]) =>
    list.map((c) => [c.name.trim(), c.issuer.trim(), c.date.trim()].filter(Boolean).join(" | ") + (c.details.trim() ? ` (${c.details.trim()})` : ""));
  section("EDUCATION", credLines(creds.filter((c) => ["Degree", "Bootcamp", "School"].includes(c.kind))));
  section("CERTIFICATIONS", credLines(creds.filter((c) => c.kind === "Certification" || c.kind === "Course")));

  section("LEADERSHIP AND ACTIVITIES", entryLines(entries.filter((e) => ENTRY_SECTION[e.kind] === "LEADERSHIP AND ACTIVITIES")));
  section("VOLUNTEERING", ex.volunteer.trim() ? bulletLines(ex.volunteer) : []);
  section("AWARDS", credLines(creds.filter((c) => c.kind === "Award")));

  // "Other" items, under the section names the user gave them.
  const otherEntries = entries.filter((e) => e.kind === "Other");
  for (const heading of Array.from(new Set(otherEntries.map((e) => otherHeading(e.other, "ADDITIONAL EXPERIENCE"))))) {
    section(heading, entryLines(otherEntries.filter((x) => otherHeading(x.other, "ADDITIONAL EXPERIENCE") === heading)));
  }
  const otherCreds = creds.filter((c) => c.kind === "Other");
  for (const heading of Array.from(new Set(otherCreds.map((c) => otherHeading(c.other, "ADDITIONAL"))))) {
    section(heading, credLines(otherCreds.filter((c) => otherHeading(c.other, "ADDITIONAL") === heading)));
  }
  section("INTERESTS", ex.interests.trim() ? [ex.interests.trim()] : []);
  return out.join("\n").trim();
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** A sortable number for a free-text date ("Present" is newest). -1 when unknown. */
export function dateRank(t: string): number {
  const s = t.toLowerCase();
  if (/present|current|now|ongoing/.test(s)) return 999_999;
  const y = s.match(/\b(19|20)\d{2}\b/);
  if (!y) return -1;
  const m = MONTHS.findIndex((x) => s.includes(x));
  const num = s.match(/\b(\d{1,2})[/.-](19|20)\d{2}\b/);
  return Number(y[0]) * 100 + (m >= 0 ? m + 1 : num ? Number(num[1]) : 0);
}

/** Reverse chronological, by end date then start date. Undated items keep their place at the end. */
function newestFirst<T extends { start: string; end: string }>(list: T[]): T[] {
  const key = (e: T) => Math.max(dateRank(e.end), e.end.trim() ? -1 : dateRank(e.start));
  return list
    .map((e, i) => ({ e, i, k: key(e), s: dateRank(e.start) }))
    .sort((a, b) => (a.k === -1 && b.k === -1 ? a.i - b.i : a.k === -1 ? 1 : b.k === -1 ? -1 : b.k - a.k || b.s - a.s || a.i - b.i))
    .map((x) => x.e);
}
