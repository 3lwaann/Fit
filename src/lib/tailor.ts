// Tailors the whole CV to a job in code, with the built-in library and no AI, so it is ready at once.
//   1. parseCv   reads the CV into sections, roles and bullets.
//   2. readJob   finds what the job asks for and which family of work it belongs to.
//      Our own small language model (library/meaning.ts) then matches each request to lines of the CV
//      by meaning, so the best proof is found even when no word is the same.
//   3. buildPlan picks, orders and tidies every part: titles, summary, skills, roles, projects.
//   4. planText  writes it out as the plain text the PDF is made from.
// The AI only improves wording afterwards (see polish.ts), one checked line at a time.
// Nothing here can add a fact: every line comes from the CV, or from something the person confirmed.

import type { AnalysisReport } from "./types";
import { isSectionHeader } from "./rewriteGuard";
import { extractKeywords } from "./ats";
import { postLines, type PostPart as Part } from "./jobPost";
import type { Meaning } from "./library/meaning";
import { FAMILIES, familyById, familyByTitle, type Family } from "./library/roles";
import { findSkills, matchSkill, provenBy, sameName, skillByName, wordsOf, type Skill } from "./library/skills";
import { anyVerb, NUMBER_QUESTIONS, verbFromBase, verbFromPast, workKind } from "./library/verbs";
import { cleanBullet, isWeakOpening, plainWords } from "./library/wording";

// ─── 1. The CV ──────────────────────────────────────────────────────────────

export type SectionKind = "summary" | "skills" | "experience" | "projects" | "education" | "certs" | "activities" | "awards" | "languages" | "interests" | "other";

export interface CvLine {
  id: string;
  text: string;
}
export interface CvEntry {
  id: string;
  header: string;
  bullets: CvLine[];
  /** True while the role is still going, null when the CV gives no dates. */
  current: boolean | null;
}
export interface CvSection {
  id: string;
  heading: string;
  kind: SectionKind;
  entries: CvEntry[];
  lines: CvLine[];
}
export interface Cv {
  name: string;
  titles: string[];
  contact: string[];
  sections: CvSection[];
}

const BULLET = /^\s*(?:[-*•◦▪‣○·➢►]\s*|[–—]\s+)/;
const ROLE = /\b(manager|coordinator|intern|trainee|analyst|assistant|officer|lead|engineer|designer|developer|specialist|associate|consultant|director|executive|head|representative|administrator|scientist|researcher|accountant|advis[eo]r|nurse|teacher|tutor|technician|supervisor|auditor|architect|editor|writer|graduate|student|banker|lawyer|pharmacist|clerk|receptionist|cashier|driver|chef)\b/i;
/** "Manama, Bahrain" */
const PLACE = /^[\p{Lu}][\p{L} .'’-]{1,30},\s*[\p{Lu}][\p{L} .'’-]{1,30}$/u;
const WHEN = String.raw`(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s+|\d{1,2}[/.])?(?:19|20)\d{2}`;
const RANGE = `${WHEN}(?:\\s*(?:-|–|—|to|until)\\s*(?:${WHEN}|present|current|now|ongoing|to date))?`;
const DATE_FIRST = new RegExp(`^\\(?(${RANGE})\\)?\\s*[|:,–—-]*\\s*(?=\\S)`, "i");
const DATE_LAST = new RegExp(`\\s*[|,–—(-]*\\s*(${RANGE})\\)?$`, "i");
const DATE = /\b(19|20)\d{2}\b|\b(present|current|ongoing)\b/i;
const CONTACT = /@|\d{3}|https?:|www\.|linkedin|github|\.com\b/i;
const STILL = /\b(present|current|now|ongoing|to date)\b/i;

function kindOf(heading: string, bucket: string): SectionKind {
  const h = heading.toLowerCase();
  if (bucket === "summary" || bucket === "skills" || bucket === "education") return bucket;
  if (/volunteer|activit|leadership|extracurricular/.test(h)) return "activities";
  if (bucket === "experience" || bucket === "projects") return bucket;
  if (/certif|licen[cs]e|course|training/.test(h)) return "certs";
  if (/award|hono|achievement/.test(h)) return "awards";
  if (/language/.test(h)) return "languages";
  if (/interest|hobb/.test(h)) return "interests";
  return "other";
}

/** Every role line in one form: "Role | Company | dates", however the CV writes it. */
function tidyHeader(header: string): string {
  let h = header.trim();
  const first = h.match(DATE_FIRST);
  if (first && h.length > first[0].length + 3) h = `${h.slice(first[0].length)} | ${first[1]}`;
  const last = h.match(DATE_LAST);
  if (!last || last.index === undefined || last.index < 3) return h;
  let who = h.slice(0, last.index).trim();
  // "HR Officer – Al Noor Group": a dash with spaces around it stands between the role and the company.
  if (!who.includes("|")) who = who.replace(/\s+[–—-]\s+/g, " | ");
  return `${who} | ${last[1]}`;
}

/** Reads a plain-text CV. Works on the profile's own format and on most pasted ones. */
export function parseCv(text: string): Cv {
  const cv: Cv = { name: "", titles: [], contact: [], sections: [] };
  let sec: CvSection | null = null;
  let entry: CvEntry | null = null;
  let gap = true; // a blank line, or the start of a section, came just before
  const raw = text.split(/\r?\n/);
  for (let i = 0; i < raw.length; i++) {
    const line = raw[i].replace(/\t+|\s{3,}/g, " | ").trim();
    if (!line) {
      gap = true;
      continue;
    }
    const bucket: string | null = isSectionHeader(line) ?? (sec && /^[A-Z][A-Z &/]{3,40}$/.test(line) ? "other" : null);
    if (bucket && cv.name) {
      const heading = line.replace(/:$/, "").toUpperCase();
      sec = { id: `s${cv.sections.length}`, heading, kind: kindOf(heading, bucket), entries: [], lines: [] };
      cv.sections.push(sec);
      entry = null;
      gap = true;
      continue;
    }
    if (!sec) {
      if (!cv.name) cv.name = line;
      else {
        const parts = line.split(/\s*[|•]\s*/).filter(Boolean);
        const free = !cv.titles.length && !cv.contact.length;
        if (free && !CONTACT.test(line) && line.length < 140 && !(PLACE.test(line) && !ROLE.test(line))) cv.titles = parts;
        else if (free && ROLE.test(parts[0]) && !CONTACT.test(parts[0]) && parts.length > 1) {
          // "Project Engineer | john@example.com": the title and the contact share a line.
          const at = parts.findIndex((x) => CONTACT.test(x) || !ROLE.test(x));
          cv.titles = parts.slice(0, at);
          cv.contact.push(parts.slice(at).join(" | "));
        } else cv.contact.push(line);
      }
      continue;
    }
    const inEntries: boolean = ["experience", "projects", "activities", "other"].includes(sec.kind);
    if (!inEntries) {
      sec.lines.push({ id: `${sec.id}l${sec.lines.length}`, text: line });
      gap = false;
      continue;
    }
    const add: (t: string) => void = (t) => {
      if (!entry) {
        entry = { id: `${sec!.id}e${sec!.entries.length}`, header: "", bullets: [], current: null };
        sec!.entries.push(entry);
      }
      entry.bullets.push({ id: `${entry.id}b${entry.bullets.length}`, text: t });
    };
    if (BULLET.test(line)) {
      add(line.replace(BULLET, ""));
      gap = false;
      continue;
    }
    const last: CvLine | undefined = entry ? (entry as CvEntry).bullets.at(-1) : undefined;
    // A wrapped bullet carries on in lower case.
    if (last && !gap && /^[a-z(]/.test(line) && !DATE.test(line)) {
      last.text += ` ${line}`;
      continue;
    }
    // A full sentence under a role is a bullet without its dot.
    if (entry && !line.includes("|") && !DATE.test(line.slice(-30)) && (line.length > 90 || isSentence(line, entry))) {
      add(line);
      gap = false;
      continue;
    }
    const open: CvEntry | null = entry;
    if (open && !open.bullets.length && !gap) open.header += ` | ${line}`;
    else {
      entry = { id: `${sec.id}e${sec.entries.length}`, header: line, bullets: [], current: null };
      sec.entries.push(entry);
    }
    gap = false;
  }
  for (const s of cv.sections)
    for (const e of s.entries) {
      e.header = tidyHeader(e.header);
      e.current = STILL.test(e.header) ? true : DATE.test(e.header) ? false : null;
    }
  return cv;
}

/** Work written without a bullet: "Cared for up to 8 patients per shift." under a role with dates. */
function isSentence(line: string, entry: CvEntry): boolean {
  const words = line.split(/\s+/);
  if (words.length < 4 || !DATE.test(entry.header)) return false;
  return /[a-z)%\d]\.$/.test(line) || Boolean(anyVerb(words[0]));
}

/** The CV in the profile's own format, for the AI and the checks that expect it. */
export function cvAsText(cv: Cv): string {
  const out = [cv.name, cv.titles.join(" | "), ...cv.contact].filter(Boolean);
  for (const s of cv.sections) {
    out.push("", s.heading, ...s.lines.map((l) => l.text));
    for (const e of s.entries) out.push(...(e.header ? [e.header] : []), ...e.bullets.map((b) => `- ${b.text}`));
  }
  return out.join("\n");
}

/** True when the CV was read well enough to tailor in code. */
export const canTailor = (cv: Cv) => Boolean(cv.name) && cv.sections.some((s) => (s.kind === "experience" || s.kind === "projects") && s.entries.some((e) => e.bullets.length > 0));

// ─── 2. The job ─────────────────────────────────────────────────────────────

export interface JobSkill {
  skill: Skill;
  /** As the job post writes it. */
  text: string;
  weight: number;
  must: boolean;
  /** Only seen as part of a job title ("business analyst"), so it isn't a skill to list. */
  role: boolean;
}
export interface Job {
  title: string;
  company: string;
  family: Family;
  skills: JobSkill[];
  asks: Ask[];
  stems: Set<string>;
  evidence: { words: Set<string>; weight: number }[];
}
/** One thing the job asks for, in its own words. */
export interface Ask {
  text: string;
  must: boolean;
  weight: number;
}

const STOP = new Set(
  "about across after also and are been being both but can candidate company could does each etc for from have having into its job join more most must new not our out over per role should some such team than that the their them then there these they this those through under using very was way well were what when where which while who will with within work working would year years you your ability able strong good excellent experience experienced knowledge skills skill required preferred responsibilities requirements including plus ensure provide support related relevant other all any one two day".split(" "),
);
const stem = (w: string) =>
  w
    .replace(/(ations?|ments?|ings?|ers?|ed|es|s|e|ly|y|ies|ied)$/i, "")
    .slice(0, 7)
    .toLowerCase();
const contentStems = (t: string) => new Set(wordsOf(t).map((w) => w.low).filter((w) => w.length > 3 && !STOP.has(w) && !/^\d/.test(w)).map(stem));

const ROLE_NOUN = /\b(analyst|manager|owner|officer|engineer|accountant|teller|tutor|assistant|specialist|coordinator|nurse|representative|surveyor|surveying|developer|buyer|trader|cashier|receptionist|copywriter|tester|master|agent|barista)$/i;

/** Lines that say nothing a CV line could answer. */
const FILLER = /\b(what you|apply now|equal opportunit|click|send your (cv|resume)|join (us|our)|we are (a|an|the|looking|hiring|seeking)|about us|competitive salary|only shortlisted|visa|insurance|allowance|working hours|full[- ]time|location:)\b/i;
/** Asks about the person, not the work: a degree, years, age. Checked in other ways. */
const PERSONAL = /\b(bachelor|master'?s?|degree|diploma|graduate|years?( of)? (of )?experience|\d\+? years?|nationality|bahraini|saudi|driving licen[cs]e|fluent|native|willing(ness)? to|able to (travel|work)|(good|strong|excellent) (verbal|written|communication|interpersonal))\b/i;

/** "Answer calls, resolve complaints and keep records" is three requests. "SQL and Excel" is one. */
function clauses(text: string): string[] {
  const parts = text.split(/\s*[,;]\s*(?:and\s+|or\s+)?|\s+and\s+/i).filter(Boolean);
  if (parts.length < 2) return [text];
  const out: string[] = [];
  let rest = text;
  for (const p of parts) {
    const starts = verbFromBase(p.split(/\s+/)[0].toLowerCase()) && wordsOf(p).length > 1;
    if (!out.length || starts) out.push(p);
    else {
      // Keep the words that stood between the two parts.
      const from = rest.indexOf(out[out.length - 1]);
      const to = rest.indexOf(p, from + out[out.length - 1].length);
      out[out.length - 1] = rest.slice(from, to + p.length);
    }
    rest = text.slice(text.lastIndexOf(out[out.length - 1]));
  }
  return out;
}

function readAsks(title: string, lines: { text: string; part: Part }[], report?: AnalysisReport | null): Ask[] {
  const out: Ask[] = [];
  const seen = new Set<string>();
  const name = singular(cleanTitle(title));
  const add = (raw: string, must: boolean, weight: number) => {
    const line = raw.replace(BULLET, "").trim();
    // The post's own title line, "Business Analyst at Acme", asks for nothing.
    if (name && singular(line).startsWith(name) && wordsOf(line).length < 12) return;
    const parts = clauses(line);
    for (const p of parts) addOne(p, must, weight / Math.sqrt(parts.length));
  };
  const addOne = (raw: string, must: boolean, weight: number) => {
    const text = raw.replace(BULLET, "").replace(/^[^:.]{3,30}:\s+/, "").replace(/^(you will|you'll|you must have|must have|ability to|able to|strong|solid|proven|good|excellent)\s+/i, "").replace(/\s+(is|are) (required|preferred|essential|a plus|an advantage|a must)$/i, "").replace(/\s+(preferred|required)$/i, "").replace(/[.;,\s]+$/, "").trim();
    const words = wordsOf(text).length;
    const key = singular(text);
    if (words < 1 || words > 45 || key === singular(title) || seen.has(key) || FILLER.test(raw) || PERSONAL.test(raw)) return;
    seen.add(key);
    out.push({ text, must, weight });
  };
  for (const m of report?.matches ?? []) add(m.requirement, m.type === "must_have", m.type === "must_have" ? 3 : 1.5);
  const known = out.length;
  const rank: Record<Part, number> = { must: 2, duty: 1.6, nice: 0.8, skip: 0 };
  for (const l of lines) if (l.part !== "skip" && wordsOf(l.text).length > 1) add(l.text, l.part === "must", rank[l.part] * (known ? 0.5 : 1));
  return out.slice(0, 26);
}

const WEIGHT: Record<Part, number> = { must: 3, duty: 2, nice: 1, skip: 0.4 };

export function readJob(title: string, company: string, jd: string, report?: AnalysisReport | null, familyId?: string | null): Job {
  const found = new Map<string, JobSkill>();
  const add = (text: string, weight: number, must: boolean) => {
    for (const f of findSkills(text)) {
      const soft = f.skill.kind === "soft";
      const w = soft ? weight * 0.25 : weight;
      const cur = found.get(f.skill.name);
      const role = ROLE_NOUN.test(f.text);
      if (!cur) found.set(f.skill.name, { skill: f.skill, text: f.text, weight: w, must: must && !soft && !role, role });
      else {
        if (cur.role && !role) [cur.role, cur.text] = [false, f.text];
        cur.weight = Math.min(8, Math.max(cur.weight, w) + 0.5);
        cur.must ||= must && !soft && !role;
      }
    }
  };
  add(title, 4, false);
  const lines: { text: string; part: Part }[] = [];
  for (const l of postLines(jd)) {
    add(l.text, WEIGHT[l.part], l.part === "must");
    lines.push(l);
  }
  // The full check has already found the real requirements: they count most.
  for (const m of report?.matches ?? []) add(m.requirement, m.type === "must_have" ? 4 : 2, m.type === "must_have");

  const skills = Array.from(found.values()).sort((a, b) => b.weight - a.weight);
  const evidence = (report?.matches ?? [])
    .filter((m) => m.verdict !== "none")
    .flatMap((m) => m.evidence.map((e) => ({ words: contentStems(e), weight: m.type === "must_have" ? 3 : 1.5 })))
    .filter((e) => e.words.size > 1);
  const family = familyId ? familyById(familyId) : findFamily(title, skills);
  const stems = contentStems(`${title} ${jd}`);
  for (const k of extractKeywords(jd, 30)) for (const w of k.split(" ")) stems.add(stem(w));
  return { title: cleanTitle(title), company: company.trim(), family, skills, asks: readAsks(title, lines, report), stems, evidence };
}

function findFamily(title: string, skills: JobSkill[]): Family {
  const byTitle = familyByTitle(title);
  if (byTitle) return byTitle;
  let best = familyById("general");
  let top = 4; // a couple of stray words don't make a family
  for (const f of FAMILIES) {
    const score = skills.reduce((n, s) => {
      const i = f.groups.indexOf(s.skill.group);
      return i < 0 ? n : n + s.weight / (1 + i * 0.4);
    }, 0);
    if (score > top) [best, top] = [f, score];
  }
  return best;
}

/** "Data Analyst (Remote) - Manama" → "Data Analyst" */
const cleanTitle = (t: string) =>
  t
    .replace(/\(.*?\)|\[.*?\]/g, " ")
    .split(/\s[-–|@]\s|\s+at\s+/)[0]
    .replace(/\s+/g, " ")
    .trim();

// ─── 3. The plan ────────────────────────────────────────────────────────────

export type Wording = "own" | "lib" | "ai";

/** Every choice the person can make. Saved with the report, so it is there on every device. */
export interface TailorState {
  v: 1;
  /** Marks which CV the choices belong to. */
  base: string;
  family: string | null;
  pages: 1 | 2;
  wording: Wording;
  summary: string | null;
  summaryText?: string;
  /** Things switched on or off by hand: sections, roles, bullets, skills. */
  on: Record<string, boolean>;
  /** Wording picked for one bullet, or typed in by hand. */
  pick: Record<string, Wording | "custom">;
  custom: Record<string, string>;
  /** Skills the person confirmed they have. */
  added: string[];
  order: string[] | null;
  ai: { summaries: string[]; bullets: Record<string, string>; /** Other true versions of a line, to pick from. */ alts?: Record<string, string[]>; /** The style and rules it was written with. */ style?: string; /** Lines already sent, so they aren't offered again. */ tried: string[] } | null;
  /** True after the text was edited by hand, so a rebuild doesn't wipe it without asking. */
  edited?: boolean;
}

/** A short fingerprint of the CV text. */
export function fingerprint(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

export const newState = (cvText: string): TailorState => ({
  v: 1,
  base: fingerprint(cvText),
  family: null,
  pages: 1,
  wording: "ai",
  summary: null,
  on: {},
  pick: {},
  custom: {},
  added: [],
  order: null,
  ai: null,
});

export interface PlanBullet {
  id: string;
  own: string;
  lib: string;
  ai?: string;
  text: string;
  pick: Wording | "custom";
  on: boolean;
  score: number;
  /** Job skills this line shows. */
  hits: string[];
  /** A question that would make the line stronger. */
  ask: string | null;
  /** The thing the job asks for that this line answers best. */
  answers: string | null;
  /** How well it answers each ask, in the same order as Plan.asks. */
  fits: number[];
}
export interface PlanEntry {
  id: string;
  header: string;
  on: boolean;
  score: number;
  current: boolean | null;
  bullets: PlanBullet[];
}
export interface PlanSection {
  id: string;
  heading: string;
  kind: SectionKind;
  on: boolean;
  entries: PlanEntry[];
  lines: { id: string; text: string; on: boolean; score: number }[];
}
export interface PlanSkill {
  id: string;
  text: string;
  on: boolean;
  /** The job asks for it. */
  wanted: boolean;
}
export interface SkillRow {
  label: string;
  items: PlanSkill[];
}
export interface MissingSkill {
  name: string;
  must: boolean;
  /** The CV says nearly the same thing in other words. */
  worded?: string;
  /** Something similar the person does have. */
  near?: string;
}
export interface SummaryOption {
  id: string;
  label: string;
  text: string;
}
export interface PlanAsk {
  text: string;
  must: boolean;
  weight: number;
  state: "shown" | "close" | "none";
  /** The line, or the skills, that answer it. */
  by: string | null;
  bullet: string | null;
}
export interface Plan {
  family: Family;
  name: string;
  titles: string[];
  contact: string[];
  summaries: SummaryOption[];
  summary: SummaryOption | null;
  skills: SkillRow[];
  sections: PlanSection[];
  missing: MissingSkill[];
  /** What the job asks for and the line that answers it best. Empty until the language model has loaded. */
  asks: PlanAsk[];
  /** Job skills (not soft skills) the finished CV shows, out of all the job names. */
  shown: number;
  wanted: number;
  pages: number;
  notes: string[];
  text: string;
}

export interface PlanInput {
  cvText: string;
  jobTitle: string;
  company: string;
  jdText: string;
  report?: AnalysisReport | null;
  /** Other summaries saved in the profile. */
  summaries?: { label: string; text: string }[];
  /** Our language model, once it has loaded. Everything works without it, only less well. */
  meaning?: Meaning | null;
  /** Measures how many pages a text fills (resumePages). */
  measure: (text: string) => number;
}

const HEADINGS: Partial<Record<SectionKind, string>> = {
  summary: "SUMMARY",
  skills: "HIGHLIGHTED SKILLS",
  experience: "EXPERIENCE",
  projects: "PROJECTS",
  education: "EDUCATION",
  certs: "CERTIFICATIONS",
  activities: "LEADERSHIP AND ACTIVITIES",
  awards: "AWARDS",
  languages: "LANGUAGES",
  interests: "INTERESTS",
};
const ORDER: SectionKind[] = ["summary", "skills", "experience", "projects", "education", "certs", "activities", "awards", "languages", "other", "interests"];

const list = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const capFirst = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const lowFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const an = (w: string) => (/^([aeiou]|hr\b|mis\b|sap\b|hse\b)/i.test(w) && !/^(uni|use|eur)/i.test(w) ? "an" : "a");
const singular = (s: string) => s.toLowerCase().replace(/[^a-z0-9+#.]+/g, " ").replace(/s\b/g, "").trim();

/** How well a line answers each thing the job asks for, 0 to 1. */
const answersOf = (text: string, job: Job, m?: Meaning | null) => (m ? job.asks.map((a) => m.answers(a.text, text)) : []);

/** How well a line fits the job, and which of its skills it shows. */
function relevance(text: string, job: Job, m?: Meaning | null): { score: number; hits: string[] } {
  const wanted = new Map(job.skills.map((s) => [s.skill.name, s]));
  const hits = new Map<string, number>();
  for (const f of findSkills(text)) for (const s of provenBy(f.skill)) {
    const w = wanted.get(s.name);
    if (w) hits.set(s.name, w.weight);
  }
  let score = Array.from(hits.values()).reduce((a, b) => a + b, 0);
  // Skills typical of this kind of work count a little, even when the post doesn't name them.
  const typical = new Set(findSkills(text).filter((f) => !hits.has(f.skill.name) && (job.family.groups as string[]).slice(0, 5).includes(f.skill.group)).map((f) => f.skill.name));
  score += Math.min(2, typical.size * 0.8);
  const mine = contentStems(text);
  let shared = 0;
  mine.forEach((w) => job.stems.has(w) && shared++);
  score += Math.min(2.5, shared * 0.35);
  let proof = 0;
  for (const e of job.evidence) {
    let n = 0;
    e.words.forEach((w) => mine.has(w) && n++);
    if (n / e.words.size >= 0.75) proof = Math.max(proof, e.weight);
  }
  score += proof;
  // The two requests it answers best, by meaning.
  const best = answersOf(text, job, m).map((a, i) => a * job.asks[i].weight).sort((a, b) => b - a);
  score += ((best[0] ?? 0) + (best[1] ?? 0) * 0.5) * 1.6;
  if (/\d/.test(text)) score += 0.5;
  return { score: Math.round(score * 10) / 10, hits: job.skills.filter((s) => hits.has(s.skill.name) && s.skill.kind !== "soft").map((s) => s.skill.name) };
}

/** A heading must not claim what the CV doesn't: "Machine Learning and Statistics" loses the half nobody proved. */
function honestLabel(label: string, known: Set<string>): string {
  const parts = label.split(" and ").filter((p) => findSkills(p).every((f) => known.has(f.skill.name)));
  return parts.length ? parts.join(" and ") : "Core Skills";
}

/** The job's own name for a skill, when it is only another name for the same thing. */
function jobName(skill: Skill, mine: string, job: Job): string {
  const j = job.skills.find((s) => s.skill.name === skill.name);
  if (!j || singular(j.text) === singular(mine)) return mine;
  const same = (t: string) => skill.names.some((n) => n.toLowerCase() === t.toLowerCase()) || sameName(skill.name, t);
  if (!same(j.text) || !same(mine)) return mine;
  // A post that writes "excel" in small letters still means Excel.
  if (j.text === j.text.toLowerCase()) return skill.name === skill.name.toLowerCase() || singular(skill.name) === singular(j.text) ? skill.name : capFirst(j.text);
  return j.text;
}

/** Uses the job's name for a tool inside a sentence: "MS Excel" → "Microsoft Excel". */
function jobNames(text: string, job: Job): string {
  let out = "";
  let at = 0;
  for (const f of findSkills(text)) {
    const to = jobName(f.skill, f.text, job);
    if (f.skill.kind !== "tool" || to === f.text || !/^[A-Z.]/.test(to) || /systems?$/i.test(to)) continue;
    out += text.slice(at, f.start) + to;
    at = f.end;
  }
  return out + text.slice(at);
}

/** Splits "Excel (Pivot tables, VLOOKUP), SQL | Python" without breaking the brackets. */
function splitItems(body: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const c of body) {
    if (c === "(") depth++;
    if (c === ")") depth = Math.max(0, depth - 1);
    if (!depth && /[,|;•·]/.test(c)) {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out.map((x) => x.trim().replace(/\.$/, "")).filter(Boolean);
}

interface OwnSkill {
  text: string;
  label: string;
  skill: Skill | null;
}
function skillsOf(cv: Cv): OwnSkill[] {
  const out: OwnSkill[] = [];
  const seen = new Set<string>();
  for (const s of cv.sections) {
    if (s.kind !== "skills" && s.kind !== "languages") continue;
    for (const l of s.lines) {
      const line = l.text.replace(BULLET, "");
      const m = line.match(/^([^:|,]{2,40}):\s*(.+)$/);
      const label = m ? m[1].trim() : s.kind === "languages" ? "Languages" : "";
      for (const item of splitItems(m ? m[2] : line)) {
        const k = item.toLowerCase();
        if (seen.has(k)) continue;
        seen.add(k);
        out.push({ text: item, label, skill: matchSkill(item) ?? (item.includes("(") ? matchSkill(item.split("(")[0]) : null) });
      }
    }
  }
  return out;
}

const ACTIVITY = /(ing|tion|ment|ysis|dashboards?|reports|payroll|vat|logistics|etl|seo|kyc|aml|ifrs|surveys|invoices|budgets?|forecasts?)$/i;
/** Does naming this in a bullet show the person did it? Tools and activities yes, industries and loose words no. */
const provesWork = (k: Skill, text: string) => k.kind === "tool" || (k.kind === "method" && (ACTIVITY.test(text) || (text.includes(" ") && !ROLE_NOUN.test(text))));

const isSpoken = (k: OwnSkill) => k.skill?.kind === "language" || /^(spoken )?languages?$/i.test(k.label);
const isSoft = (k: OwnSkill) => k.skill?.kind === "soft" || /soft|interpersonal|personal/i.test(k.label);

export function buildPlan(input: PlanInput, state: TailorState): Plan {
  const cv = parseCv(input.cvText);
  const job = readJob(input.jobTitle, input.company, input.jdText, input.report, state.family);
  const M = input.meaning;
  const notes: string[] = [];
  const isOn = (id: string, auto: boolean) => state.on[id] ?? auto;

  // "Process mapping" in the report and "Map processes" in the post are one request.
  if (M) {
    const kept: Ask[] = [];
    for (const a of job.asks) {
      const twin = kept.find((k) => (M.similar(k.text, a.text) + M.similar(a.text, k.text)) / 2 > 0.62);
      if (twin) twin.must ||= a.must;
      else kept.push({ ...a });
    }
    job.asks = kept;
  }

  // ── Roles, projects and bullets ──
  let moved = 0;
  let tidied = 0;
  const sections: PlanSection[] = cv.sections
    .filter((s) => s.kind !== "summary" && s.kind !== "skills" && s.kind !== "languages")
    .map((s) => ({
      id: s.id,
      heading: s.heading,
      kind: s.kind,
      on: isOn(s.id, true),
      lines: s.lines.map((l) => ({ id: l.id, text: l.text.replace(BULLET, ""), on: isOn(l.id, true), score: relevance(l.text, job, M).score })),
      entries: s.entries.map((e) => {
        const scored = e.bullets.map((b, i): PlanBullet & { i: number } => {
          const r = relevance(b.text, job, M);
          const lib = jobNames(cleanBullet(b.text, e.current === false), job);
          const ai = state.ai?.bullets[b.id];
          const pick = state.pick[b.id] ?? state.wording;
          const text = pick === "custom" ? (state.custom[b.id] ?? b.text) : pick === "own" ? b.text : pick === "ai" ? (ai ?? lib) : lib;
          const kind = workKind(lib);
          const ask = /\d/.test(text) ? null : isWeakOpening(text) ? "What did you do yourself, and what came out of it?" : kind ? NUMBER_QUESTIONS[kind] : null;
          const fits = answersOf(b.text, job, M);
          const top = fits.reduce((k, x, n) => (x * job.asks[n].weight > (fits[k] ?? 0) * (job.asks[k]?.weight ?? 0) ? n : k), 0);
          return { fits, answers: (fits[top] ?? 0) >= 0.6 ? job.asks[top].text : null, id: b.id, own: b.text, lib, ai, text, pick, on: isOn(b.id, true), score: r.score, hits: r.hits, ask, i };
        });
        const bullets = [...scored].sort((a, b) => b.score - a.score || a.i - b.i);
        moved += bullets.filter((b, i) => b.i > i).length;
        tidied += scored.filter((b) => b.lib !== b.own.replace(/[.;,]+$/, "")).length;
        // The best three lines say how well the role fits.
        const top = bullets.slice(0, 3).reduce((n, b) => n + b.score, 0);
        return { id: e.id, header: e.header, current: e.current, on: isOn(e.id, true), score: Math.round((top + relevance(e.header, job, M).score) * 10) / 10, bullets };
      }),
    }));
  const oneOfKind = (k: SectionKind) => sections.filter((s) => s.kind === k).length === 1;
  for (const s of sections) if (HEADINGS[s.kind] && oneOfKind(s.kind) && s.kind !== "activities") s.heading = HEADINGS[s.kind]!;

  // ── Skills ──
  const own = skillsOf(cv);
  const cvSkills = new Map<string, { text: string; listed: boolean }>();
  for (const k of own) if (k.skill) for (const p of provenBy(k.skill)) if (!cvSkills.has(p.name) || p === k.skill) cvSkills.set(p.name, { text: k.text, listed: true });
  // Skills shown in the work itself, even when the skills list forgets them.
  // A company called "Delta Trading" or a "sales dashboard" doesn't prove trading or sales, so employer
  // names never count and a passing mention isn't enough (see provesWork).
  const inWork = new Map<string, string>();
  for (const s of sections) for (const e of s.entries) {
    const tools = s.kind === "projects" ? findSkills(e.header).filter((f) => f.skill.kind === "tool") : [];
    for (const f of [...e.bullets.flatMap((b) => findSkills(b.own)), ...tools]) if (provesWork(f.skill, f.text) && !inWork.has(f.skill.name)) inWork.set(f.skill.name, f.text);
  }
  const eduText = sections.filter((s) => s.kind === "education" || s.kind === "certs").flatMap((s) => s.lines.map((l) => l.text)).join("\n");
  const inStudy = new Map(findSkills(eduText).map((f) => [f.skill.name, f.text]));

  const known = new Set<string>(cvSkills.keys());
  for (const f of [...inWork.keys(), ...inStudy.keys()]) for (const p of provenBy(skillByName(f)!)) known.add(p.name);

  const jobWeight = new Map(job.skills.map((s) => [s.skill.name, s.weight]));
  const rows = new Map<string, (PlanSkill & { w: number })[]>();
  const toolRow = honestLabel(job.family.sheet.find(([, groups]) => groups.includes("office"))?.[0] ?? "Tools", known).replace("Core Skills", "Tools");
  const rowFor = (skill: Skill | null, label: string) => {
    const own = label && label.length <= 30 && !/^(skills?|other|technical skills|key skills|core skills)$/i.test(label) ? label : "";
    const row = skill && job.family.sheet.find(([, groups]) => groups.includes(skill.group))?.[0];
    if (row) return honestLabel(row, known);
    // Outside this family's groups: tools together, the rest under the person's own heading.
    return (skill?.kind === "tool" && !/language|programming/i.test(own) ? toolRow : own || (skill ? "Domain Knowledge" : "Additional Skills"));
  };
  const put = (row: string, text: string, skill: Skill | null, auto = true) => {
    const id = `k:${text.toLowerCase()}`;
    const w = skill ? Math.max(0, ...provenBy(skill).map((p) => jobWeight.get(p.name) ?? 0)) : relevance(text, job, M).score / 4;
    const cur = rows.get(row) ?? [];
    if (cur.some((x) => singular(x.text) === singular(text))) return;
    cur.push({ id, text, on: isOn(id, auto), wanted: w >= 1, w });
    rows.set(row, cur);
  };
  for (const k of own) {
    if (isSpoken(k)) {
      put("Languages", k.text, k.skill);
      continue;
    }
    if (isSoft(k)) {
      put("Soft Skills", capFirst(k.text), k.skill);
      continue;
    }
    let text = k.skill ? jobName(k.skill, k.text, job) : k.text;
    // The job says SQL and the CV lists PostgreSQL: both are true, so show both.
    const parent = k.skill && !jobWeight.has(k.skill.name) ? k.skill.proves.find((p) => (jobWeight.get(p) ?? 0) >= 2 && !own.some((o) => o.skill?.name === p)) : undefined;
    if (parent && ![...rows.values()].flat().some((x) => x.text.startsWith(`${parent} (`))) text = `${parent} (${text})`;
    put(rowFor(k.skill, k.label), capFirst(text), k.skill);
  }
  // Wanted by the job and named in the work, but missing from the skills list.
  let surfaced = 0;
  for (const j of job.skills) {
    const text = inWork.get(j.skill.name);
    if (!text || j.skill.kind === "soft" || j.weight < 2 || cvSkills.has(j.skill.name)) continue;
    const exact = j.skill.names.some((n) => n.toLowerCase() === text.toLowerCase()) || singular(j.text) === singular(text);
    if (!exact) continue;
    const named = j.skill.names.some((n) => n.toLowerCase() === text.toLowerCase());
    put(rowFor(j.skill, ""), capFirst(named ? jobName(j.skill, j.skill.name, job) : text), j.skill);
    cvSkills.set(j.skill.name, { text, listed: true });
    surfaced++;
  }
  for (const a of state.added) {
    const skill = matchSkill(a);
    put(rowFor(skill, ""), capFirst(a), skill);
    if (skill) for (const p of provenBy(skill)) cvSkills.set(p.name, { text: a, listed: true });
  }
  const sheetOrder = job.family.sheet.map(([l]) => honestLabel(l, known));
  const last = ["Additional Skills", "Soft Skills", "Languages"];
  // One lonely skill doesn't need its own heading.
  for (const [label, items] of Array.from(rows)) {
    if (items.length > 1 || last.includes(label) || label === sheetOrder[0] || label === toolRow || rows.size < 5) continue;
    const to = matchSkill(items[0].text)?.kind === "tool" && rows.has(toolRow) ? toolRow : rows.has("Domain Knowledge") ? "Domain Knowledge" : "Additional Skills";
    if (to === label) continue;
    rows.delete(label);
    rows.set(to, [...(rows.get(to) ?? []), ...items]);
  }
  const rank = (label: string, items: { w: number }[]) => {
    if (last.includes(label)) return 1000 + last.indexOf(label);
    const i = sheetOrder.indexOf(label);
    return (i < 0 ? 50 : i) - Math.min(3, items.reduce((n, x) => n + x.w, 0) / 20);
  };
  const perRow = state.pages === 1 ? 9 : 14;
  const skills: SkillRow[] = Array.from(rows)
    .sort((a, b) => rank(a[0], a[1]) - rank(b[0], b[1]))
    .map(([label, items]) => {
      const sorted = items.map((x, i) => ({ x, i })).sort((a, b) => (label === "Languages" ? a.i - b.i : b.x.w - a.x.w || a.i - b.i)).map((o) => o.x);
      const cap = label === "Soft Skills" ? 6 : perRow;
      return { label, items: sorted.map(({ w: _w, ...k }, i) => ({ ...k, on: isOn(k.id, i < cap || k.wanted) })) };
    });
  // Skills from another line of work only take up room, as long as enough others are left.
  let unrelated = 0;
  if (job.family.id !== "general") {
    const far = (k: PlanSkill) => {
      const s = matchSkill(k.text.replace(/\s*\(.*$/, "")) ?? matchSkill(k.text);
      return Boolean(s) && !k.wanted && !["soft", "language"].includes(s!.kind) && !(job.family.groups as string[]).includes(s!.group) && !job.family.sheet.some(([, g]) => g.includes(s!.group));
    };
    const all = skills.filter((r) => !last.includes(r.label) || r.label === "Additional Skills").flatMap((r) => r.items).filter((k) => k.on);
    let left = all.length;
    for (const k of all.filter(far).reverse()) {
      if (left <= 7 || state.on[k.id] !== undefined) continue;
      k.on = false;
      left--;
      unrelated++;
    }
  }

  // ── What the job wants that the CV doesn't show ──
  const missing: MissingSkill[] = [];
  const hard = job.skills.filter((s) => s.skill.kind !== "soft" && s.weight >= 1 && !s.role);
  for (const s of hard) {
    const mine = cvSkills.get(s.skill.name)?.text ?? inWork.get(s.skill.name) ?? inStudy.get(s.skill.name);
    if (mine) {
      const same = singular(mine) === singular(s.text) || (sameName(s.skill.name, mine) && sameName(s.skill.name, s.text)) || s.skill.names.some((n) => n.toLowerCase() === mine.toLowerCase());
      if (!same && s.weight >= 2 && !cvSkills.get(s.skill.name)?.listed) missing.push({ name: capFirst(s.text), must: s.must, worded: mine });
      continue;
    }
    if (known.has(s.skill.name)) continue;
    const near = s.skill.kind === "tool" ? own.find((k) => k.skill?.group === s.skill.group && k.skill.kind === "tool")?.text : undefined;
    missing.push({ name: capFirst(s.text === s.text.toLowerCase() ? s.skill.name : s.text), must: s.must, near });
  }

  // ── Titles: the person's own, closest to this job first ──
  const roleTitles = cv.sections.filter((s) => s.kind === "experience").flatMap((s) => s.entries.map((e) => e.header.split("|")[0].replace(/,.*$/, "").trim())).filter((t) => t && t.length <= 50 && !DATE.test(t));
  const jobStems = contentStems(job.title);
  const closeness = (t: string) => {
    let n = job.family.id !== "general" && job.family.title.test(t) ? 3 : 0;
    contentStems(t).forEach((w) => jobStems.has(w) && (n += 2));
    return n;
  };
  const bestOwn = Math.max(0, ...cv.titles.map(closeness));
  const pool = cv.titles.length ? [...cv.titles, ...roleTitles.filter((t) => closeness(t) > bestOwn)] : roleTitles;
  const titles = Array.from(new Map(pool.map((t) => [t.toLowerCase(), t])).values())
    .map((t, i) => ({ t, i, c: closeness(t) }))
    .sort((a, b) => b.c - a.c || a.i - b.i)
    .slice(0, 3)
    .map((x) => x.t);

  // ── Summary ──
  const summaries = summaryOptions(cv, sections, job, titles, own, inWork, state, input.summaries ?? []);
  const wantedSummary = state.summary ?? (state.wording === "own" ? "own" : state.wording === "ai" ? "ai0" : "lib0");
  const summary =
    state.summary === "custom" && state.summaryText !== undefined
      ? { id: "custom", label: "Edited by you", text: state.summaryText }
      : (summaries.find((s) => s.id === wantedSummary) ?? summaries.find((s) => s.id === "lib0") ?? summaries[0] ?? null);

  // ── Order of the sections ──
  const best = (k: SectionKind) => Math.max(0, ...sections.filter((s) => s.kind === k).flatMap((s) => s.entries.map((e) => e.score)));
  const auto = [...ORDER];
  const swapTo = (k: SectionKind, before: SectionKind) => {
    auto.splice(auto.indexOf(k), 1);
    auto.splice(auto.indexOf(before), 0, k);
  };
  if (job.family.projectsFirst && best("projects") > best("experience") * 1.25) {
    swapTo("projects", "experience");
    notes.push("Put projects above experience, because they fit this job better.");
  }
  if (!sections.some((s) => s.kind === "experience" && s.entries.length)) swapTo("education", "projects");
  sections.sort((a, b) => {
    const [x, y] = [state.order?.indexOf(a.id) ?? -1, state.order?.indexOf(b.id) ?? -1];
    if (x >= 0 && y >= 0) return x - y;
    return auto.indexOf(a.kind) - auto.indexOf(b.kind);
  });

  const plan: Plan = {
    family: job.family,
    name: cv.name,
    titles,
    contact: cv.contact,
    summaries,
    summary,
    skills,
    sections,
    missing: missing.slice(0, 14),
    asks: [],
    shown: 0,
    wanted: hard.length,
    pages: 0,
    notes,
    text: "",
  };

  // ── Fit it to the page ──
  const cut = fitToPages(plan, state, input.measure, job);
  // Counted without the summary, which names the job itself.
  const shownNames = new Set(findSkills(planText({ ...plan, summary: null })).flatMap((f) => provenBy(f.skill).map((p) => p.name)));
  plan.shown = hard.filter((s) => known.has(s.skill.name) && shownNames.has(s.skill.name)).length;

  if (M) plan.asks = proveAsks(plan, job, known);

  const wantedOn = skills.flatMap((r) => r.items).filter((k) => k.on && k.wanted).length;
  if (wantedOn) notes.unshift(`Grouped your skills for ${lowerPhrase(job.family.name)} and put the ${wantedOn} this job asks for first.`);
  if (surfaced) notes.push(`Added ${surfaced} skill${surfaced === 1 ? "" : "s"} to your list that your work already shows.`);
  if (unrelated) notes.push(`Hid ${unrelated} skill${unrelated === 1 ? "" : "s"} from another line of work.`);
  if (moved) notes.push(`Moved ${moved} matching bullet${moved === 1 ? "" : "s"} up.`);
  if (state.wording !== "own" && tidied) notes.push(`Tidied the wording of ${tidied} line${tidied === 1 ? "" : "s"}.`);
  if (cut) notes.push(`Left out ${cut} weaker line${cut === 1 ? "" : "s"} to fit ${state.pages === 1 ? "one page" : "two pages"}. You can switch them back on.`);
  return plan;
}

/** For each thing the job asks for: is it on the page, and which line shows it? */
function proveAsks(plan: Plan, job: Job, known: Set<string>): PlanAsk[] {
  const bullets = plan.sections.filter((s) => s.on).flatMap((s) => s.entries.filter((e) => e.on).flatMap((e) => e.bullets.filter((b) => b.on)));
  return job.asks.map((a, i) => {
    let best: PlanBullet | null = null;
    for (const b of bullets) if (!best || b.fits[i] > best.fits[i]) best = b;
    const fit = best?.fits[i] ?? 0;
    // "Strong SQL and Excel" is answered by the skills list.
    const names = Array.from(new Map(findSkills(a.text).filter((f) => f.skill.kind !== "soft").map((f) => [f.skill.name, f.skill])).values());
    const have = names.filter((k) => known.has(k.name));
    const bySkill = names.length ? have.length / names.length : 0;
    // A named product the CV never mentions can't be answered by a line that only sounds similar.
    const absent = names.length > 0 && !have.length && names.every((k) => k.kind === "tool");
    const state = absent ? "none" : bySkill >= 0.99 || (fit >= 0.86 && (!names.length || have.length > 0 || fit >= 0.95)) ? "shown" : bySkill >= 0.4 || fit >= 0.62 ? "close" : "none";
    const line = !absent && fit >= 0.62 ? best : null;
    return { text: a.text, must: a.must, weight: a.weight, state, by: line ? line.text : have.length ? list(have.map((k) => k.name)) : null, bullet: line?.id ?? null };
  });
}

/** Switches off the weakest lines until the CV fits. Work history and education always stay. */
function fitToPages(plan: Plan, state: TailorState, measure: (t: string) => number, job: Job): number {
  const forced = (id: string) => state.on[id] !== undefined;
  let cut = 0;
  const refresh = () => {
    plan.text = planText(plan);
    plan.pages = measure(plan.text);
    return plan.pages <= state.pages;
  };
  const entriesOf = (k: SectionKind) => plan.sections.filter((s) => s.kind === k && s.on).flatMap((s) => s.entries.filter((e) => e.on));

  // Weak projects go first when there are better ones to show.
  const keep = state.pages === 1 ? 3 : 5;
  const projects = entriesOf("projects").filter((e) => !forced(e.id)).sort((a, b) => b.score - a.score);
  for (const p of projects.slice(keep)) {
    p.on = false;
    cut++;
  }
  // Long lists of bullets are cut to the best ones.
  const max = state.pages === 1 ? 5 : 7;
  for (const s of plan.sections) for (const e of s.entries) {
    const on = e.bullets.filter((b) => b.on);
    for (const b of on.slice(max)) if (!forced(b.id)) (b.on = false), cut++;
  }
  if (refresh()) return cut;

  // What the page would lose without a line: its own worth, plus every request that nothing else answers as well.
  // So the last line about, say, suppliers stays, while a third line about dashboards can go.
  const loss = (b: PlanBullet) => {
    let lost = b.score * 0.5;
    const others = plan.sections.filter((s) => s.on).flatMap((s) => s.entries.filter((e) => e.on).flatMap((e) => e.bullets.filter((x) => x.on && x !== b)));
    b.fits.forEach((f, i) => {
      if (f < 0.3) return;
      const next = others.reduce((m, o) => Math.max(m, o.fits[i]), 0);
      lost += Math.max(0, f - next) * job.asks[i].weight * 2;
    });
    return lost;
  };
  /** The line the page would miss least, leaving at least `min` in each role. */
  const weakest = (kinds: SectionKind[], min: number) => {
    let hit: PlanBullet | null = null;
    let least = Infinity;
    for (const k of kinds) for (const e of entriesOf(k)) {
      const on = e.bullets.filter((b) => b.on);
      if (on.length <= min) continue;
      for (const b of on) {
        if (forced(b.id)) continue;
        const l = loss(b);
        if (l < least) [hit, least] = [b, l];
      }
    }
    return hit;
  };
  const dropLine = (kind: SectionKind, min: number) => {
    for (const s of plan.sections.filter((x) => x.kind === kind && x.on)) {
      const on = s.lines.filter((l) => l.on);
      if (on.length <= min) continue;
      const l = on.filter((x) => !forced(x.id)).sort((a, b) => a.score - b.score)[0];
      if (l) return l;
    }
    return null;
  };
  const dropEntry = (kind: SectionKind, min: number) => {
    const on = entriesOf(kind);
    if (on.length <= min) return null;
    return on.filter((e) => !forced(e.id)).sort((a, b) => a.score - b.score)[0] ?? null;
  };
  const work: SectionKind[] = ["experience", "projects", "activities", "other"];
  const steps: (() => { on: boolean } | null)[] = [
    () => weakest(["activities", "other"], 1),
    () => weakest(work, 3),
    () => {
      const edu = plan.sections.filter((s) => s.kind === "education").flatMap((s) => s.lines.filter((l) => l.on));
      return edu.length > 1 ? (edu.find((l) => /\b(high school|secondary|sixth form|tawjihi)\b/i.test(l.text) && !forced(l.id)) ?? null) : null;
    },
    () => dropLine("certs", 3),
    () => weakest(work, 2),
    () => dropEntry("projects", 2),
    () => plan.sections.find((s) => s.kind === "interests" && s.on && !forced(s.id)) ?? null,
    () => dropLine("certs", 2),
    () => dropEntry("activities", 1),
    () => weakest(work, 1),
    () => dropEntry("projects", 1),
  ];
  const removed: { on: boolean }[] = [];
  const shrink = () => {
    for (const step of steps) for (;;) {
      const x = step();
      if (!x) break;
      x.on = false;
      removed.push(x);
      if (refresh()) return true;
    }
    return false;
  };
  if (shrink()) {
    // The last cut can free more room than was needed. Put back whatever still fits, last cut first.
    for (const x of removed.reverse()) {
      x.on = true;
      if (!refresh()) x.on = false;
    }
    refresh();
  }
  return cut + removed.filter((x) => !x.on).length;
}

// ── Summary versions written from the CV's own facts ──

function summaryOptions(cv: Cv, sections: PlanSection[], job: Job, titles: string[], own: OwnSkill[], inWork: Map<string, string>, state: TailorState, saved: { label: string; text: string }[]): SummaryOption[] {
  const out: SummaryOption[] = [];
  (state.ai?.summaries ?? []).forEach((text, i) => out.push({ id: `ai${i}`, label: `AI version ${i + 1}`, text }));

  const title = titles[0] ? capFirst(titles[0]) : "";
  const listed = new Map(own.filter((k) => k.skill && !isSoft(k) && !isSpoken(k)).map((k) => [k.skill!.name, k]));
  const wanted = job.skills.filter((s) => s.skill.kind !== "soft" && s.skill.kind !== "language" && !s.role);
  const inFamily = (k: Skill) => (job.family.groups as string[]).slice(0, 5).includes(k.group);
  const uniq = (xs: string[]) => Array.from(new Map(xs.filter(Boolean).map((x) => [singular(x), x])).values());

  // Tools: listed on the CV or used in the work, the job's first.
  const toolName = (k: Skill) => jobName(k, listed.get(k.name)?.text ?? (singular(inWork.get(k.name) ?? "").includes(k.name.toLowerCase()) ? k.name : (inWork.get(k.name) ?? k.name)), job);
  const T = uniq([
    ...wanted.filter((s) => s.skill.kind === "tool" && (listed.has(s.skill.name) || inWork.has(s.skill.name))).map((s) => toolName(s.skill)),
    ...own.filter((k) => k.skill?.kind === "tool" && inFamily(k.skill)).map((k) => toolName(k.skill!)),
  ]).slice(0, 4);
  // "Experience in" only names what their own roles and projects show, in their words or an exact other name.
  const areaName = (k: Skill) => {
    const mine = inWork.get(k.name);
    if (!mine) return "";
    if (listed.has(k.name) || k.names.some((n) => singular(n) === singular(mine))) return lowerPhrase(k.name);
    return mine.includes(" ") && !anyVerb(mine.split(" ")[0]) ? lowerPhrase(mine) : "";
  };
  const A = uniq([...wanted.map((s) => s.skill), ...Array.from(inWork.keys()).map((n) => skillByName(n)!).filter(inFamily)].filter((k) => k.kind !== "tool").map(areaName)).slice(0, 3);
  const work = sections.filter((s) => s.kind === "experience").flatMap((s) => s.entries);
  const orgs = uniq(work.map((e) => orgOf(e.header))).slice(0, 2);
  const projects = sections.filter((s) => s.kind === "projects").flatMap((s) => s.entries);
  const goal = `Looking to ${job.family.goal}${job.title ? ` as ${an(job.title)} ${job.title}` : ""}${job.company ? ` at ${job.company}` : ""}.`;
  const edu = sections.find((s) => s.kind === "education")?.lines[0]?.text ?? sections.find((s) => s.kind === "education")?.entries[0]?.header ?? "";
  const [deg = "", school = ""] = edu.split(edu.includes("|") ? "|" : /,\s*/).map((x) => x.trim()).filter((x) => x && !/^[\d\s-]+$/.test(x));
  const degree = deg.replace(/^(b\.?sc|b\.?a|b\.?eng|bba|m\.?sc|m\.?a|mba|diploma)\.? (?!in\b|of\b|\()/i, "$1 in ");
  const from = school && !DATE.test(school) ? `${/^university/i.test(school) ? "the " : ""}${school}` : "";
  const years = edu.match(/\b20\d{2}\b/g);
  const studying = STILL.test(edu) || /expected/i.test(edu) || (years ? Number(years[years.length - 1]) > new Date().getFullYear() : false);
  const hasDegree = degree.length > 2 && degree.length < 90 && !/high school|secondary/i.test(degree);

  if (title) {
    const place = orgs.length ? `worked at ${list(orgs)}` : projects.length > 1 ? `completed ${projects.length} projects` : "";
    const works = T.length ? `Works with ${list(T)}.` : "";
    const school2 = hasDegree ? (studying ? `Studying ${degree}${from ? ` at ${from}` : ""}.` : `Holds ${an(degree)} ${degree}${from ? ` from ${from}` : ""}.`) : "";
    const first = A.length ? `${title} with experience in ${list(A)}.` : place ? `${title} who has ${place}.` : "";
    const second = A.length && place ? `Has ${place}${T.length ? ` and works with ${list(T)}` : ""}.` : works || school2;
    if (first) out.push({ id: "lib0", label: "Skills first", text: [first, second, goal].filter(Boolean).join(" ") });

    // "Data Analyst who built 3 dashboards…", from the best line that starts with a clear verb.
    const star = [...work, ...projects]
      .flatMap((e) => e.bullets)
      .filter((b) => verbFromPast(b.lib.split(" ")[0]) && !/^(contributed|supported|worked)/i.test(b.lib) && b.lib.split(" ").length <= 18 && !/[.;:]/.test(b.lib))
      .sort((a, b) => b.score + (/\d/.test(b.lib) ? 2 : 0) - (a.score + (/\d/.test(a.lib) ? 2 : 0)))[0];
    if (star) out.push({ id: "lib1", label: "Result first", text: [`${title} who ${lowFirst(star.lib)}.`, works || school2, goal].filter(Boolean).join(" ") });
    if (hasDegree) {
      const does = A.length ? `Experience in ${list(A)}${T.length ? `, using ${list(T)}` : ""}.` : works || (place ? `Has ${place}.` : "");
      out.push({ id: "lib2", label: "Education first", text: [studying ? `${title} studying ${degree}${from ? ` at ${from}` : ""}.` : `${title} with ${an(degree)} ${degree}${from ? ` from ${from}` : ""}.`, does, goal].filter(Boolean).join(" ") });
    }
  }
  const mine = cv.sections.find((s) => s.kind === "summary")?.lines.map((l) => l.text).join(" ").trim();
  if (mine) out.push({ id: "own", label: "Your own", text: mine });
  saved.forEach((s, i) => {
    const text = s.text.trim();
    if (text && text !== mine) out.push({ id: `saved${i}`, label: s.label || `Saved ${i + 1}`, text: plainWords(text) });
  });
  return out;
}

/** "Financial analysis" mid-sentence, but "KYC" and "Power BI" keep their capitals. */
const lowerPhrase = (s: string) => (/^[A-Z][a-z]+(?: |$|-)/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

/** The employer in "Analyst | Acme | Manama | 2022 - 2023", when the line is laid out that way. */
function orgOf(header: string): string {
  const p = header.split("|").map((x) => x.trim());
  if (p.length >= 2 && !DATE.test(p[1])) return p[1].length > 60 ? "" : p[1].split(",")[0].trim();
  // "Accountant, Bright Retail | 2018 - 2020"
  const comma = p[0].match(/^[^,]{3,50}, ([A-Z][^,|]{1,50})/);
  return comma ? comma[1].trim() : header.match(/\bat ([A-Z][^,|(]{1,50})/)?.[1]?.trim() ?? "";
}

// ─── 4. The text ────────────────────────────────────────────────────────────

/** Writes the plan as plain text with standard headings, ready for the PDF. */
export function planText(p: Plan): string {
  const out: string[] = [p.name];
  if (p.titles.length) out.push(p.titles.join(" | "));
  out.push(...p.contact);
  const section = (heading: string, lines: string[]) => {
    if (lines.length) out.push("", heading, ...lines);
  };
  if (p.summary?.text.trim()) section("SUMMARY", [p.summary.text.trim()]);
  section(
    "HIGHLIGHTED SKILLS",
    p.skills.map((r) => ({ label: r.label, items: r.items.filter((k) => k.on) })).filter((r) => r.items.length).map((r) => `${r.label}: ${r.items.map((k) => k.text).join(" | ")}`),
  );
  for (const s of p.sections) {
    if (!s.on) continue;
    const lines = s.lines.filter((l) => l.on).map((l) => l.text);
    for (const e of s.entries) {
      if (!e.on) continue;
      if (lines.length) lines.push("");
      if (e.header) lines.push(e.header);
      lines.push(...e.bullets.filter((b) => b.on && b.text.trim()).map((b) => `- ${b.text.trim()}`));
    }
    section(s.heading, lines);
  }
  return out.join("\n").trim();
}

/** What the AI step needs: only the lines on the page now, best first. */
export function polishBody(p: Plan, input: PlanInput, skip: Set<string> = new Set(), max = 24) {
  const lines = p.sections
    .filter((s) => s.on)
    .flatMap((s) => s.entries.filter((e) => e.on).flatMap((e) => e.bullets.filter((b) => b.on && b.pick !== "custom" && !skip.has(b.id)).map((b) => ({ b, where: e.current ? `${e.header} (current)` : e.header }))))
    .sort((x, y) => y.b.score - x.b.score)
    .slice(0, max)
    .map(({ b, where }) => ({ id: b.id, text: b.own, where, answers: b.answers }));
  return {
    resumeText: cvAsText(parseCv(input.cvText)),
    jobTitle: input.jobTitle,
    company: input.company,
    asks: (p.asks.length ? [...p.asks].sort((a, b) => b.weight - a.weight).map((a) => a.text) : (input.report?.matches ?? []).map((m) => m.requirement)).slice(0, 14),
    have: p.skills.flatMap((r) => r.items).filter((k) => k.on && k.wanted).map((k) => k.text),
    missing: p.missing.filter((m) => !m.worded).map((m) => m.name),
    summary: (p.summaries.find((s) => s.id === "lib0") ?? p.summary)?.text ?? "",
    lines,
  };
}
