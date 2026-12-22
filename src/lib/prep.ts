// Interview prep for one checked job. Built from the job's own requirements, the proof the check found on
// the CV, and the question library. No AI, and nothing about the person is made up.

import { claimableTitles } from "./identity";
import { COMMON, COMMON_BACK, QUESTIONS } from "./library/questions";
import { findSkills, matchSkill } from "./library/skills";
import { NOUNY, verbFromBase, verbFromIng } from "./library/verbs";
import { parseCv, readJob } from "./tailor";
import type { AnalysisReport } from "./types";

export interface PrepQuestion {
  id: string;
  kind: "job" | "work" | "common";
  text: string;
  /** What the job post says, when the question comes from it. */
  ask?: string;
  must?: boolean;
  /** How well the CV answers it. */
  state?: "shown" | "close" | "none";
  /** The person's own line, and the role or project it comes from. */
  proof?: { line: string; where: string };
  /** How to build the answer. */
  tip: string;
}

export interface Prep {
  family: string;
  /** Points for "Tell me about yourself", in order. */
  intro: { label: string; text: string }[];
  questions: PrepQuestion[];
  /** Lines with numbers in them: these get asked about. */
  numbers: { line: string; where: string; numbers: string[] }[];
  back: string[];
}

export interface PrepNotes {
  /** The person's own notes per question id. */
  notes: Record<string, string>;
  ready: string[];
}

const idOf = (t: string) => {
  let h = 5381;
  for (const c of t.toLowerCase()) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0;
  return h.toString(36);
};
const lowerFirst = (t: string) => (/^[A-Z][a-z]/.test(t) && !/^\S*[/A-Z]\S*[A-Z]/.test(t) && !findSkills(t).some((f) => t.startsWith(f.text) && f.skill.kind === "tool") ? t[0].toLowerCase() + t.slice(1) : t);

/** "Strong knowledge of SQL (required)" → "SQL" */
function core(text: string): string {
  let t = text.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").replace(/[.;:,\s]+$/, "").trim();
  t = t.replace(/^(?:at least |minimum (?:of )?|min\.? )?\d+\s*(?:\+|-\s*\d+|to \d+)?\s*(?:years?|yrs?)(?:['’]s?)?(?: of)?\s*/i, "");
  for (let i = 0; i < 4; i++) {
    t = t
      .replace(/^(?:you |candidates? )?(?:must|should) (?:have|be)\s+/i, "")
      .replace(/^(?:strong|excellent|good|solid|proven|deep|basic|advanced|great|outstanding|relevant|prior|previous|hands-on|practical|demonstrated|professional|working)\s+/i, "")
      .replace(/^(?:experience|knowledge|understanding|familiarity|proficiency|expertise|command|background|track record|skills?)\s+(?:of|in|with|using|on)\s+/i, "")
      .replace(/^(?:experienced|proficient|skilled|familiar|fluent|comfortable)\s+(?:in|with|at)\s+/i, "")
      .replace(/^(?:the )?ability to\s+/i, "")
      .replace(/^(?:able|willing) to\s+/i, "")
      .replace(/\s+(?:is|are) (?:required|preferred|a plus|an advantage|needed|essential)$/i, "")
      .replace(/\s+(?:skills?|experience|knowledge|proficiency)$/i, "")
      .trim();
  }
  return t || text.trim();
}

/** Verbs that are common in job posts but never start a good CV line, so the verb library leaves them out. */
const ALSO_VERBS = /^(work|travel|think|learn|communicate|collaborate|multitask|adapt|meet|keep|understand|follow|take|interact|liaise|act|thrive|stay|help|speak|write|use|perform|identify|contribute)$/i;
/** Traits that can stand after "your". "Team player" and "self-motivated" can't. */
const TRAIT_NOUN = /(communication|attention to detail|teamwork|solving|management|leadership|thinking|creativity|adaptability|flexibility|service|negotiation|judge?ment|initiative|planning|curiosity|patience|collaboration|organi[sz]ation|presentation|interpersonal skills|(?:analytical|organi[sz]ational|people|social|writing) skills)$/i;

/** A question an interviewer would ask about one requirement. */
export function questionFor(requirement: string, soft = false): string {
  const t = core(requirement);
  const first = t.split(/[\s/]/)[0];
  if (t.split(" ").length > 14) return `The job asks for this: "${t}". What have you done that shows it?`;
  const skill = matchSkill(t);
  const talk = findSkills(t).filter((f) => f.skill.kind === "language");
  if (talk.length && talk.map((f) => f.text).join(" ").length > t.length * 0.4) return `Can we do part of this interview in ${(talk.find((f) => f.skill.name !== "English") ?? talk[0]).skill.name}?`;
  const asVerb = ALSO_VERBS.test(first) ? t.includes(" ") && !/^(work|help|use) (experience|ethic|desk|cases?)\b/i.test(t) : verbFromBase(first) && !(NOUNY.has(first.toLowerCase()) && t.split(" ").length < 3);
  if (asVerb) return `Tell me about a time you had to ${lowerFirst(t)}.`;
  if (soft || skill?.kind === "soft") {
    const trait = /\bskills\b/i.test(requirement) && !/skills$/i.test(t) ? `${t} skills` : t;
    return TRAIT_NOUN.test(trait) || TRAIT_NOUN.test(t) ? `Tell me about a time your ${lowerFirst(trait)} made a difference.` : `The post says "${requirement.replace(/[.\s]+$/, "")}". When did you show that?`;
  }
  if (skill?.kind === "tool") return `What have you used ${t} for? Give me one example.`;
  if (verbFromIng(first) && t.includes(" ")) return `Tell me about your experience ${lowerFirst(t)}.`;
  return `Tell me about your experience ${/^(a|an|the) /i.test(t) ? "in" : "with"} ${lowerFirst(t)}.`;
}

/** Numbers that say something about the work, not years or phone numbers. */
const numbersIn = (line: string) => (line.match(/[$£€]?\d[\d,.]*\d?\s?(?:%|\+|k\b|m\b|million|billion|x\b)?/gi) ?? []).map((n) => n.trim().replace(/[.,]$/, "")).filter((n) => !/^(19|20)\d\d$/.test(n));

const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function buildPrep(input: { resume: string; report: AnalysisReport; title: string; company: string; jdText: string }): Prep {
  const { resume, report, title, company, jdText } = input;
  const cv = parseCv(resume);
  const lines = cv.sections
    .filter((s) => s.kind !== "summary" && s.kind !== "skills")
    .flatMap((s) =>
      s.entries.flatMap((e) => {
        const [role, org] = e.header.split(/\s*[|,]\s*/);
        const where = s.kind === "experience" && org ? `${role}, ${org}` : role;
        return e.bullets.map((b) => ({ line: b.text, where, key: norm(b.text) }));
      }),
    );
  const find = (quote: string) => {
    const q = norm(quote);
    return q.length < 8 ? undefined : lines.find((l) => l.key.includes(q) || (l.key.length > 15 && q.includes(l.key)));
  };

  // ── Questions from the job's own list, must-haves and open points first ──
  const questions: PrepQuestion[] = [];
  const seen = new Set<string>();
  const add = (q: Omit<PrepQuestion, "id">) => {
    const id = idOf(q.text);
    if (seen.has(id)) return;
    seen.add(id);
    questions.push({ id, ...q });
  };
  const order = { none: 1, partial: 0, strong: 2 } as const;
  const asked = report.matches
    .filter((m) => m.category !== "qualification" && !/\b(degree|bachelor|master'?s|diploma|visa|licen[cs]e|driving|nationality|years old)\b/i.test(m.requirement))
    .sort((a, b) => Number(b.type === "must_have") - Number(a.type === "must_have") || order[a.verdict] - order[b.verdict])
    .slice(0, 9);
  for (const m of asked) {
    // The first quote that is a real line of work beats a word from the skills list.
    const line = m.evidence.map(find).find(Boolean);
    const quote = m.evidence.find((e) => e.trim());
    const proof = m.verdict === "none" ? undefined : line ? { line: line.line, where: line.where } : quote ? { line: quote.trim(), where: "" } : undefined;
    const state = m.verdict === "none" || !proof ? "none" : m.verdict === "strong" ? "shown" : "close";
    add({
      kind: "job",
      text: questionFor(m.requirement, m.category === "soft_skill"),
      ask: m.requirement,
      must: m.type === "must_have",
      state,
      proof,
      tip:
        state === "none"
          ? "Your CV has nothing on this. If you've done it, tell that story. If not, say so in one sentence, then name the closest thing you've done and how you'd learn it."
          : state === "close"
            ? "This is the closest thing on your CV. Say what was similar and what was different. Don't make it bigger than it was."
            : numbersIn(proof!.line).length
              ? "Say what the situation was, what you did yourself, then finish with the number."
              : "Say what the situation was, what you did yourself, then what changed because of it.",
    });
  }
  for (const t of (report.subjectiveTraits ?? []).slice(0, 2))
    add({ kind: "job", text: questionFor(t, true), ask: t, tip: "Pick one short, real story. One minute is enough." });

  const { family } = readJob(title, company, jdText, report);
  const bank = QUESTIONS[family.id] ?? QUESTIONS.general;
  for (const q of bank.ask) add({ kind: "work", text: q, tip: "Think out loud and go step by step. They want to see how you work, not a perfect answer." });
  for (const q of COMMON)
    add({
      kind: "common",
      text: q === COMMON[0] && company ? `Why do you want to work at ${company}?` : q,
      tip: q === COMMON[0] ? "Name one real thing about the company and one thing in this job you want to do more of. Read their site first." : "Keep it to one story: what happened, what you did, what you learned.",
    });

  // ── "Tell me about yourself" ──
  const titles = claimableTitles(resume);
  const jobs = cv.sections.filter((s) => s.kind === "experience").flatMap((s) => s.entries);
  const best = Array.from(new Set(asked.filter((m) => m.verdict === "strong").flatMap((m) => m.evidence.map(find))))
    .filter((l): l is NonNullable<typeof l> => Boolean(l))
    .sort((a, b) => Number(numbersIn(b.line).length > 0) - Number(numbersIn(a.line).length > 0))
    .slice(0, 2);
  const roleAt = (h: string) => {
    const [role, org] = h.split(/\s*[|,]\s*/);
    return org ? `${role} at ${org}` : role;
  };
  const intro = [
    { label: "Who you are", text: [cv.titles[0] ?? titles[0], jobs[0] && `${jobs[0].current ? "now" : "last role"}: ${roleAt(jobs[0].header)}`].filter(Boolean).join(", ") },
    ...best.map((b, i) => ({ label: i ? "And one more" : "Your best proof", text: `${b.line} (${b.where})` })),
    { label: "Why this job", text: `You want to ${family.goal}${company ? `, and ${company} is a place to do that` : ""}. Add your own reason.` },
  ].filter((p) => p.text);

  const used = new Set(asked.flatMap((m) => m.evidence.map((e) => find(e)?.key)));
  const numbers = lines
    .map((l) => ({ line: l.line, where: l.where, numbers: numbersIn(l.line), on: used.has(l.key) }))
    .filter((l) => l.numbers.length)
    .sort((a, b) => Number(b.on) - Number(a.on))
    .slice(0, 5)
    .map(({ on: _on, ...l }) => l);

  return { family: family.name, intro, questions, numbers, back: [...bank.back, ...COMMON_BACK] };
}

/** Everything as plain text, for printing or a notes app. */
export function prepText(p: Prep, n: PrepNotes, title: string, company: string): string {
  const out = [`Interview prep: ${title || "job"}${company ? ` at ${company}` : ""}`, "", "TELL ME ABOUT YOURSELF", ...p.intro.map((i) => `- ${i.label}: ${i.text}`), "", "QUESTIONS"];
  for (const q of p.questions) {
    out.push(`- ${q.text}`);
    const own = n.notes[q.id]?.trim();
    if (own) out.push(...own.split("\n").map((l) => `    ${l}`));
    else if (q.proof) out.push(`    ${q.proof.line}${q.proof.where ? ` (${q.proof.where})` : ""}`);
  }
  if (p.numbers.length) out.push("", "NUMBERS TO KNOW BY HEART", ...p.numbers.map((x) => `- ${x.line} (${x.where})`));
  out.push("", "ASK THEM", ...p.back.map((b) => `- ${b}`));
  return out.join("\n");
}
