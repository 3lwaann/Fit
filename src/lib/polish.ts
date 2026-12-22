// The AI half of tailoring: better wording for lines the built-in library has already chosen.
// It sees only those lines, not the whole CV, so it is one short call. Every line that comes back is
// checked against its own source (lineGuard.ts), and a line that fails is simply not used.

import { Type, type Schema } from "@google/genai";
import { callStructured } from "./llm";
import { checkLine, checkSummary } from "./lineGuard";
import { noEmDash, withMandate } from "./mandate";
import { claimableTitles, unbackedRoleWords } from "./identity";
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
}
export interface PolishResult {
  summaries: string[];
  bullets: Record<string, string>;
  /** How many AI lines passed the check, and how many were thrown away. */
  kept: number;
  dropped: number;
  usage: UsageInfo;
}

const SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    summaries: { type: Type.ARRAY, items: { type: Type.STRING } },
    bullets: {
      type: Type.ARRAY,
      items: { type: Type.OBJECT, properties: { id: { type: Type.STRING }, text: { type: Type.STRING } }, required: ["id", "text"] },
    },
  },
  required: ["summaries", "bullets"],
};

const RULES = `You improve the wording of single resume lines that were already chosen for a job.

EACH LINE STANDS ALONE. A checker compares every line you return with its own source line and deletes it if:
- a number is added, changed or lost
- a tool, skill, method or name appears that its source line or role does not have, even if another line has it
- "helped", "assisted" or "supported" turns into doing it alone. Say "Supported", "Contributed to" or "Worked with the team to"
- it claims a bigger role (led, managed, owned, launched) that the source does not state
- it adds a result or audience the source does not state (managers, clients, accuracy, efficiency, revenue, insights)

BULLETS
- Start with the exact action, in the past tense for past roles and the present tense for a role marked "current".
- Use the job's word for something only when it means the same thing as the source's word.
- 8 to 24 words, plain and specific. No filler such as "successfully", "various" or "in order to". No full stop at the end.
- Vary the first words. If a line can't be made better, return it unchanged.

SUMMARIES: write 2 different ones, 3 sentences and 40 to 70 words each, with no "I", "he" or "she".
1. Who they are, using one of their own titles. 2. What they have really done, with their real tools and numbers.
3. What they want to do next. Only this sentence may name the target job.
Never state years of experience unless the resume does. No "passionate", "results-driven" or "proven track record".
The second summary should open with their strongest result.`;

export async function polish(r: PolishRequest): Promise<PolishResult> {
  const titles = claimableTitles(r.resumeText);
  const never = unbackedRoleWords(r.jobTitle, r.resumeText);
  const lines = r.lines.slice(0, 26);
  const user = [
    `Target job: ${r.jobTitle || "(not given)"}${r.company ? ` at ${r.company}` : ""}`,
    r.asks.length && `The job asks for:\n${r.asks.slice(0, 14).map((a) => `- ${a}`).join("\n")}`,
    r.have.length && `Skills the job wants that this person has: ${r.have.slice(0, 20).join(", ")}`,
    r.missing.length && `They do NOT have these. Never mention them: ${r.missing.slice(0, 20).join(", ")}`,
    titles.length && `Titles they can use for themselves: ${titles.slice(0, 6).join("; ")}`,
    never.length && `They have never been a ${never.join("/")}. Name "${r.jobTitle}" only as the goal in the last summary sentence.`,
    `A true summary to improve on:\n${r.summary}`,
    `Lines to improve (id | role | line | what it answers):\n${lines.map((l) => `${l.id} | ${l.where} | ${l.text}${l.answers ? ` | ${l.answers}` : ""}`).join("\n")}`,
    `Full resume, for the summaries only:\n"""\n${r.resumeText.slice(0, 14_000)}\n"""`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const { data, usage } = await callStructured<{ summaries?: string[]; bullets?: { id: string; text: string }[] }>({
    system: withMandate("lines", RULES),
    user,
    responseSchema: SCHEMA,
    maxTokens: 3500,
  });
  return { ...checkPolish(r, data), usage };
}

/** Keeps only the AI lines that are still true. */
export function checkPolish(r: PolishRequest, data: { summaries?: string[]; bullets?: { id: string; text: string }[] }): Omit<PolishResult, "usage"> {
  const tidy = (t: unknown) => noEmDash(String(t ?? "")).replace(/\s+/g, " ").replace(/^["'\-•\s]+|["'\s]+$/g, "").trim();
  const byId = new Map(r.lines.map((l) => [l.id, l]));
  const bullets: Record<string, string> = {};
  let dropped = 0;
  for (const b of data.bullets ?? []) {
    const src = byId.get(b?.id);
    if (!src) continue;
    const text = tidy(b.text).replace(/[.;]+$/, "");
    if (checkLine(src.text, text, src.where).ok) bullets[src.id] = text;
    else dropped++;
  }
  const job = { title: r.jobTitle, company: r.company, missing: r.missing, titles: claimableTitles(r.resumeText) };
  const summaries: string[] = [];
  for (const s of (data.summaries ?? []).slice(0, 3)) {
    const text = tidy(s).replace(/^(professional )?summary:?\s*/i, "");
    if (checkSummary(r.resumeText, text, job).ok) summaries.push(text);
    else dropped++;
  }
  return { summaries, bullets, kept: Object.keys(bullets).length + summaries.length, dropped };
}
