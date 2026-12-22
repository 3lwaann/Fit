// ─── Tailored-resume rewrite guard ───────────────────────────────────────────
// The rewrite may reword / reorder / re-emphasize existing content, but it must
// NOT invent structure. This validator FAILS a proposed rewrite that:
//   1. contains a date / year / date-range not present in the original
//      (catches invented dates AND projects merged into one continuous span),
//   2. introduces an entry header (job title / employer line) not in the original,
//   3. moves an item from one section to another — specifically promoting a
//      "project" into an employment "Experience" entry.
// Heuristic but deterministic and unit-tested. Designed to pass legitimate
// reword/reorder rewrites and fail structural fabrication.

export interface RewriteViolation {
  kind: "invented_date" | "merged_date_range" | "invented_entry" | "category_changed";
  detail: string;
}

export interface RewriteCheck {
  ok: boolean;
  violations: RewriteViolation[];
}

export type Bucket = "experience" | "projects" | "education" | "skills" | "summary" | "other";

const SECTION_HEADERS: { re: RegExp; bucket: Bucket }[] = [
  { re: /^(work\s+experience|professional\s+experience|employment(\s+history)?|experience|work\s+history|career\s+history)\b/i, bucket: "experience" },
  { re: /^(projects?|personal\s+projects?|side\s+projects?|portfolio|selected\s+projects?)\b/i, bucket: "projects" },
  { re: /^(education|academic\s+background)\b/i, bucket: "education" },
  { re: /^(technical\s+skills|skills?|competencies|core\s+competencies)\b/i, bucket: "skills" },
  { re: /^(professional\s+summary|career\s+summary|summary|professional\s+profile|profile|about(\s+me)?|career\s+objective|objective)\b/i, bucket: "summary" },
  { re: /^(certifications?|awards?|languages?)\b/i, bucket: "other" },
];

const STOP = new Set([
  "the", "and", "for", "with", "that", "this", "from", "have", "has", "had", "was",
  "were", "are", "our", "out", "into", "over", "under", "their", "them", "they",
  "you", "your", "his", "her", "its", "of", "to", "in", "on", "at", "as", "by",
  "is", "be", "or", "an", "a", "present", "current", "jan", "feb", "mar", "apr",
  "may", "jun", "jul", "aug", "sep", "sept", "oct", "nov", "dec", "january",
  "february", "march", "april", "june", "july", "august", "september", "october",
  "november", "december",
  // Common resume action verbs — not distinctive employer/project names.
  "built", "led", "managed", "developed", "created", "designed", "implemented",
  "coordinated", "executed", "conducted", "researched", "analyzed", "prepared",
  "surveyed", "delivered", "improved", "increased", "reduced", "supported",
  "maintained", "achieved", "drove", "owned", "ran", "handled", "produced",
]);

function normWs(s: string): string {
  return s.toLowerCase().replace(/\s+/g, " ").trim();
}

function tokens(s: string): string[] {
  return normWs(s)
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 2 && !STOP.has(t));
}

// ── Dates ─────────────────────────────────────────────────────────────────────

function years(text: string): Set<string> {
  const out = new Set<string>();
  const m = text.match(/\b(19|20)\d{2}\b/g);
  if (m) m.forEach((y) => out.add(y));
  return out;
}

/** Normalized (startYear,endYear) pairs, ignoring month/formatting. */
function dateRanges(text: string): Set<string> {
  const out = new Set<string>();
  const re = /\b((?:19|20)\d{2})\s*(?:-|–|—|to|until|through)\s*((?:19|20)\d{2}|present|current|now)\b/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const end = /^\d{4}$/.test(m[2]) ? m[2] : "present";
    out.add(`${m[1]}-${end.toLowerCase()}`);
  }
  return out;
}

// ── Section parsing ─────────────────────────────────────────────────────────────

// Words that name a section anywhere in a short heading ("Relevant Experience",
// "Internships & Work", "Academic Projects"). Checked in this order.
const HEADER_WORDS: { re: RegExp; bucket: Bucket }[] = [
  { re: /\b(summary|profile|objective|about me)\b/i, bucket: "summary" },
  { re: /\b(experience|experiences|employment|internships?|work history|career history|positions?|jobs?)\b/i, bucket: "experience" },
  { re: /\bprojects?\b|\bportfolio\b/i, bucket: "projects" },
  { re: /\b(education|academic background|qualifications?)\b/i, bucket: "education" },
  { re: /\b(skills?|competenc(y|ies)|tools|technologies|expertise)\b/i, bucket: "skills" },
  { re: /\b(certifications?|certificates?|licen[cs]es?|awards?|honou?rs|achievements|languages?|volunteer(ing)?|activities|leadership|interests|courses|training|publications|references|extracurricular)\b/i, bucket: "other" },
];

const ROLE_WORDS =
  /\b(manager|coordinator|intern|trainee|analyst|assistant|officer|lead|engineer|designer|developer|specialist|associate|consultant|director|executive|head|representative|administrator|scientist|researcher|accountant|advisor|ambassador|member|president|founder|volunteer at)\b/i;

export function isSectionHeader(line: string): Bucket | null {
  const t = line.trim().replace(/:$/, "");
  if (!t || t.length > 48) return null;
  if (t.split(/\s+/).length > 5) return null;
  // A header has no sentence punctuation, separators or bullets.
  if (/^[-*•◦\d]/.test(t) || /[|,.;]|\s[–—-]\s/.test(t) || /\b(19|20)\d{2}\b/.test(t)) return null;
  for (const h of SECTION_HEADERS) if (h.re.test(t)) return h.bucket;
  // Headings are usually in capitals or title case; only then guess from the words.
  const letters = t.replace(/[^A-Za-z]/g, "");
  const caps = letters.length >= 3 && letters === letters.toUpperCase();
  const title = t.split(/\s+/).every((w) => /^[A-Z&/(]/.test(w) || /^(and|of|the|&|in|for)$/i.test(w));
  if (!caps && !title) return null;
  // "Project Manager" or "Experience Designer" is a job title, not a heading.
  if (ROLE_WORDS.test(t)) return null;
  for (const h of HEADER_WORDS) if (h.re.test(t)) return h.bucket;
  return null;
}

export interface Section {
  bucket: Bucket;
  body: string;
}

export function parseSections(text: string): Section[] {
  const lines = text.split(/\r?\n/);
  const sections: Section[] = [];
  let cur: Section = { bucket: "other", body: "" };
  for (const line of lines) {
    const b = isSectionHeader(line);
    if (b) {
      sections.push(cur);
      cur = { bucket: b, body: "" };
    } else {
      cur.body += line + "\n";
    }
  }
  sections.push(cur);
  return sections;
}

function bucketText(sections: Section[], bucket: Bucket): string {
  return sections.filter((s) => s.bucket === bucket).map((s) => s.body).join("\n");
}

/** Capitalized proper-noun-ish anchors (employer / project names). */
function anchors(text: string): Set<string> {
  const out = new Set<string>();
  const re = /\b([A-Z][A-Za-z0-9&.]{2,}(?:\s+[A-Z][A-Za-z0-9&.]+){0,3})\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const phrase = m[1].trim();
    const toks = tokens(phrase);
    if (toks.length === 0) continue;
    out.add(toks.join(" "));
  }
  return out;
}

// ── Entry headers (job/role lines) ──────────────────────────────────────────────

function entryHeaders(text: string): string[] {
  const out: string[] = [];
  let freeText = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const header = isSectionHeader(line);
    if (header) {
      freeText = header === "summary" || header === "skills";
      continue;
    }
    // The summary and skill lists are meant to be reworded for each job.
    if (freeText) continue;
    if (!line || line.length > 90) continue;
    if (/^[-*•◦]/.test(line)) continue; // bullet, not a header
    const hasRoleSep = /\s(?:—|–|\||·| at | @ )\s|,\s/.test(line);
    const hasDate = /\b(19|20)\d{2}\b/.test(line);
    // Heuristic: an entry header pairs a role/org with a separator or a date.
    if ((hasRoleSep || hasDate) && /[A-Z]/.test(line)) out.push(line);
  }
  return out;
}

// ── Main ─────────────────────────────────────────────────────────────────────

export function validateRewrite(original: string, proposed: string): RewriteCheck {
  const violations: RewriteViolation[] = [];

  // 1) Every year in the proposal must exist in the original.
  const origYears = years(original);
  for (const y of years(proposed)) {
    if (!origYears.has(y)) {
      violations.push({ kind: "invented_date", detail: `Year ${y} is not in the original resume.` });
    }
  }

  // 2) Every date range must exist in the original (catches merged spans).
  const origRanges = dateRanges(original);
  for (const r of dateRanges(proposed)) {
    if (!origRanges.has(r)) {
      violations.push({
        kind: "merged_date_range",
        detail: `Date range ${r.replace("-", "–")} is not in the original (looks invented or merged from separate items).`,
      });
    }
  }

  // 3) Entry headers (titles/employers) must be supported by the original.
  const origHeaderTokens = entryHeaders(original).map((h) => new Set(tokens(h)));
  const origAllTokens = new Set(tokens(original));
  for (const h of entryHeaders(proposed)) {
    const ht = tokens(h).filter((t) => !/^\d+$/.test(t));
    if (ht.length === 0) continue;
    const matchesAnOriginalHeader = origHeaderTokens.some(
      (set) => ht.every((t) => set.has(t)),
    );
    const allTokensInOriginal = ht.every((t) => origAllTokens.has(t));
    if (!matchesAnOriginalHeader && !allTokensInOriginal) {
      violations.push({
        kind: "invented_entry",
        detail: `Entry "${h}" introduces a title/employer not present in the original.`,
      });
    }
  }

  // 4) Category preservation: a project must not be promoted into Experience.
  // Use anchors that are EXCLUSIVE to the original's Projects section (not shared
  // with Experience/Skills/etc.) so shared skills like "SQL" never trip the check.
  const origSecs = parseSections(original);
  const propSecs = parseSections(proposed);
  // Project NAMES only (title lines), not the verbs that start their bullets.
  const titleLines = (t: string) =>
    t
      .split(/\r?\n/)
      .filter((l) => l.trim() && !/^\s*[-*•◦▪]/.test(l))
      .join("\n");
  const origProjectAnchors = anchors(titleLines(bucketText(origSecs, "projects")));
  const elsewhere = new Set<string>([
    ...anchors(bucketText(origSecs, "experience")),
    ...anchors(bucketText(origSecs, "skills")),
    ...anchors(bucketText(origSecs, "education")),
    ...anchors(bucketText(origSecs, "other")),
    ...anchors(bucketText(origSecs, "summary")),
  ]);
  // Without an Experience section in the original we can't tell where things belonged.
  const origHasExperience = bucketText(origSecs, "experience").trim().length > 0;
  const projectsOnly = origHasExperience ? [...origProjectAnchors].filter((a) => !elsewhere.has(a)) : [];
  const propExperienceText = normWs(bucketText(propSecs, "experience"));
  for (const a of projectsOnly) {
    if (a.length >= 3 && propExperienceText.includes(a)) {
      violations.push({
        kind: "category_changed",
        detail: `"${a}" was a project in the original but appears under Experience in the rewrite (project → employment).`,
      });
    }
  }

  return { ok: violations.length === 0, violations };
}

/** The text of the summary section (empty if there is none). */
export function summaryText(text: string): string {
  return normWs(bucketText(parseSections(text), "summary"));
}

/** Lines that carry content (not blank, not a section heading). */
function contentLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => normWs(l.replace(/^[-*•◦▪]\s*/, "")))
    .filter((l) => l.length > 25 && !isSectionHeader(l));
}

/**
 * Share (0–1) of the original's content lines that the rewrite kept word for word.
 * Role lines (title | company | dates) are expected to stay, so they're skipped.
 */
export function unchangedShare(original: string, proposed: string): number {
  const roles = new Set(entryHeaders(original).map(normWs));
  const orig = contentLines(original).filter((l) => !roles.has(l));
  if (orig.length === 0) return 0;
  const prop = new Set(contentLines(proposed));
  return orig.filter((l) => prop.has(l)).length / orig.length;
}

// ── Skills and terms the profile doesn't have ─────────────────────────────────

const flat = (t: string) => ` ${t.toLowerCase().replace(/[^a-z0-9+#؀-ۿ]+/g, " ").replace(/\s+/g, " ").trim()} `;
// Words that only qualify a skill name ("Microsoft Excel" = "Excel").
const QUALIFIERS = new Set(["microsoft", "ms", "google", "adobe", "advanced", "basic", "basics", "intermediate", "fluent", "native", "and", "the", "of", "skills", "tools", "office"]);

/** One skill-line item → the words that must be backed by the profile. */
function skillWords(item: string): string[] {
  return flat(item)
    .trim()
    .split(" ")
    .filter((w) => w.length > 1 && !QUALIFIERS.has(w));
}

/** Split a skills line ("Data: SQL | Python, Excel") into its items. */
export function skillItems(line: string): string[] {
  return line
    .replace(/^\s*[-*•◦▪]\s*/, "")
    .replace(/^[^:|,]{2,40}:\s*/, "")
    .replace(/\([^)]*\)/g, " ")
    .split(/[,|;•·]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s.length <= 60);
}

/** Is this skill backed by the facts? (exact phrase, or all its key words are there) */
export function skillBacked(facts: string, item: string): boolean {
  const f = flat(facts);
  if (f.includes(flat(item))) return true;
  const w = skillWords(item);
  return w.length > 0 && w.every((x) => f.includes(` ${x} `));
}

/** Skills listed in the proposal's skills section that the facts don't back. */
export function unknownSkills(facts: string, proposed: string): string[] {
  const lines = bucketText(parseSections(proposed), "skills").split(/\r?\n/).filter((l) => l.trim());
  const out = new Set<string>();
  for (const l of lines) for (const item of skillItems(l)) if (!skillBacked(facts, item)) out.add(item);
  return Array.from(out);
}

/** Remove unbacked skills from the skills section, dropping lines left empty. */
export function dropUnknownSkills(facts: string, proposed: string): string {
  const lines = proposed.split(/\r?\n/);
  let inSkills = false;
  const out: string[] = [];
  for (const line of lines) {
    const b = isSectionHeader(line);
    if (b) inSkills = b === "skills";
    if (!inSkills || b || !line.trim()) {
      out.push(line);
      continue;
    }
    const items = skillItems(line);
    const keep = items.filter((i) => skillBacked(facts, i));
    if (keep.length === items.length) {
      out.push(line);
      continue;
    }
    if (keep.length === 0) continue;
    const label = line.match(/^\s*([^:|,]{2,40}):\s*/)?.[1];
    const sep = line.includes("|") ? " | " : ", ";
    out.push(label ? `${label}: ${keep.join(sep)}` : keep.join(sep));
  }
  return out.join("\n");
}

/** Job terms the profile lacks that the proposal uses anyway. */
export function borrowedTerms(facts: string, proposed: string, jobOnlyTerms: string[]): string[] {
  const f = flat(facts);
  const p = flat(proposed);
  return jobOnlyTerms.filter((t) => {
    const k = flat(t);
    return k.trim().length > 1 && p.includes(k) && !f.includes(k);
  });
}
