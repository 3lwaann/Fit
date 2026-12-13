// Stops the tailored resume from claiming the target job as the candidate's own title.
// Applying for "Project Buyer Trainee" must never turn into "Project Buyer Trainee who…"
// when the candidate has never been a buyer.

import { parseSections } from "./rewriteGuard";

// Words that describe level or contract, not the work itself. They don't make a false claim alone.
const GENERIC = new Set([
  "trainee", "intern", "internship", "graduate", "junior", "senior", "associate", "assistant", "specialist", "officer",
  "executive", "program", "programme", "role", "position", "staff", "entry", "level", "the", "and", "for", "with",
  "full", "part", "time", "temporary", "contract", "remote", "hybrid", "team", "member", "new", "head",
]);

const words = (s: string) => (s.toLowerCase().match(/[\p{L}][\p{L}\p{N}+#&-]*/gu) ?? []).map((w) => w.replace(/-+$/, ""));
const has = (facts: string, w: string) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(s|es)?\\b`, "i").test(facts);

/** Words of the target job title the candidate's own data never uses (e.g. "buyer"). */
export function unbackedRoleWords(jobTitle: string, facts: string): string[] {
  const out = new Set<string>();
  for (const w of words(jobTitle)) if (w.length >= 3 && !GENERIC.has(w) && !has(facts, w)) out.add(w);
  return Array.from(out);
}

/** Titles the candidate can honestly use: the titles line, role titles and degrees from their resume. */
export function claimableTitles(resumeText: string): string[] {
  // Order: job titles held, then the titles line, then degrees.
  const roles: string[] = [];
  const degrees: string[] = [];
  for (const s of parseSections(resumeText)) {
    if (s.bucket !== "experience" && s.bucket !== "education") continue;
    for (const l of s.body.split("\n")) {
      if (!l.includes("|") || /^\s*[-*•]/.test(l)) continue;
      const first = l.split("|")[0].trim();
      if (first && first.length <= 60) (s.bucket === "experience" ? roles : degrees).push(first);
    }
  }
  const lines = resumeText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const line2 = lines[1] ?? "";
  const headline = line2 && !/@|\d{3}|https?:|linkedin/i.test(line2) ? line2.split("|").map((t) => t.trim()) : [];
  const out = [...roles, ...headline, ...degrees];
  const seen = new Set<string>();
  return out.filter((t) => t && t.length >= 3 && !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()));
}

const sentences = (p: string) => p.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
const mentions = (text: string, bad: string[]) => bad.filter((w) => has(text, w));

function titlesLineIndex(lines: string[]): number {
  const idx = lines.map((l, i) => [l.trim(), i] as const).filter(([l]) => l);
  const second = idx[1];
  return second && !/@|\d{3}|https?:|linkedin/i.test(second[0]) && second[0].length < 140 ? second[1] : -1;
}

function summaryBody(text: string): string {
  return parseSections(text).find((s) => s.bucket === "summary")?.body.trim() ?? "";
}

/** Problems to send back to the writer (empty when the resume only claims what is true). */
export function identityProblems(facts: string, proposed: string, jobTitle: string, titles: string[]): string[] {
  const bad = unbackedRoleWords(jobTitle, facts);
  if (!bad.length) return [];
  const out: string[] = [];
  const lines = proposed.split(/\r?\n/);
  const ti = titlesLineIndex(lines);
  const pick = titles.length ? ` Use titles they have, like: ${titles.slice(0, 4).join(", ")}.` : "";
  if (ti >= 0 && mentions(lines[ti], bad).length) {
    out.push(`The titles line says "${lines[ti].trim()}", but the candidate has never been a ${bad.join("/")}. "${jobTitle}" is the job they are applying for.${pick}`);
  }
  const sum = sentences(summaryBody(proposed));
  const early = sum.slice(0, -1).filter((s) => mentions(s, bad).length);
  if (early.length) {
    out.push(
      `The summary calls the candidate a ${bad.join("/")} ("${early[0].slice(0, 80)}…"). They have never had that role.${pick} Mention "${jobTitle}" only in the last sentence, as the goal.`,
    );
  }
  return out;
}

/** Last safety net: remove a false title from the titles line and the summary, keeping everything else. */
export function fixIdentity(facts: string, resumeText: string, proposed: string, jobTitle: string): string {
  const bad = unbackedRoleWords(jobTitle, facts);
  if (!bad.length) return proposed;
  const titles = claimableTitles(resumeText);
  const lines = proposed.split(/\r?\n/);

  const ti = titlesLineIndex(lines);
  if (ti >= 0 && mentions(lines[ti], bad).length) {
    const kept = lines[ti].split("|").map((t) => t.trim()).filter((t) => t && !mentions(t, bad).length);
    const orig = resumeText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)[1] ?? "";
    lines[ti] = kept.length ? kept.join(" | ") : titles.slice(0, 3).join(" | ") || orig;
  }

  let out = lines.join("\n");
  const body = summaryBody(out);
  const sum = sentences(body);
  if (sum.length) {
    // Open with a job title, not a degree.
    const own = titles.find((t) => !mentions(t, bad).length && !/^(b\.?sc|bachelor|b\.?a\b|m\.?sc|master|diploma|mba|phd|high school)/i.test(t));
    const fixed = sum.map((s, i) => {
      if (i === sum.length - 1 || !mentions(s, bad).length) return s;
      // "Project Buyer Trainee who applies…" → "Business Development Analyst who applies…"
      const m = s.match(/^(an?\s+)?(.+?)\s+(who|with|that|skilled|experienced|focused|bringing)\b/i);
      if (m && mentions(m[2], bad).length && own) return `${own}${s.slice(m[0].length - m[3].length - 1)}`;
      return "";
    });
    const kept = fixed.filter(Boolean);
    if (kept.length && kept.join(" ") !== sum.join(" ")) out = out.replace(body, kept.join(" "));
  }
  return out;
}
