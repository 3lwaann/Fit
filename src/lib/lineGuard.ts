// Checks each line the AI writes against the one line it came from. A line that adds a number, a tool,
// a bigger role or a result is thrown away and the built-in wording is used instead.
// Working line by line means one bad sentence never costs a second AI call for the whole CV.

import { borrowedTerms } from "./rewriteGuard";
import { identityProblems } from "./identity";
import { findSkills, provenBy, skillByName, wordsOf } from "./library/skills";
import { anyVerb } from "./library/verbs";

const numbers = (t: string) => (t.replace(/(\d),(?=\d{3})/g, "$1").match(/\d+(?:\.\d+)?/g) ?? []).map((n) => String(Number(n)));
const stem = (w: string) => w.replace(/(iations?|ations?|ments?|ings?|ers?|ed|es|s|e|ly|y|ies|ied)$/i, "").slice(0, 7);
const stems = (t: string) => new Set(wordsOf(t).map((w) => w.low).filter((w) => w.length > 3).map(stem));
const words = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;

/** Saying you were in charge, or did it first or alone. */
const CHARGE = /\b(led|lead|leading|managed?|managing|owned|owning|directed|headed|spearheaded|oversaw|overseeing|supervised|drove|driving|founded|established|launched|pioneered|orchestrated|championed|transformed|architected|initiated|mentored|solely|single-?handedly|end-to-end)\b/gi;
/** Marks of a shared job. When the line says it was help, it stays help. */
const HELPED = /\b(help(ed|ing)?|assist(ed|ing)?|support(ed|ing|s)?|contribut(ed|ing)|participat(ed|ing)|involved|part of|worked with|took part|shadowed|learn(ed|t)|observed|with (the|a|my) (team|colleagues?|teammates?|classmates?))\b/i;
/** Shared work in the source: the line opens with help, or names the people it was done with. */
const wasShared = (t: string) => HELPED.test(t.split(/\s+/).slice(0, 3).join(" ")) || /\b(with (the|a|my) (team|colleagues?|teammates?|classmates?)|as part of (a|the) (team|group)|help(ed|ing) (the|my|a|our))\b/i.test(t);
/** "Reconciled" already proves "reconciliation". */
const saidBefore = (words: string, mine: Set<string>) => wordsOf(words).every((w) => mine.has(stem(w.low)));
/** Audiences and results that a writer likes to add. Each has to be in the person's own line. */
const EXTRAS = /\b(managers?|management|executives?|leadership|stakeholders?|clients?|customers?|investors?|regulators?|revenue|profits?|sales|savings?|costs?|efficien\w*|productiv\w*|accura\w*|satisfaction|engagement|growth|retention|complian\w*|risks?|decision\w*|strateg\w*|insights?|cross-functional|production|enterprise|real-?time|scalab\w*|optimi[sz]\w*|increas\w*|reduc\w*|improv\w*|boost\w*|enhanc\w*|streamlin\w*|accelerat\w*|award\w*|global\w*|international\w*|successfully|significant\w*|seamless\w*|robust|cutting-edge|comprehensive|actionable|data-driven)\b/gi;
const SMALL = new Set("the and for with from into onto over under their this that than each per via using across within between about while when where which who whose more most other such also both".split(" "));

export interface LineCheck {
  ok: boolean;
  why?: string;
}
const no = (why: string): LineCheck => ({ ok: false, why });

/**
 * Is this rewrite still the same fact? `source` is the person's own bullet, `header` the role it belongs to,
 * `note` a true detail they just typed in about this line.
 */
export function checkLine(source: string, text: string, header = "", note = ""): LineCheck {
  const n = words(text);
  if (n < 3) return no("too short");
  if (n > Math.max(24, (words(source) + words(note)) * 1.5 + 5) || n > 38) return no("too long");
  if (/[\n—*#|]/.test(text) || /\b(I|my|me|we|our)\b/.test(text.replace(/\bI{2,}\b/g, "")) !== /\b(I|my|me|we|our)\b/.test(source)) return no("format");

  const had = numbers(source);
  const has = numbers(text);
  const noted = numbers(note);
  if (has.some((x) => !had.includes(x) && !noted.includes(x))) return no("new number");
  if (had.some((x) => !has.includes(x))) return no("lost a number");

  const own = `${source} ${header} ${note}`;
  const proven = new Set(findSkills(own).flatMap((f) => provenBy(f.skill).map((s) => s.name)));
  const mine = stems(own);
  const added = findSkills(text).find((f) => !proven.has(f.skill.name) && !own.toLowerCase().includes(f.text.toLowerCase()) && !saidBefore(f.text, mine));
  if (added) return no(`new skill: ${added.text}`);
  const kept = new Set(findSkills(text).flatMap((f) => provenBy(f.skill).map((s) => s.name)));
  const lost = findSkills(source).find((f) => f.skill.kind === "tool" && !kept.has(f.skill.name));
  if (lost) return no(`lost ${lost.text}`);

  for (const w of text.match(CHARGE) ?? []) if (!mine.has(stem(w.toLowerCase())) && !sameVerb(w, own)) return no(`bigger role: ${w}`);
  if (wasShared(source) && !(note.match(CHARGE) ?? []).length && !HELPED.test(text)) return no("hides that it was shared work");
  for (const w of text.match(EXTRAS) ?? []) if (!mine.has(stem(w.toLowerCase())) && !own.toLowerCase().includes(w.toLowerCase())) return no(`new claim: ${w}`);

  // Names: every capitalized word after the first has to be in the person's own line.
  // Other names for a tool that is there are fine: "MS Excel" may become "Microsoft Excel".
  const lower = `${own} ${Array.from(proven).map((p) => `${p} ${skillByName(p)?.names.join(" ") ?? ""}`).join(" ")}`.toLowerCase();
  for (const m of Array.from(text.matchAll(/(?<=\s)[A-Z][\w&+.#-]*/g))) {
    const w = m[0].replace(/[.,;:]+$/, "").toLowerCase();
    if (!lower.includes(w)) return no(`new name: ${m[0]}`);
  }
  // Plain rewording changes some words. When half are new, it is a different story.
  const content = Array.from(new Set(wordsOf(text).map((w) => w.low))).filter((w) => w.length > 3 && !SMALL.has(w) && !anyVerb(w));
  const fresh = content.filter((w) => !mine.has(stem(w)));
  if (fresh.length > Math.max(2, content.length * 0.45)) return no("says too much that is new");
  return { ok: true };
}

/** "Led" and "leading" are the same claim. */
function sameVerb(w: string, own: string): boolean {
  const v = anyVerb(w);
  return Boolean(v) && wordsOf(own).some((x) => anyVerb(x.low) === v);
}

/** Is this summary true to the whole CV? */
export function checkSummary(cvText: string, text: string, job: { title: string; company: string; missing: string[]; titles: string[] }): LineCheck {
  const n = words(text);
  if (n < 20) return no("too short");
  if (n > 90) return no("too long");
  if (/[\n—*#]/.test(text) || /\b(I|my|me|we|our|he|she|his|her)\b/i.test(text)) return no("format");
  const facts = numbers(cvText);
  if (numbers(text).some((x) => !facts.includes(x))) return no("new number");
  const flat = cvText.toLowerCase();
  const years = text.match(/\b(one|two|three|four|five|six|seven|eight|nine|ten|\d+)\+?\s+years?\b/i);
  if (years && !flat.includes(years[0].toLowerCase())) return no("years the CV doesn't state");

  const known = new Set(findSkills(cvText).flatMap((f) => provenBy(f.skill).map((s) => s.name)));
  const goal = `${job.title} ${job.company}`.toLowerCase();
  const mine = stems(cvText);
  const added = findSkills(text).find((f) => f.skill.kind !== "soft" && !known.has(f.skill.name) && !flat.includes(f.text.toLowerCase()) && !goal.includes(f.text.toLowerCase()) && !saidBefore(f.text, mine));
  if (added) return no(`new skill: ${added.text}`);
  const borrowed = borrowedTerms(cvText, text, job.missing.filter((m) => !goal.includes(m.toLowerCase())))[0];
  if (borrowed) return no(`from the job, not the CV: ${borrowed}`);
  if (/\b(expert|extensive|proven track record|seasoned|highly experienced|world-class|exceptional|senior)\b/i.test(text)) {
    const w = text.match(/\b(expert|extensive|proven track record|seasoned|highly experienced|world-class|exceptional|senior)\b/i)![0].toLowerCase();
    if (!flat.includes(w)) return no(`too strong: ${w}`);
  }
  for (const w of text.match(CHARGE) ?? []) if (!sameVerb(w, cvText) && !flat.includes(w.toLowerCase())) return no(`bigger role: ${w}`);
  const title = job.title.toLowerCase().trim();
  const body = text.split(/(?<=[.!?])\s+/).slice(0, -1).join(" ").toLowerCase();
  if (title && body.includes(title) && !flat.includes(title)) return no("claims the job's title");
  const mini = `Name\nx@x.x\n\nSUMMARY\n${text}\n\nEXPERIENCE\n`;
  const who = identityProblems(cvText, mini, job.title, job.titles)[0];
  if (who) return no("claims the job's title");
  for (const m of Array.from(text.matchAll(/(?<=[a-z,] )[A-Z][\w&+.#-]*/g))) {
    const w = m[0].replace(/[.,;:]+$|'s$/g, "").toLowerCase();
    if (!flat.includes(w) && !goal.includes(w) && !Array.from(known).some((p) => p.toLowerCase().includes(w))) return no(`new name: ${m[0]}`);
  }
  return { ok: true };
}
