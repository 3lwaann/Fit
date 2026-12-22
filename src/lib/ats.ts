// ─── ATS check ──────────────────────────────────────────────────────────────
// Estimates how an applicant tracking system (ATS) would read the resume for this
// job. Runs in code (no AI call), so it is free and gives the same result every time.
//   score = 70% keyword match + 30% format checks

import { postLines } from "./jobPost";
import { findSkills } from "./library/skills";
import { NOUNY, verbFromBase } from "./library/verbs";

export interface AtsCheck {
  label: string;
  ok: boolean;
  tip: string;
}

export interface AtsResult {
  score: number;
  keywordScore: number;
  matched: string[];
  missing: string[];
  checks: AtsCheck[];
}

const STOPWORDS = new Set(
  `a about above across after again against all also am an and any are as at be because been before being below between both but by can could did do does doing down during each either etc few for from further had has have having he her here hers him his how i if in into is it its itself just may me might more most must my no nor not now of off on once only or other our ours out over own per same she should so some such than that the their theirs them then there these they this those through to too under until up upon us very via was we were what when where which while who whom why will with within without would you your yours
  ability able about across apply applicant applicants application candidate candidates company day days etc excellent experience experienced good great high highly ideal including job jobs join key knowledge looking make new nice offer opportunity plus position preferred related required requirement requirements responsibilities responsibility role roles skill skills strong successful team teams us using well work working year years based within across ensure provide support level degree similar relevant various multiple must-have must have will`.split(
    /\s+/,
  ),
);

function words(text: string): string[] {
  return (text.toLowerCase().match(/[a-z][a-z0-9+#.&/-]*[a-z0-9+#]|[a-z]/g) ?? []).map((w) =>
    w.replace(/[./-]+$/, ""),
  );
}

const FLUFF = new Set(
  "keep hiring seeking leading leader passion passionate innovation innovative dynamic advantage bonus asset minimum duties duty key tasks day-to-day representative bachelor bachelors degree graduate fluent native plus equivalent proven motivated self-motivated fast-paced environment opportunities growth please send email cv resume apply salary benefits insurance allowance".split(" "),
);
const isKeyword = (w: string) => w.length > 1 && !STOPWORDS.has(w) && !FLUFF.has(w) && !/^\d+$/.test(w);
/** "Gather", "build", "answer": what you do with a skill, not a word a filter searches for. */
const isPlainVerb = (w: string) => Boolean(verbFromBase(w)) && !NOUNY.has(w);

/** The words a filter would look for: the post's tools and skills first, then its most used words and phrases. */
export function extractKeywords(post: string, limit = 20): string[] {
  // Benefits and "about us" say nothing about the candidate.
  const jd = postLines(post).filter((l) => l.part !== "skip").map((l) => l.text).join("\n") || post;
  const ws = words(jd);
  const counts = new Map<string, number>();
  const add = (k: string, n: number) => counts.set(k, (counts.get(k) ?? 0) + n);
  ws.forEach((w, i) => {
    if (!isKeyword(w)) return;
    if (!isPlainVerb(w)) add(w, 1);
    const next = ws[i + 1];
    if (next && isKeyword(next)) add(`${w} ${next}`, 1.5);
  });
  const skills = new Set<string>();
  for (const f of findSkills(jd)) {
    if (f.skill.kind === "soft") continue;
    const k = words(f.text).join(" ").replace(/ skills?$/, "");
    if (!k) continue;
    skills.add(k);
    add(k, 2);
  }
  const ranked = Array.from(counts.entries())
    // A phrase counts only if it appears at least twice.
    .filter(([k, n]) => !k.includes(" ") || n >= 3 || skills.has(k))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const out: string[] = [];
  for (const [k] of ranked) {
    if (out.length >= limit) break;
    // Skip a word already covered by a chosen phrase, and vice versa.
    if (out.some((o) => o.split(" ").includes(k) || k.split(" ").includes(o))) continue;
    out.push(k);
  }
  return out;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function containsTerm(text: string, term: string): boolean {
  // "Month-end" and "month end" are the same words.
  return new RegExp(`(^|[^a-z0-9])${escape(term).replace(/-| /g, "[- ]")}s?($|[^a-z0-9])`, "i").test(text);
}

export function atsScore(resume: string, jd: string): AtsResult {
  const text = resume.toLowerCase().replace(/\s+/g, " ");
  const keywords = extractKeywords(jd);
  const matched = keywords.filter((k) => containsTerm(text, k));
  const missing = keywords.filter((k) => !matched.includes(k));
  const keywordScore = keywords.length ? Math.round((matched.length / keywords.length) * 100) : 0;

  const wordCount = words(resume).length;
  const has = (re: RegExp) => re.test(resume);
  const checks: AtsCheck[] = [
    { label: "Email address", ok: has(/[\w.+-]+@[\w-]+\.[\w.]+/), tip: "Add your email at the top." },
    { label: "Phone number", ok: has(/\+?\d[\d\s().-]{7,}\d/), tip: "Add a phone number at the top." },
    {
      label: "Experience section",
      ok: has(/^\s*(work |professional )?experience|employment|work history/im),
      tip: 'Use a clear heading like "Experience".',
    },
    { label: "Education section", ok: has(/^\s*education/im), tip: 'Use a clear heading like "Education".' },
    { label: "Skills section", ok: has(/^\s*([a-z]+ ){0,2}skills\b/im), tip: 'Add a "Skills" section with your tools.' },
    {
      label: "Length (300 to 1,000 words)",
      ok: wordCount >= 300 && wordCount <= 1000,
      tip: wordCount < 300 ? `Only ${wordCount} words. Add more detail.` : `${wordCount} words. Try to cut it down.`,
    },
  ];
  const formatScore = (checks.filter((c) => c.ok).length / checks.length) * 100;
  const score = Math.round(keywordScore * 0.7 + formatScore * 0.3);

  return { score, keywordScore, matched, missing, checks };
}
