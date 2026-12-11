import type { Match, ScoreResult, Verdict, GapItem } from "./types";

// ─── Deterministic rubric scoring (Step C) ───────────────────────────────────
// The fit number is computed HERE, in code — never asked of the LLM.
// Same matches in → same score out. This is what makes results reproducible.

const WEIGHT = { must_have: 3, preferred: 1 } as const;
const VERDICT_SCORE: Record<Verdict, number> = {
  strong: 1.0,
  partial: 0.5,
  none: 0.0,
};

/**
 * Enforce the core invariant: no evidence quote ⇒ verdict MUST be "none".
 * Applied before scoring so an unsupported "strong"/"partial" can't inflate the score.
 */
export function enforceEvidenceInvariant(matches: Match[]): Match[] {
  return matches.map((m) => {
    const hasEvidence = Array.isArray(m.evidence) && m.evidence.some((e) => e && e.trim().length > 0);
    if (!hasEvidence && m.verdict !== "none") {
      return {
        ...m,
        verdict: "none" as Verdict,
        evidence: [],
        reasoning:
          m.reasoning +
          " (Downgraded to 'none': a match requires a cited resume line, and none was provided.)",
      };
    }
    return m;
  });
}

/** Caps keep a "strength" honest: a partial can never count as a full match. */
const STRENGTH_CAP: Record<Verdict, number> = { strong: 100, partial: 60, none: 0 };

/** 0..1 credit for one match: the model's 0–100 strength (capped by verdict), else the verdict default. */
export function matchValue(m: Match): number {
  if (typeof m.strength !== "number" || Number.isNaN(m.strength)) return VERDICT_SCORE[m.verdict];
  return Math.max(0, Math.min(m.strength, STRENGTH_CAP[m.verdict])) / 100;
}

export function computeScore(matches: Match[]): ScoreResult {
  let weightedSum = 0;
  let weightTotal = 0;

  let mustHaveTotal = 0;
  let mustHaveCovered = 0; // strong or partial
  let mustHaveStrong = 0;

  for (const m of matches) {
    const w = WEIGHT[m.type];
    const s = matchValue(m);
    weightedSum += w * s;
    weightTotal += w;

    if (m.type === "must_have") {
      mustHaveTotal += 1;
      if (m.verdict === "strong" || m.verdict === "partial") mustHaveCovered += 1;
      if (m.verdict === "strong") mustHaveStrong += 1;
    }
  }

  const fit = weightTotal === 0 ? 0 : Math.round((weightedSum / weightTotal) * 100);
  const mustHaveCoverage =
    mustHaveTotal === 0 ? 100 : Math.round((mustHaveCovered / mustHaveTotal) * 100);

  return {
    fit,
    mustHaveCoverage,
    mustHaveTotal,
    mustHaveCovered,
    mustHaveStrong,
    totalRequirements: matches.length,
  };
}

// ─── Final fit: requirements + keywords, capped by missing must-haves ────────
// The AI's judgement alone runs generous, so two checks done in code keep it honest:
//  1. 25% of the score is the plain keyword match from the job text.
//  2. Each missing must-have lowers the ceiling: one missing caps the score at 75,
//     all missing caps it at 35.

export const REQUIREMENT_WEIGHT = 0.75;

export function mustHaveCap(score: ScoreResult): number | undefined {
  const missing = score.mustHaveTotal - score.mustHaveCovered;
  if (!score.mustHaveTotal || missing <= 0) return undefined;
  return Math.round(75 - 40 * ((missing - 1) / Math.max(1, score.mustHaveTotal - 1)));
}

export function finalizeFit(score: ScoreResult, keywordFit: number): ScoreResult {
  const blended = Math.round(score.fit * REQUIREMENT_WEIGHT + keywordFit * (1 - REQUIREMENT_WEIGHT));
  const cap = mustHaveCap(score);
  return {
    ...score,
    requirementFit: score.fit,
    keywordFit,
    mustHaveCap: cap !== undefined && cap < blended ? cap : undefined,
    fit: cap === undefined ? blended : Math.min(blended, cap),
  };
}

/**
 * Split every non-match into "real gaps you can't honestly claim" (none) vs
 * "you may have this but it's not visible" (partial).
 */
export function deriveGaps(matches: Match[]): GapItem[] {
  const gaps: GapItem[] = [];
  for (const m of matches) {
    if (m.verdict === "none") {
      gaps.push({
        requirement: m.requirement,
        type: m.type,
        verdict: "none",
        reasoning: m.reasoning,
        kind: "real",
      });
    } else if (m.verdict === "partial") {
      gaps.push({
        requirement: m.requirement,
        type: m.type,
        verdict: "partial",
        reasoning: m.reasoning,
        kind: "hidden",
      });
    }
  }
  // Surface must-have gaps first, then real before hidden.
  return gaps.sort((a, b) => {
    if (a.type !== b.type) return a.type === "must_have" ? -1 : 1;
    if (a.kind !== b.kind) return a.kind === "real" ? -1 : 1;
    return 0;
  });
}

/** Plain-English one-liner derived purely from the computed numbers + matches. */
export function buildOneLineRead(matches: Match[], score: ScoreResult): string {
  const strong = matches.filter((m) => m.verdict === "strong");
  const missingMust = matches.filter((m) => m.type === "must_have" && m.verdict === "none");

  const topStrong = strong.slice(0, 3).map((m) => shortLabel(m.requirement));
  const topMissing = missingMust.slice(0, 3).map((m) => shortLabel(m.requirement));

  const strongPart = topStrong.length
    ? `Strong on ${topStrong.join(", ")}`
    : "No clearly strong matches yet";
  const missingPart = topMissing.length
    ? `missing must-haves: ${topMissing.join(", ")}`
    : "no missing must-haves";

  return `${strongPart}; ${missingPart}. Fit ${score.fit}/100, must-have coverage ${score.mustHaveCoverage}%.`;
}

function shortLabel(text: string): string {
  const trimmed = text.trim();
  return trimmed.length > 48 ? trimmed.slice(0, 45).trimEnd() + "…" : trimmed;
}
