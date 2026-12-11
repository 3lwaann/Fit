import { computeScore } from "./scoring";
import type { Match, ScoreResult, ApplyVerdict } from "./types";

// ─── Realistic ceiling + apply verdict ───────────────────────────────────────
// Computed entirely in code. The ceiling reuses the existing computeScore (the
// scoring math is NOT modified) by scoring a copy of the matches in which every
// CLOSEABLE gap (a partial — adjacent evidence you have but haven't surfaced) is
// surfaced to "strong", while genuine no-evidence gaps (none) stay at zero.

export function computeCeiling(matches: Match[]): ScoreResult {
  const surfaced = matches.map((m) =>
    m.verdict !== "partial" ? m : { ...m, verdict: "strong" as const, strength: m.strength == null ? undefined : 85 },
  );
  return computeScore(surfaced);
}

function shorten(s: string): string {
  const t = s.trim();
  return t.length > 52 ? t.slice(0, 49).trimEnd() + "…" : t;
}

function listNames(names: string[]): string {
  const top = names.slice(0, 4).map(shorten);
  const more = names.length > 4 ? `, plus ${names.length - 4} more` : "";
  return top.join("; ") + more;
}

/**
 * Decide the apply verdict from WHAT is missing, not the raw number:
 * - uncloseable hard prerequisites = must_have requirements with no evidence at all.
 * - the ceiling = the best fit a perfect rewrite could reach.
 * Never returns a hard "don't apply".
 */
export function buildVerdict(
  matches: Match[],
  score: ScoreResult,
  ceiling: ScoreResult,
): ApplyVerdict {
  const mustHaves = matches.filter((m) => m.type === "must_have");
  const uncloseableMust = mustHaves.filter((m) => m.verdict === "none");
  const names = uncloseableMust.map((m) => m.requirement);
  const missingShare = mustHaves.length === 0 ? 0 : uncloseableMust.length / mustHaves.length;

  // Core hard prerequisites are missing and a rewrite can't get you within range.
  if (uncloseableMust.length > 0 && missingShare >= 0.5 && ceiling.fit < 60) {
    return {
      level: "rewrite_wont_close",
      headline: "A rewrite won't close this — core experience is missing.",
      reasoning: `Even if every gap you could surface were written up perfectly, fit tops out around ${ceiling.fit}. The must-haves at the heart of this role need experience you don't have: ${listNames(names)}. Apply only if you're deliberately pivoting and ready to be a long shot.`,
    };
  }

  // Reachable strong fit with no hard prerequisite missing outright.
  if (ceiling.fit >= 75 && uncloseableMust.length === 0) {
    const alreadyThere = score.fit >= 75;
    return {
      level: "strong",
      headline: alreadyThere ? "Strong fit — apply." : "Strong fit once you surface what you have — apply.",
      reasoning: alreadyThere
        ? `You already meet the core requirements (current fit ${score.fit}). Apply.`
        : `A focused rewrite that surfaces evidence you already have lifts fit to about ${ceiling.fit}, with no hard must-haves missing. Apply.`,
    };
  }

  // Within range of a credible application.
  if (ceiling.fit >= 60) {
    return {
      level: "worth_a_shot",
      headline: "Worth a shot.",
      reasoning: uncloseableMust.length
        ? `Surfacing what you already have gets you to about ${ceiling.fit}. A few must-haves still need real experience (${listNames(names)}), but you're within range of a credible application.`
        : `Surfacing your existing evidence gets you to about ${ceiling.fit}, and no hard must-haves are missing outright. A solid rewrite makes this a real application.`,
    };
  }

  // Ceiling stays low.
  if (uncloseableMust.length > 0) {
    return {
      level: "stretch",
      headline: "Stretch — only if you're pivoting.",
      reasoning: `Even after surfacing everything you have, fit tops out around ${ceiling.fit}, and these must-haves need experience you don't have: ${listNames(names)}. Reasonable only as a deliberate pivot where you accept being a long shot.`,
    };
  }
  return {
    level: "stretch",
    headline: "Stretch — surface more before applying.",
    reasoning: `No hard must-have is missing outright, but fit is low (current ${score.fit}, ceiling ${ceiling.fit}). Surface more of your relevant evidence first; treat this as a reach.`,
  };
}
