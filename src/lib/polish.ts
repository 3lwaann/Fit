// The AI half of tailoring: better wording for lines the built-in library has already chosen.
// It sees only those lines, not the whole CV. For each line it writes a few versions. Every version is checked
// against its own source (lineGuard.ts) and the writing rules (writing.ts), and the best true one is used.
// Lines with no usable version go back once with the reason. What still fails is simply not used.

import { Type, type Schema } from "@google/genai";
import { callStructured, mergeUsage } from "./llm";
import { checkLine, checkSummary } from "./lineGuard";
import { noEmDash, withMandate } from "./mandate";
import { claimableTitles, unbackedRoleWords } from "./identity";
import { lineStyleProblem, opener, prefsNote, rateLine, styleProblems, type AiPrefs } from "./writing";
import type { UsageInfo } from "./types";

export interface PolishRequest {
  resumeText: string;
  jobTitle: string;
  company: string;
  /** What the job asks for, most important first. */
  asks: string[];
  /** Job skills the CV really has, and ones it doesn't. */
  have: string[];
  missing: string[];
  /** The summary built from the CV's facts. */
  summary: string;
  lines: { id: string; text: string; where: string; answers?: string | null }[];
  prefs?: AiPrefs | null;
}
export interface PolishResult {
  /** Best first. */
  summaries: string[];
  bullets: Record<string, string>;
  /** Other versions of the same lines that also passed. */
  alts: Record<string, string[]>;
  /** How many AI lines passed the check, and how many were thrown away. */
  kept: number;
  dropped: number;
  usage: UsageInfo;
}
/** What the model sends. `text` is accepted too, for a single version. */
export interface PolishData {
  summaries?: string[];
  bullets?: { id: string; options?: string[]; text?: string }[];
}
interface Failed {
  id: string;
  text: string;
  why: string;
}

const SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    summaries: { type: Type.ARRAY, items: { type: Type.STRING } },
    bullets: {
      type: Type.ARRAY,
      items: { type: Type.OBJECT, properties: { id: { type: Type.STRING }, options: { type: Type.ARRAY, items: { type: Type.STRING } } }, required: ["id", "options"] },
    },
  },
  required: ["summaries", "bullets"],
};

const CHECKER = `EACH LINE STANDS ALONE. A checker compares every version you return with its own source line and deletes it if:
- a number is added, changed or lost, or a tool in the source is dropped
- a tool, skill, method or name appears that its source line or role does not have, even if another line has it
- "helped", "assisted" or "supported" turns into doing it alone. Say "Supported", "Contributed to" or "Worked with the team to"
- it claims a bigger role (led, managed, owned, launched) that the source does not state
- it adds a result or audience the source does not state (managers, clients, accuracy, efficiency, revenue, insights)
- more than half of its words are new`;

const RULES = `You improve the wording of single resume lines that were already chosen for a job.

${CHECKER}

BULLETS: return 2 different versions of each line in "options", best first.
- Version 1 opens with the action. Version 2 puts the part this job cares about earlier, or is shorter.
- Past tense for past roles and present tense for a role marked "current". No full stop at the end.
- If a line can't be made better, return it unchanged as the only option.

SUMMARIES: write 3 different ones, 3 sentences and 40 to 70 words each, with no "I", "he" or "she".
1. Who they are, using one of their own titles. 2. What they have really done, with their real tools and numbers.
3. What they want to do next. Only this sentence may name the target job.
Never state years of experience unless the resume does.
The second summary opens with their strongest result. The third is the shortest and plainest.`;

const tidy = (t: unknown) => noEmDash(String(t ?? "")).replace(/\s+/g, " ").replace(/^["'\-•\s]+|["'\s]+$/g, "").trim();
const lineOf = (t: unknown) => tidy(t).replace(/[.;]+$/, "");

/** Everything the model needs to know about the job and the person, shared by both passes. */
function brief(r: PolishRequest): string[] {
  const titles = claimableTitles(r.resumeText);
  const never = unbackedRoleWords(r.jobTitle, r.resumeText);
  return [
    `Target job: ${r.jobTitle || "(not given)"}${r.company ? ` at ${r.company}` : ""}`,
    r.asks.length ? `The job asks for:\n${r.asks.slice(0, 14).map((a) => `- ${a}`).join("\n")}` : "",
    r.have.length ? `Skills the job wants that this person has: ${r.have.slice(0, 20).join(", ")}` : "",
    r.missing.length ? `They do NOT have these. Never mention them: ${r.missing.slice(0, 20).join(", ")}` : "",
    titles.length ? `Titles they can use for themselves: ${titles.slice(0, 6).join("; ")}` : "",
    never.length ? `They have never been a ${never.join("/")}. Name "${r.jobTitle}" only as the goal in the last summary sentence.` : "",
    prefsNote(r.prefs),
  ].filter(Boolean);
}

export async function polish(r: PolishRequest): Promise<PolishResult> {
  const started = Date.now();
  const lines = r.lines.slice(0, 26);
  const facts = `Full resume, for the summaries only:\n"""\n${r.resumeText.slice(0, 14_000)}\n"""`;
  const first = await callStructured<PolishData>({
    system: withMandate("lines", RULES),
    user: [
      ...brief(r),
      `A true summary to improve on:\n${r.summary}`,
      `Lines to improve (id | role | line | what it answers):\n${lines.map((l) => `${l.id} | ${l.where} | ${l.text}${l.answers ? ` | ${l.answers}` : ""}`).join("\n")}`,
      facts,
    ].join("\n\n"),
    responseSchema: SCHEMA,
    maxTokens: 6000,
    think: true,
  });
  const one = checkPolish(r, first.data);

  // A second try for what failed, with the reason. The CV is complete without it, so it never waits or breaks anything.
  const redo = one.failed.filter((f) => f.id !== "summary" || !one.summaries.length);
  if (!redo.length || Date.now() - started > 25_000) return result(one, first.usage);
  try {
    const src = new Map(lines.map((l) => [l.id, l]));
    const bad = redo.filter((f) => f.id !== "summary");
    const second = await callStructured<PolishData>({
      system: withMandate("lines", RULES),
      user: [
        ...brief(r),
        bad.length ? `These lines were rejected. Write 2 new versions of each that fix the reason. Stay close to the source line:\n${bad.map((f) => `${f.id} | ${src.get(f.id)!.where} | source: ${src.get(f.id)!.text} | rejected: ${f.text} | reason: ${f.why}`).join("\n")}` : `Return an empty "bullets" list.`,
        one.summaries.length
          ? `Return an empty "summaries" list.`
          : `Every summary was rejected: ${redo.filter((f) => f.id === "summary").map((f) => f.why).join("; ") || "none came back"}. Write 3 new ones that stay close to this true one:\n${r.summary}\n\n${facts}`,
      ].join("\n\n"),
      responseSchema: SCHEMA,
      maxTokens: 3500,
      quick: true,
    });
    const two = checkPolish(r, second.data, Object.values(one.bullets).map(opener));
    const fixed = new Set(Object.keys(two.bullets));
    return result(
      {
        summaries: one.summaries.length ? one.summaries : two.summaries,
        bullets: { ...two.bullets, ...one.bullets },
        alts: { ...two.alts, ...one.alts },
        failed: one.failed.filter((f) => (f.id === "summary" ? !two.summaries.length : !fixed.has(f.id))),
      },
      mergeUsage([first.usage, second.usage]),
    );
  } catch {
    return result(one, first.usage);
  }
}

type Checked = Pick<PolishResult, "summaries" | "bullets" | "alts"> & { failed: Failed[] };
const result = (c: Checked, usage: UsageInfo): PolishResult => ({
  summaries: c.summaries,
  bullets: c.bullets,
  alts: c.alts,
  kept: Object.keys(c.bullets).length + c.summaries.length,
  dropped: c.failed.length,
  usage,
});

/** Keeps only the AI lines that are still true and follow the writing rules, best version first. */
export function checkPolish(r: PolishRequest, data: PolishData, used: string[] = []): Checked & { kept: number; dropped: number } {
  const byId = new Map(r.lines.map((l) => [l.id, l]));
  const bullets: Record<string, string> = {};
  const alts: Record<string, string[]> = {};
  const failed: Failed[] = [];
  const openers = [...used];
  for (const b of data.bullets ?? []) {
    const src = b && byId.get(b.id);
    if (!src || bullets[src.id]) continue;
    const { good, bad } = goodVersions([...(b.options ?? []), ...(b.text ? [b.text] : [])], { ...src, prefs: r.prefs, terms: r.have, used: openers });
    if (good.length) {
      bullets[src.id] = good[0];
      if (good.length > 1) alts[src.id] = good.slice(1);
      openers.push(opener(good[0]));
    } else if (bad) failed.push({ id: src.id, ...bad });
  }
  const job = { title: r.jobTitle, company: r.company, missing: r.missing, titles: claimableTitles(r.resumeText) };
  const summaries: string[] = [];
  for (const s of (data.summaries ?? []).slice(0, 4)) {
    const text = tidy(s).replace(/^(professional )?summary:?\s*/i, "");
    const why = checkSummary(r.resumeText, text, job).why ?? styleProblems(text, `${r.resumeText} ${r.jobTitle} ${r.company}`, r.prefs)[0];
    if (why) failed.push({ id: "summary", text, why });
    else if (!summaries.includes(text)) summaries.push(text);
  }
  // The one that shows the most of what this job wants goes first.
  const shows = (t: string) => r.have.filter((h) => t.toLowerCase().includes(h.toLowerCase())).length + (/\d/.test(t) ? 1 : 0);
  summaries.sort((a, b) => shows(b) - shows(a));
  return { summaries, bullets, alts, failed, kept: Object.keys(bullets).length + summaries.length, dropped: failed.length };
}

interface Version {
  text: string;
  where: string;
  answers?: string | null;
  note?: string;
  prefs?: AiPrefs | null;
  terms?: string[];
  used?: string[];
}
/** The versions of one line that are true and well written, best first, and why the first bad one failed. */
export function goodVersions(options: unknown[], src: Version): { good: string[]; bad: { text: string; why: string } | null } {
  const good: string[] = [];
  let bad: { text: string; why: string } | null = null;
  for (const o of options.slice(0, 5)) {
    const text = lineOf(o);
    if (!text) continue;
    const why = checkLine(src.text, text, src.where, src.note).why ?? lineStyleProblem(text, `${src.text} ${src.note ?? ""}`, src.prefs);
    if (why) bad ??= { text, why };
    else if (!good.some((g) => g.toLowerCase() === text.toLowerCase())) good.push(text);
  }
  const rate = new Map(good.map((g) => [g, rateLine(g, { answers: src.answers, terms: src.terms, tone: src.prefs?.tone, used: src.used })]));
  good.sort((a, b) => rate.get(b)! - rate.get(a)!);
  return { good, bad };
}

// ─── One line, on request ───────────────────────────────────────────────────

export type LineHow = "shorter" | "stronger" | "job" | "note";
export interface LineRequest {
  /** The person's own line, the only source of facts. */
  text: string;
  /** What is on the CV now. */
  now: string;
  where: string;
  jobTitle: string;
  answers?: string | null;
  asks: string[];
  how: LineHow;
  /** A true detail to add, or a wish, typed by the person. */
  note: string;
  prefs?: AiPrefs | null;
}

const HOW: Record<LineHow, string> = {
  shorter: "Make it shorter. Keep every number and tool.",
  stronger: "Make it stronger: the most exact true verb first, the result or number early, no spare words. Claim nothing more.",
  job: "Bring it closer to this job: open with the part this job cares about and use the job's word where it means the same thing.",
  note: "Do what the person asks below, or work in the detail they give.",
};

const LINE_SCHEMA: Schema = { type: Type.OBJECT, properties: { options: { type: Type.ARRAY, items: { type: Type.STRING } } }, required: ["options"] };

/** Up to three checked versions of one line. Empty when none of them were true to it. */
export async function rewriteLine(r: LineRequest): Promise<{ options: string[]; why: string | null; usage: UsageInfo }> {
  const { data, usage } = await callStructured<{ options?: string[] }>({
    system: withMandate("lines", `You rewrite one resume line. Return 4 clearly different versions in "options", best first.\n\n${CHECKER}\n\nThe person's own note counts as part of the source. No full stop at the end.`),
    user: [
      `Target job: ${r.jobTitle || "(not given)"}`,
      r.asks.length && `The job asks for:\n${r.asks.slice(0, 10).map((a) => `- ${a}`).join("\n")}`,
      prefsNote(r.prefs),
      `Role: ${r.where}\nSource line: ${r.text}\nOn the CV now: ${r.now}${r.answers ? `\nIt answers: ${r.answers}` : ""}`,
      r.note.trim() && `Note from the person about this line: ${r.note.trim()}`,
      `What to do: ${HOW[r.how]}`,
    ].filter(Boolean).join("\n\n"),
    responseSchema: LINE_SCHEMA,
    maxTokens: 1200,
    quick: true,
  });
  const { good, bad } = goodVersions(data.options ?? [], { ...r, terms: r.asks });
  if (r.how === "shorter") good.sort((a, b) => a.length - b.length);
  return { options: good.filter((g) => g !== r.now).slice(0, 3), why: good.length ? null : (bad?.why ?? null), usage };
}
