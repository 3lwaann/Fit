import { Type, type Schema } from "@google/genai";
import { callStructured } from "./llm";
import { withMandate } from "./mandate";
import {
  computeScore,
  finalizeFit,
  deriveGaps,
  enforceEvidenceInvariant,
  buildOneLineRead,
} from "./scoring";
import { enforceEvidenceInResume } from "./evidence";
import { computeCeiling, buildVerdict } from "./verdict";
import { atsScore } from "./ats";
import type {
  Requirement,
  Match,
  Suggestion,
  AnalysisReport,
  UsageInfo,
  Verdict,
} from "./types";

// ─── The analysis pipeline ────────────────────────────────────────────────────
// Extraction, matching, and suggestions happen in ONE Gemini call (to conserve
// the free-tier per-day request quota). The LLM never produces the fit number —
// scoring is computed in code (scoring.ts), and anti-fabrication is enforced in
// both the prompt AND in code (enforceEvidenceInvariant + enforceEvidenceInResume).

const ANTI_FABRICATION = `
CRITICAL RULES — non-negotiable:
- NEVER invent, assume, or extrapolate skills, employers, dates, titles, or accomplishments.
- Only use what is literally present in the candidate's resume text.
- A requirement is a "match" ONLY if you can cite an exact quote (or very close paraphrase) from the resume that supports it. No citable line ⇒ verdict MUST be "none" with an empty evidence array.
- Do not be generous. "Adjacent / implied but not explicit" is "partial", not "strong".
- When in doubt, downgrade. Honest under-claiming is required; over-claiming is a failure.
`.trim();

// Most JDs map to 8–15 themes; more than this means atomizing.
const MAX_REQUIREMENTS = 15;

const EXTRACTION_RULES = `
You output THEMES, not sentence fragments. A normal JD maps to roughly 8–15 requirements. NEVER output more than ${MAX_REQUIREMENTS}. If you find yourself with more, you are atomizing — merge until you are at or below ${MAX_REQUIREMENTS}. Fewer, well-consolidated requirements is the goal.

METHOD: First mentally group the JD into themes — (a) hard qualifications, (b) core areas of responsibility, (c) tools/skills, (d) preferred/nice-to-have, (e) personality traits. Emit ONE requirement per theme.

CONSOLIDATION (mandatory):
- One sentence or bullet = ONE requirement. A list of related duties in a single bullet is ONE requirement.
  Example — "Manage POS materials, displays, gondolas, sampling activities and promotional setups" → ONE requirement: "Manage in-store POS materials, displays, sampling and promotional setups". (NOT five.)
- "X, Y, or Z" joined by 'or' is ONE requirement satisfied by ANY one alternative. NEVER split it.
  Example — "Experience in FMCG, retail marketing, trade marketing, or brand activations" → ONE requirement: "Experience in FMCG, retail/trade marketing, or brand activations". (NOT four.)
- Merge near-duplicates and items about the same skill/area.

CLASSIFICATION (type) — DEFAULT TO preferred:
- Start every requirement as "preferred".
- Promote to "must_have" ONLY when the JD explicitly gates on it: the words required / must / mandatory / minimum, a specific number of years (e.g. "3+ years"), a required degree/certification, or a named mandatory skill or explicitly-required industry.
- Day-to-day responsibilities and "a passion for…" are NEVER must_have. Do not promote on a hunch.

SUBJECTIVE TRAITS:
- Set subjective=true for personality/disposition traits no CV can prove (energetic, practical, creative thinker, passion for the brand, works under pressure, team player, self-motivated). List them but they are excluded from scoring. They are never must_have.

Do not invent requirements not present in the JD.`.trim();

// One combined item = an extracted+classified requirement AND its match verdict.
interface AnalyzedRequirement extends Requirement {
  verdict: Verdict;
  evidence: string[];
  reasoning: string;
  strength?: number;
}

const ANALYSIS_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    requirements: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          text: {
            type: Type.STRING,
            description: "One consolidated requirement (one JD sentence/bullet; keep 'X, Y, or Z' as one).",
          },
          category: {
            type: Type.STRING,
            enum: ["hard_skill", "soft_skill", "experience", "qualification", "responsibility"],
          },
          type: {
            type: Type.STRING,
            enum: ["must_have", "preferred"],
            description:
              "must_have ONLY for explicit hard prerequisites (required/must/minimum years, degrees, named mandatory skills, explicitly-required industry). preferred for everything else.",
          },
          years_required: { type: Type.NUMBER, nullable: true, description: "Years explicitly required, else null." },
          ambiguous: { type: Type.BOOLEAN, description: "true if must_have vs preferred was genuinely unclear." },
          subjective: {
            type: Type.BOOLEAN,
            description: "true for unprovable personality traits (energetic, passion, works under pressure, …).",
          },
          verdict: { type: Type.STRING, enum: ["strong", "partial", "none"] },
          evidence: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description:
              "Exact quotes or close paraphrases from the resume supporting the match. EMPTY iff verdict is 'none'.",
          },
          reasoning: { type: Type.STRING, description: "One sentence justifying the verdict." },
          strength: {
            type: Type.INTEGER,
            description:
              "0-100: how FULLY the resume evidence meets this requirement, judged like a strict recruiter. Use the rubric in the instructions.",
          },
        },
        required: ["text", "category", "type", "years_required", "ambiguous", "subjective", "verdict", "evidence", "reasoning", "strength"],
        propertyOrdering: ["text", "category", "type", "years_required", "ambiguous", "subjective", "verdict", "evidence", "reasoning", "strength"],
      },
    },
    suggestions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          requirement: { type: Type.STRING },
          suggestion: {
            type: Type.STRING,
            description: "A concrete resume-line-level edit that re-surfaces or re-phrases EXISTING evidence.",
          },
          basedOnEvidence: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "The existing resume line(s) this edit is based on. Must be non-empty.",
          },
          requiresNewExperience: {
            type: Type.BOOLEAN,
            description: "true if this gap CANNOT be honestly closed without gaining new real experience.",
          },
        },
        required: ["requirement", "suggestion", "basedOnEvidence", "requiresNewExperience"],
        propertyOrdering: ["requirement", "suggestion", "basedOnEvidence", "requiresNewExperience"],
      },
    },
  },
  required: ["requirements", "suggestions"],
};

const ANALYSIS_SYSTEM = `You analyze how well a candidate's resume fits a job description — extraction, matching, and suggestions in ONE pass.

PART 1 — Extract & classify the JD's requirements:
${EXTRACTION_RULES}

PART 2 — For EACH requirement, judge the candidate's resume:
${ANTI_FABRICATION}
Verdicts: "strong" = clear, direct evidence; "partial" = related/adjacent or implied but not explicit; "none" = no supporting evidence.
- OR requirements ("X, Y, or Z") are satisfied by ANY one alternative — evidence for a single alternative is enough.
- responsibility-category requirements are day-to-day DUTIES the role will perform, not prerequisites the candidate must already have done identically. Credit transferable/adjacent experience as "partial" when the resume shows related work — do NOT mark "none" just because the exact duty isn't named (a cited resume line is still required for "partial").
- qualification / hard_skill / experience requirements are stricter: judge on direct evidence.
- subjective traits still get a verdict, but they will be excluded from scoring.

STRENGTH (0-100) — score like a strict recruiter, not a cheerleader. Use the full range:
- 95-100: exact match at the required level, years and recency, with measurable results. Rare.
- 80-90: clearly meets it, but with less depth, fewer years, or older experience.
- 60-75: meets most of it; noticeably junior, narrower scope, or a different industry.
- 30-55 (partial only): related or transferable experience, not the real thing.
- 10-25 (partial only): only a loose link.
- 0: none.
Rules: if years are required and the resume shows fewer, cap at 60. Listing a skill without showing it used caps at 70. School or project work for a job-level requirement caps at 65. Most real candidates land between 40 and 80 overall; do not give 100 by default.

PART 3 — Suggestions (closeable gaps ONLY):
For requirements you marked "partial", propose ONE concrete resume-line edit that re-surfaces, re-orders, or re-phrases EXISTING evidence (you may mirror the JD's keyword phrasing only where the candidate legitimately qualifies). Set requiresNewExperience=false and cite basedOnEvidence. Do NOT produce a suggestion for every requirement — only closeable partials. NEVER suggest fabricating experience.`;

function normalizeAnalyzed(list: AnalyzedRequirement[]): AnalyzedRequirement[] {
  return (list || []).map((r) => ({
    ...r,
    years_required: r.years_required ?? null,
    subjective: r.subjective ?? false,
    // Subjective traits can never be a scored must-have.
    type: r.subjective ? "preferred" : r.type,
    strength: typeof r.strength === "number" ? Math.max(0, Math.min(100, Math.round(r.strength))) : undefined,
    verdict: r.verdict ?? "none",
    evidence: Array.isArray(r.evidence) ? r.evidence : [],
    reasoning: r.reasoning ?? "",
  }));
}

/** Single Gemini call: extraction + matching + suggestions. */
export async function analyzeJd(
  jdText: string,
  resumeText: string,
): Promise<{ requirements: AnalyzedRequirement[]; suggestions: Suggestion[]; usage: UsageInfo }> {
  const { data, usage } = await callStructured<{
    requirements: AnalyzedRequirement[];
    suggestions: Suggestion[];
  }>({
    system: withMandate("analysis", ANALYSIS_SYSTEM),
    user: `Job description:\n"""\n${jdText}\n"""\n\nCandidate resume:\n"""\n${resumeText}\n"""\n\nReturn the consolidated requirements (no more than ${MAX_REQUIREMENTS}, each with a verdict + cited evidence) and suggestions for the closeable partials.`,
    responseSchema: ANALYSIS_SCHEMA,
    maxTokens: 8192,
  });

  return {
    requirements: normalizeAnalyzed(data.requirements || []),
    suggestions: data.suggestions || [],
    usage,
  };
}

// ── Orchestration ─────────────────────────────────────────────────────────────

export interface FullAnalysis {
  report: AnalysisReport;
  usage: UsageInfo;
}

export async function runAnalysis(
  jdText: string,
  resumeText: string,
): Promise<FullAnalysis> {
  if (!resumeText.trim()) throw new Error("No resume saved. Add your resume on the Profile screen first.");
  if (!jdText.trim()) throw new Error("Job description is empty.");

  const { requirements: analyzed, suggestions: rawSuggestions, usage } = await analyzeJd(
    jdText,
    resumeText,
  );

  // Subjective personality traits are assessed at interview, not scored.
  const scored = analyzed.filter((r) => !r.subjective);
  const subjectiveTraits = analyzed.filter((r) => r.subjective).map((r) => r.text);

  // Build matches from the combined items.
  const rawMatches: Match[] = scored.map((r) => ({
    requirement: r.text,
    category: r.category,
    type: r.type,
    years_required: r.years_required,
    ambiguous: r.ambiguous,
    verdict: r.verdict,
    evidence: r.evidence,
    reasoning: r.reasoning,
    strength: r.strength,
  }));

  // Guards (unchanged): no-evidence verdict → none; cited quotes not actually in the
  // resume → stripped, and fully-hallucinated matches forced to none.
  const matches = enforceEvidenceInResume(
    enforceEvidenceInvariant(rawMatches),
    resumeText,
  );

  // In code, deterministic: requirements (75%) + keyword match (25%), capped by missing must-haves.
  const ats = atsScore(resumeText, jdText);
  const score = finalizeFit(computeScore(matches), ats.keywordScore);
  const ceiling = finalizeFit(computeCeiling(matches), ats.keywordScore);
  const verdict = buildVerdict(matches, score, ceiling);
  const gaps = deriveGaps(matches);
  const oneLineRead = buildOneLineRead(matches, score);

  // Suggestion guard (unchanged): no backing evidence ⇒ requiresNewExperience.
  // Lead with the actionable (closeable) suggestions.
  const suggestions = (rawSuggestions || [])
    .map((s) => {
      const hasEvidence = Array.isArray(s.basedOnEvidence) && s.basedOnEvidence.some((e) => e?.trim());
      return hasEvidence ? s : { ...s, basedOnEvidence: [], requiresNewExperience: true };
    })
    .sort((x, y) => Number(x.requiresNewExperience) - Number(y.requiresNewExperience));

  // Store requirements without the per-match fields (those live on `matches`).
  const requirements: Requirement[] = scored.map(
    ({ verdict: _v, evidence: _e, reasoning: _r, strength: _s, ...req }) => req,
  );

  const report: AnalysisReport = {
    requirements,
    matches,
    score,
    ceiling,
    oneLineRead,
    verdict,
    gaps,
    suggestions,
    subjectiveTraits,
    ats,
  };

  return { report, usage };
}
