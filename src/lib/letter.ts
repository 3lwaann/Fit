// Checks a cover letter in code: nothing the CV doesn't back, and none of the lines every letter has.
// Each problem is written so the model can fix it, and so the person can when the model didn't.

import { borrowedTerms } from "./rewriteGuard";
import { unbackedRoleWords } from "./identity";
import { styleProblems, type AiPrefs } from "./writing";

export interface LetterFacts {
  facts: string;
  jobTitle: string;
  company: string;
  jdText: string;
  missing: string[];
  prefs?: AiPrefs | null;
}

const numbers = (t: string) => (t.replace(/(\d),(?=\d{3})/g, "$1").match(/\d+(?:\.\d+)?/g) ?? []).map((n) => String(Number(n)));
const STOCK = /\b(I am writing to (apply|express)|I am excited to|please find attached|to whom it may concern|I believe I (am|would be) (a|the) (great|perfect|ideal|strong)|look no further|hit the ground running|at your earliest convenience)\b/i;
/** "I haven't used Jira yet" is honest, so it isn't a claim. */
const HONEST = /\b(not|haven't|hasn't|don't|no|yet|new to|learn|learning|eager to pick up|would like to|never)\b/i;
const YEARS = /\b(one|two|three|four|five|six|seven|eight|nine|ten|\d+)\+?\s+years?\b/gi;

export function letterProblems(text: string, f: LetterFacts): string[] {
  const out: string[] = [];
  const body = text.trim();
  if (!body) return ["The letter is empty."];
  const n = body.split(/\s+/).length;
  if (n > 340) out.push(`It is ${n} words. Keep it under 300.`);
  if (n < 120) out.push(`It is only ${n} words. Aim for 200 to 300, using more true proof from the resume.`);

  const gap = body.match(/\[[^\]\n]{2,40}\]/);
  if (gap) out.push(`Placeholder left in: ${gap[0]}`);
  const stock = body.match(STOCK);
  if (stock) out.push(`Stock phrase: "${stock[0]}". Say something only this person could say.`);

  // Numbers may come from the CV, or be quoted from the job.
  const known = new Set(numbers(`${f.facts} ${f.jobTitle} ${f.company} ${f.jdText}`));
  const fresh = Array.from(new Set(numbers(body).filter((x) => !known.has(x))));
  if (fresh.length) out.push(`Numbers that are not in the resume: ${fresh.join(", ")}`);
  const facts = f.facts.toLowerCase();
  const years = Array.from(new Set((body.match(YEARS) ?? []).map((y) => y.toLowerCase()))).filter((y) => !facts.includes(y));
  if (years.length) out.push(`Years of experience the resume doesn't state: ${years.join(", ")}`);

  const goal = `${f.jobTitle} ${f.company}`.toLowerCase();
  const claims = body.split(/(?<=[.!?])\s+/).filter((s) => !HONEST.test(s)).join(" ");
  const borrowed = borrowedTerms(f.facts, claims, f.missing.filter((m) => !goal.includes(m.toLowerCase())));
  if (borrowed.length) out.push(`Claimed, but not in the resume: ${borrowed.join(", ")}`);

  const title = f.jobTitle.trim();
  if (title && unbackedRoleWords(title, f.facts).length) {
    const t = title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`\\b(I am|I'm|I was|I have (been|worked as)|my (work|time|experience) as|as)\\s+(an?\\s+)?(\\w+\\s+)?${t}\\b(?!\\s+(role|position|job|opening))`, "i").test(claims))
      out.push(`It says the person is or was a ${title}. That is the job they are applying for.`);
  }
  out.push(...styleProblems(body, `${f.facts} ${f.jobTitle} ${f.company}`, f.prefs).map((p) => p.charAt(0).toUpperCase() + p.slice(1)));
  return out;
}
