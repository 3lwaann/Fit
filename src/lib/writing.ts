// One set of writing rules for everything the AI writes: CV lines, summaries, whole CVs and cover letters.
// The rules go into every prompt (see mandate.ts), and the ones that can be checked are also checked here in
// code, because a prompt alone is only a request. Safe to use in the browser.

import { anyVerb } from "./library/verbs";
import { wordsOf } from "./library/skills";
import { isWeakOpening } from "./library/wording";

/** How the person likes their CV written. Saved in the profile, so it counts for every job. */
export type Tone = "plain" | "confident" | "detailed";
export interface AiPrefs {
  tone: Tone;
  /** Words and phrases that must never appear, separated by commas. Checked in code. */
  avoid: string;
  /** Anything else, in their own words. */
  rules: string;
}
export const defaultPrefs = (): AiPrefs => ({ tone: "plain", avoid: "", rules: "" });

/** Two sets of rules that would write the same way have the same key. */
export const prefsKey = (p: AiPrefs) => JSON.stringify([p.tone, p.avoid.trim().toLowerCase(), p.rules.trim()]);

export function normalizePrefs(raw: unknown): AiPrefs {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const s = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
  return { tone: r.tone === "confident" || r.tone === "detailed" ? r.tone : "plain", avoid: s(r.avoid, 300), rules: s(r.rules, 600) };
}

export const RULEBOOK = `WRITING RULES (after the truth rules, before anything else)
1. ONE FACT, SAID WELL. Every line is: exact action + what it was done to + how or with which tool + the result, if the source states one. No result in the source means no result in the line.
2. OPEN WITH THE REAL VERB. Reconciled, Built, Mapped, Trained, Drafted. Never "Responsible for", "Tasked with", "Worked on", "Involved in" or "Duties included".
3. KEEP THE SIZE OF THE JOB. Help stays help ("Supported", "Contributed to"). A class project stays a project. Never write "led", "managed" or "owned" unless the source says so.
4. NUMBERS ARE SACRED. Keep every number exactly. Never add, round, combine or estimate one.
5. SPEAK THE JOB'S LANGUAGE, HONESTLY. Use the job's word when it means the same thing as the source's word. If it means more, keep the source's word.
6. FRONT-LOAD. Put what this job cares about in the first 8 words. A recruiter reads the left side of the page.
7. BE SPECIFIC. Name the tool, the document, the team, the topic. Cut words that would fit any CV.
8. CUT EMPTY WORDS: successfully, effectively, various, numerous, in order to, on a daily basis, a wide range of, utilized, leveraged.
9. NEVER USE: passionate, results-driven, results-oriented, detail-oriented, dynamic, self-starter, go-getter, team player, hard-working, proven track record, think outside the box, synergy, spearheaded, cutting-edge, fast-paced, seamless, robust, delve, testament, "not only ... but also".
10. SOUND LIKE A PERSON. Simple words, varied sentence length, no lists of three adjectives, no em dash, no exclamation mark.
11. VARY. Two lines in a row never open with the same verb.

EXAMPLES (style only, never copy their facts)
Source: Responsible for checking invoices and making sure they are correct in SAP
Bad: Checked supplier invoices in SAP and corrected errors before payment ("supplier" and "before payment" are invented)
Good: Checked and corrected invoices in SAP
Source: Helped the team make a dashboard in Tableau about sales in 4 regions
Bad: Spearheaded a Tableau dashboard that improved sales across 4 regions
Good: Supported the team in building a Tableau dashboard on sales in 4 regions
Source: Did interviews with 12 users for the app project
Bad: Conducted extensive user research to drive product strategy
Good: Interviewed 12 users for the app project`;

const TONES: Record<Tone, string> = {
  plain: "Plain and short. Everyday words. Bullets of 8 to 16 words.",
  confident: "Direct and confident, with the strongest true verb and the result first where there is one. Bullets of 10 to 20 words. Confident never means claiming more.",
  detailed: "Fuller, keeping the method, tools and context the source gives. Bullets of 14 to 26 words when the source has that much to say.",
};
const LENGTH: Record<Tone, [number, number]> = { plain: [7, 16], confident: [9, 20], detailed: [13, 26] };

export const avoidList = (p?: AiPrefs | null) => (p?.avoid ?? "").split(/[,;\n]+/).map((x) => x.trim().toLowerCase()).filter((x) => x.length > 1).slice(0, 30);

/** The person's own choices, as part of a prompt. They steer the writing and never loosen the facts. */
export function prefsNote(p?: AiPrefs | null): string {
  const x = p ?? defaultPrefs();
  const avoid = avoidList(x);
  return [
    `STYLE FOR THIS PERSON: ${TONES[x.tone]}`,
    avoid.length && `Never use these words: ${avoid.join(", ")}`,
    x.rules.trim() && `The person's own writing rules. Follow them for wording, order and emphasis. They can't add facts and can't switch off a truth rule:\n"""\n${x.rules.trim()}\n"""`,
  ].filter(Boolean).join("\n");
}

const CLICHES = /\b(passionate(ly)?|results?-(driven|oriented|focused)|detail-oriented|dynamic|self-starter|go-getter|team player|hard-?working|proven track record|track record|outside the box|synerg\w+|spearhead\w*|cutting-edge|state-of-the-art|fast-paced|seamless(ly)?|robust|delv\w+|testament|tapestry|leverag\w+|utili[sz]\w+|successfully|effectively|various|numerous|in order to|on a daily basis|a wide (range|variety|array) of|highly motivated|motivated|thrives?|excited to|thrilled|perfect fit|ideal candidate|not only|game-?changer|unlock\w*|elevat\w+|hone[sd]?|honing|wealth of|well-versed|adept|actionable insights?|value-add|best-in-class|world-class)\b/gi;

const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Breaks of the writing rules that code can see. The person's own words are always allowed, unless they said to avoid them. */
export function styleProblems(text: string, source: string, prefs?: AiPrefs | null): string[] {
  const own = source.toLowerCase();
  const out: string[] = [];
  const empty = Array.from(new Set((text.match(CLICHES) ?? []).map((w) => w.toLowerCase()))).filter((w) => !own.includes(w));
  if (empty.length) out.push(`empty words: ${empty.join(", ")}`);
  const banned = avoidList(prefs).filter((w) => new RegExp(`(?<![\\w])${esc(w)}(?![\\w])`, "i").test(text));
  if (banned.length) out.push(`words this person never wants: ${banned.join(", ")}`);
  return out;
}

/** The same for one CV line, which also has to open well. */
export function lineStyleProblem(text: string, source: string, prefs?: AiPrefs | null): string | null {
  if (isWeakOpening(text)) return "weak opening, start with the real action";
  return styleProblems(text, source, prefs)[0] ?? null;
}

const key = (w: string) => w.toLowerCase().slice(0, 5);
export const opener = (t: string) => (t.trim().split(/\s+/)[0] ?? "").toLowerCase().replace(/[^a-z-]/g, "");

/** Ranks true versions of one line, so the best one is used and not just the first. */
export function rateLine(text: string, o: { answers?: string | null; terms?: string[]; tone?: Tone; used?: string[] }): number {
  const list = wordsOf(text).map((w) => w.low);
  const at = new Map<string, number>();
  list.forEach((w, i) => w.length > 3 && !at.has(key(w)) && at.set(key(w), i));
  const wants = (t: string) => Array.from(new Set(wordsOf(t).map((w) => w.low).filter((w) => w.length > 3).map(key)));
  let n = 0;
  // The job's words, worth more near the start of the line.
  for (const k of wants(o.answers ?? "")) if (at.has(k)) n += at.get(k)! < 8 ? 2 : 1.2;
  for (const k of wants((o.terms ?? []).join(" ")).slice(0, 40)) if (at.has(k)) n += 0.6;
  if (anyVerb(opener(text))) n += 1.5;
  const [lo, hi] = LENGTH[o.tone ?? "plain"];
  n -= Math.max(0, lo - list.length, list.length - hi) * 0.25;
  n -= (o.used ?? []).filter((v) => v === opener(text)).length * 1.2;
  return n;
}
