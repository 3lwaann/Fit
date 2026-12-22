// Rules that tidy a line without the AI: weak openings, padding and wordy phrases.
// Every rule keeps the meaning and the size of the claim. "Helped" never becomes "Led".

import { NOUNY, verbFromBase, verbFromIng } from "./verbs";

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
/** Only the first word of a line loses its capital, and never a name or an abbreviation. */
const low = (s: string) => (/^[A-Z][a-z]+\b/.test(s) && verbFromIng(s.split(/\s/)[0]) ? s[0].toLowerCase() + s.slice(1) : s);

/** "managing suppliers and tracking orders" → "managed suppliers and tracked orders". */
function pastFromIng(rest: string): string | null {
  const m = rest.match(/^([A-Za-z]+ing)\b(.*)$/s);
  const v = m && verbFromIng(m[1]);
  if (!m || !v) return null;
  // A list of "-ing" verbs moves to the past together.
  const tail = m[2].replace(/((?:,\s*(?:and\s+)?|\s+and\s+))([a-z]+ing)\b(?=\s+[a-z])/g, (all, sep: string, w: string) => {
    const x = verbFromIng(w);
    return x ? `${sep}${x.past}` : all;
  });
  return cap(v.past + tail);
}

type Opener = [RegExp, (rest: string) => string | null];
// The person owned this work: say what they did.
const did = (rest: string) => pastFromIng(low(rest));
// The person was one of several: keep that clear.
const shared = (rest: string) => {
  const r = low(rest);
  if (/^[a-z]+ing\b/.test(r) && verbFromIng(r.split(/\s/)[0])) return `Contributed to ${r}`;
  const v = verbFromBase(r.split(/\s/)[0]);
  if (v) return `Contributed to ${v.ing}${r.slice(r.split(/\s/)[0].length)}`;
  return null;
};

const supportedIn = (rest: string) => {
  const m = rest.match(/^((?:the|my|our|an?) (?:[a-z]+ ){1,3}?)(?:to )?([a-z]+)( .*)$/);
  const v = m && verbFromBase(m[2]);
  return m && v && !NOUNY.has(v.base) ? `Supported ${m[1]}in ${v.ing}${m[3]}` : `Supported ${rest}`;
};

const OPENERS: Opener[] = [
  [/^(?:was |were |been )?(?:mainly |solely |also |fully )?responsible for /i, (r) => did(r) ?? `Handled ${r}`],
  [/^(?:my )?(?:main |key |daily )?(?:responsibilities|duties|tasks|job) (?:included|include|involved|was|were)(?: to)?:? /i, (r) => did(r) ?? fromBase(r)],
  [/^(?:was |were )?(?:tasked|charged|entrusted) with /i, (r) => did(r) ?? `Handled ${r}`],
  [/^(?:was |were )?in charge of /i, (r) => did(r) ?? `Handled ${r}`],
  [/^(?:was |were )?(?:assigned|asked|required|expected|tasked) to /i, (r) => fromBase(r)],
  [/^(?:was |were )?able to /i, (r) => fromBase(r)],
  [/^(?:successfully |effectively |actively |proactively |efficiently )(?=[A-Za-z]+ed\b)/i, (r) => cap(r)],
  [/^(?:i |we )(?=[a-z]+(?:ed|t)\b)/i, (r) => cap(r)],
  [/^(?:i |we )(?:also |then )?(?=(?:built|led|ran|wrote|made|taught|sold|won|grew|met)\b)/i, (r) => cap(r)],
  [/^(?:helped|assisted) (?:to |in |with |on )?(?=[A-Za-z]+ing\b)/i, shared],
  // "Helped the team prepare budgets" → "Supported the team in preparing budgets".
  [/^(?:helped|assisted) (?=(?:the|my|our|a|an) )/i, supportedIn],
  [/^helped (?:to )?(?=[a-z]+\b)/i, (r) => shared(r) ?? `Supported ${r}`],
  [/^(?:assisted) (?:in|with|on) /i, (r) => `Supported ${r}`],
  [/^(?:was |were )?(?:involved in|part of|engaged in) (?=[A-Za-z]+ing\b)/i, shared],
  [/^(?:worked on|worked with the team on|worked in) (?=[A-Za-z]+ing\b)/i, shared],
  [/^made sure(?: that)? /i, (r) => `Ensured ${r}`],
  [/^(?:did|made|done) (?=(?:the |a |an |weekly |monthly |daily )?(?:[a-z]+ )?(?:reports?|presentations?|dashboards?|spreadsheets?|charts?|schedules?)\b)/i, (r) => `Produced ${r}`],
  [/^(?:did|conducted a|made a) research (?:on|about|into) /i, (r) => `Researched ${r}`],
  [/^(?:took care of|dealt with|looked after) /i, (r) => `Handled ${r}`],
  [/^(?:came up with) /i, (r) => `Created ${r}`],
  [/^(?:gave|did) (?=(?:a |the )?(?:[a-z]+ )?presentations?\b)/i, (r) => `Delivered ${r}`],
];

function fromBase(rest: string): string | null {
  const w = rest.split(/\s/)[0];
  const v = verbFromBase(w);
  return v ? cap(v.past + rest.slice(w.length)) : null;
}

/** Wordy phrases and the plain way to say the same thing. */
const PLAIN: [RegExp, string][] = [
  [/\bin order to\b/gi, "to"],
  [/\bso as to\b/gi, "to"],
  [/\bfor the purposes? of\b/gi, "for"],
  [/\bwith the (?:aim|goal|purpose|objective) of\b/gi, "for"],
  [/\bdue to the fact that\b/gi, "because"],
  [/\bin spite of the fact that\b/gi, "although"],
  [/\bat this point in time\b/gi, "now"],
  [/\bon a (daily|weekly|monthly|quarterly|yearly|regular) basis\b/gi, "$1"],
  [/\ba (?:large|great|high|significant) (?:number|amount) of\b/gi, "many"],
  [/\ba (?:wide |broad |diverse )?(?:variety|range|array) of (?:different )?/gi, "various "],
  [/\bvarious different\b/gi, "various"],
  [/\ba majority of\b/gi, "most"],
  [/\bin the event (?:that|of)\b/gi, "if"],
  [/\bhas the ability to\b/gi, "can"],
  [/\bas well as\b/gi, "and"],
  [/\bin addition to\b/gi, "and"],
  [/\bby means of\b/gi, "by"],
  [/\bwith regards? to\b/gi, "about"],
  [/\bin relation to\b/gi, "about"],
  [/\bpertaining to\b/gi, "about"],
  [/\bin terms of\b/gi, "in"],
  [/\bprior to\b/gi, "before"],
  [/\bsubsequent to\b/gi, "after"],
  [/\bend results?\b/gi, "results"],
  [/\bfinal outcomes?\b/gi, "outcome"],
  [/\bpast (?=experience|history)\b/gi, ""],
  [/\butili[sz]ed\b/gi, "used"],
  [/\butili[sz]ing\b/gi, "using"],
  [/\butili[sz]e\b/gi, "use"],
  [/\bleveraged\b/gi, "used"],
  [/\bleveraging\b/gi, "using"],
  [/\bleverage\b/gi, "use"],
  [/\bfacilitated the (?:process|execution) of\b/gi, "supported"],
  [/\bperformed (?:an? |the )?analysis (?:of|on)\b/gi, "analyzed"],
  [/\bconducted (?:an? |the )?analysis (?:of|on)\b/gi, "analyzed"],
  [/\bcarried out (?:an? |the )?analysis (?:of|on)\b/gi, "analyzed"],
  [/\bdid (?:an? |the )?analysis (?:of|on)\b/gi, "analyzed"],
  [/\bprovided support (?:to|for)\b/gi, "supported"],
  [/\bprovided assistance (?:to|for|with)\b/gi, "supported"],
  [/\bprovided training to\b/gi, "trained"],
  [/\bmade improvements to\b/gi, "improved"],
  [/\bmade changes to\b/gi, "changed"],
  [/\bmade a decision to\b/gi, "decided to"],
  [/\bcame to an agreement (?:on|with)\b/gi, "agreed with"],
  [/\bheld meetings with\b/gi, "met with"],
  [/\bgave support to\b/gi, "supported"],
  [/\btook part in\b/gi, "joined"],
  [/\bclosely (?=(?:worked|collaborated|working|collaborating) )/gi, ""],
  [/\b(worked|collaborated|working|collaborating) closely\b/gi, "$1"],
];

/** Words that sound big and say nothing. Removed wherever the line still reads well without them. */
const HOLLOW =
  /\b(?:very|really|highly|extremely|truly|successfully|effectively|seamlessly|passionately|cutting[- ]edge|state[- ]of[- ]the[- ]art|world[- ]class|best[- ]in[- ]class|next[- ]gen(?:eration)?|game[- ]changing|results?[- ]driven|results?[- ]oriented|synerg(?:y|istic)|innovative|holistic(?:ally)?|impactful|robust|meticulous(?:ly)?)\s+(?=[a-z])/gi;

const tidy = (s: string) =>
  s
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.;:])/g, "$1")
    .replace(/^[\s,;:-]+/, "")
    .trim();

/** Fix "a analysis" and "an report" left behind when a word goes. */
const articles = (s: string) =>
  s.replace(/\b([Aa])n? (?=[A-Za-z])/g, (m, a: string, i: number) => {
    const next = s.slice(i + m.length).match(/^[A-Za-z]+/)?.[0] ?? "";
    // Initials go by the sound of the first letter: "an ETL pipeline".
    if (/^[A-Z]{2,}/.test(next)) return `${a}${/^[AEFHILMNORSX]/.test(next) ? "n" : ""} `;
    if (/^(hour|honest|heir|uni|use|user|usual|euro|one)/i.test(next)) return m;
    return `${a}${/^[aeiou]/i.test(next) ? "n" : ""} `;
  });

/** Drops padding and wordy phrases. */
export function plainWords(line: string): string {
  let t = line.replace(/[\u2013\u2014]/g, "-");
  const before = t;
  for (const [re, to] of PLAIN) t = t.replace(re, (m, ...g) => {
    const out = to.replace("$1", typeof g[0] === "string" ? g[0] : "");
    return /^[A-Z]/.test(m) ? cap(out) : out;
  });
  t = t.replace(HOLLOW, "");
  if (t !== before) t = articles(t);
  return cap(tidy(t));
}

/** A strong, honest opening for a bullet, or the same line when no rule fits. */
export function strongOpening(line: string): string {
  const t = line.trim();
  for (const [re, fn] of OPENERS) {
    const m = t.match(re);
    if (!m) continue;
    const rest = t.slice(m[0].length);
    const out = rest ? fn(rest) : null;
    if (out) return cap(out);
  }
  return t;
}

/** Past roles in the past tense: "Prepare monthly reports" → "Prepared monthly reports". */
export function pastTense(line: string): string {
  const w = line.split(/\s/)[0];
  const v = verbFromBase(w);
  if (!v || NOUNY.has(v.base)) return line;
  // "Prepare reports and answer calls" moves together. When a later word could be a verb or a noun
  // ("and update files"), the line is left as it was rather than half changed.
  let unsure = false;
  const tail = line.slice(w.length).replace(/(,\s*(?:and\s+)?|\s+and\s+)([a-z]+)\b(?=\s+[a-z])/g, (all, sep: string, x: string) => {
    const y = verbFromBase(x);
    if (!y) return all;
    if (NOUNY.has(y.base)) unsure = true;
    return `${sep}${y.past}`;
  });
  return unsure ? line : cap(v.past + tail);
}

/** Openings that still tell the reader little. Shown as a hint, never changed silently. */
export const isWeakOpening = (line: string) =>
  /^(responsible|helped|assisted|worked|tasked|tried|learned|learnt|participated|involved|was|were|had|did|made|got|duties|handled)\b/i.test(line.trim());

/** The whole tidy-up for one bullet. `past` is true when the role has ended. */
export function cleanBullet(line: string, past: boolean): string {
  let t = line.trim().replace(/^[-*•◦▪]\s*/, "");
  if (!t) return "";
  t = strongOpening(t);
  t = plainWords(t);
  if (past) t = pastTense(t);
  // Bullets end without a full stop, unless there is more than one sentence.
  if (!/[.!?]\s+[A-Z]/.test(t)) t = t.replace(/[.;,]+$/, "");
  return t;
}
