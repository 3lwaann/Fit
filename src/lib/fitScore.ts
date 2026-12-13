// A quick fit score for every tracked job, worked out on the device with no AI.
// It compares the job title with your resume and Master Profile:
//   1. Do the title's key words appear in your background?
//   2. Have you held a role of the same type?
//   3. Is the job's level close to yours?
// It is an estimate from the title alone. A full check on the Analyze page is more exact.

import { claimableTitles } from "./identity";
import { bankToPrompt, isBankEmpty, type MasterProfile } from "./bank";
import { roleCategory, roleTitle } from "./tracker";

export type FitLabel = "High" | "Moderate" | "Low";

export interface FitEstimate {
  score: number;
  label: FitLabel;
  /** Title words found in your background. */
  found: string[];
  /** Title words not found anywhere in your background. */
  missing: string[];
  /** True when the job's level is well above your experience. */
  tooSenior: boolean;
}

export interface FitProfile {
  stems: Set<string>;
  categories: Set<string>;
  level: number;
}

// Words that say nothing about the work itself.
const STOP = new Set(
  "a an and of the for to in on at with by or general application applications open opening role position job jobs vacancy team staff full time part based remote hybrid onsite program programme new hire hiring talent pool intern internship interns graduate graduates trainee trainees summer winter apprentice apprenticeship student".split(" "),
);
// Role nouns: they matter, but less than the domain words ("procurement", "data").
const ROLE_NOUNS = new Set(
  "project assistant officer specialist associate executive coordinator representative administrator manager lead head director analyst consultant engineer advisor adviser supervisor intern trainee graduate".split(" "),
);

const stem = (w: string) => w.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5);
const wordsOf = (t: string) => t.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 2);

/** 0 intern/graduate, 1 junior, 2 mid, 3 senior/manager, 4 director and above. */
export function jobLevel(title: string): number {
  const t = title.toLowerCase();
  if (/\b(chief|vp|vice president|director|head of|partner)\b/.test(t)) return 4;
  if (/\b(senior|sr\.?|lead|principal|manager|head)\b/.test(t)) return 3;
  if (/\b(intern(ship)?|graduate|trainee|apprentice|student|fellow(ship)?)\b/.test(t)) return 0;
  if (/\b(junior|jr\.?|entry|assistant|associate)\b/.test(t)) return 1;
  return 2;
}

/** Everything the score needs from your resume and Master Profile, built once. */
export function buildFitProfile(resumeText: string, bank?: MasterProfile | null): FitProfile {
  const hasBank = !!bank && !isBankEmpty(bank);
  const text = `${resumeText}\n${hasBank ? bankToPrompt(bank!, 40_000) : ""}`;
  const stems = new Set(wordsOf(text).map(stem));
  const titles = [
    ...claimableTitles(resumeText),
    ...(hasBank ? bank!.entries.filter((e) => e.kind === "Work" || e.kind === "Freelance").map((e) => e.title) : []),
  ].filter(Boolean);
  const headline = hasBank ? bank!.identity.headline : "";
  const categories = new Set([...titles, headline].filter(Boolean).map(roleCategory).filter((c) => c !== "Other"));
  // Your level is the highest job you have held. With no job titles, assume early career.
  const held = titles.map(jobLevel);
  const level = held.length ? Math.max(...held) : 1;
  return { stems, categories, level };
}

const labelFor = (score: number): FitLabel => (score >= 70 ? "High" : score >= 45 ? "Moderate" : "Low");

/** Fit for one job title, or null when the title says too little ("General Application"). */
export function estimateFit(jobTitle: string, p: FitProfile): FitEstimate | null {
  const clean = roleTitle(jobTitle) || jobTitle.toLowerCase();
  const words = Array.from(new Set(wordsOf(clean).filter((w) => !STOP.has(w))));
  const level = jobLevel(jobTitle);
  // Judge the type of work on the words left, so "Buyer Trainee" is a buyer job, not just a trainee job.
  const category = words.length ? roleCategory(words.join(" ")) : "Other";
  if (!words.length && level !== 0) return null;

  const found: string[] = [];
  const missing: string[] = [];
  let got = 0;
  let total = 0;
  for (const w of words) {
    const weight = ROLE_NOUNS.has(w) ? 0.5 : 1;
    total += weight;
    if (p.stems.has(stem(w))) {
      got += weight;
      found.push(w);
    } else missing.push(w);
  }
  const wordShare = total ? got / total : 0.5;

  const sameType = category !== "Other" ? p.categories.has(category) : !words.length && p.level <= 2;
  const gap = level - p.level;
  const levelFit = gap <= 1 ? 1 : gap === 2 ? 0.4 : 0;

  // Tops out at 90: a title alone can't prove a perfect fit.
  let score = 15 + 45 * wordShare + 18 * (sameType ? 1 : 0) + 12 * levelFit;
  // A senior role well above your experience can't be a strong fit from the title alone.
  if (gap >= 2) score = Math.min(score, 55);
  // Most of the title's key words are missing from your background.
  if (total >= 1 && wordShare < 0.34 && !sameType) score = Math.min(score, 44);
  score = Math.max(0, Math.min(100, Math.round(score)));
  return { score, label: labelFor(score), found, missing, tooSenior: gap >= 2 };
}

/** One line explaining the score, for a tooltip. */
export function fitReason(f: FitEstimate): string {
  const parts: string[] = [];
  if (f.found.length) parts.push(`Your background mentions: ${f.found.join(", ")}.`);
  if (f.missing.length) parts.push(`Not in your background: ${f.missing.join(", ")}.`);
  if (f.tooSenior) parts.push("The role's level is well above your experience.");
  parts.push("Estimated from the job title. Run a full check for an exact score.");
  return parts.join(" ");
}
