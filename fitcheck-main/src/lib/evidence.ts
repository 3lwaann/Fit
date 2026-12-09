import type { Match } from "./types";

// ─── Anti-hallucination guardrail ────────────────────────────────────────────
// After matching, verify that every cited evidence quote ACTUALLY appears in the
// source text (resume + persona). A model can cite a quote that was never there;
// if a quote can't be located, we strip it, and if a match has no verifiable
// evidence left we force the verdict to "none" so it can't inflate the score.
//
// Quotes are allowed to be "close paraphrases", so we accept either an exact
// (normalized) substring OR a high token-overlap fuzzy match — but reject
// quotes that share almost nothing with the source (the hallucination case).

const MIN_TOKEN_OVERLAP = 0.7;

const STOPWORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "have", "has", "had",
  "was", "were", "are", "our", "out", "into", "over", "under", "their", "them",
  "they", "you", "your", "his", "her", "its", "a", "an", "of", "to", "in", "on",
  "at", "as", "by", "is", "be", "or", "it",
]);

function normalize(s: string): string {
  return (s || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** True if `quote` is genuinely present in (an already-normalized) source text. */
export function quoteAppearsInSource(quote: string, sourceNorm: string): boolean {
  const q = normalize(quote);
  if (!q) return false;

  // Exact (normalized) substring — covers verbatim quotes.
  if (sourceNorm.includes(q)) return true;

  // Fuzzy: require most of the quote's significant tokens to be in the source.
  const tokens = q.split(" ").filter((t) => t.length > 2 && !STOPWORDS.has(t));
  if (tokens.length === 0) return false; // too short / only stopwords, no substring hit
  const present = tokens.filter((t) => sourceNorm.includes(t)).length;
  return present / tokens.length >= MIN_TOKEN_OVERLAP;
}

/**
 * Drop any cited evidence quote that isn't really in the source text, and force
 * the verdict to "none" for matches whose evidence was entirely hallucinated.
 * `sourceText` should be the resume (plus persona) the model was given.
 */
export function enforceEvidenceInResume(matches: Match[], sourceText: string): Match[] {
  const sourceNorm = normalize(sourceText);
  return matches.map((m) => {
    if (m.verdict === "none") return m;

    const verified = (m.evidence || []).filter((e) => quoteAppearsInSource(e, sourceNorm));

    if (verified.length === 0) {
      return {
        ...m,
        verdict: "none" as Match["verdict"],
        evidence: [],
        reasoning:
          m.reasoning +
          " (Downgraded to 'none': cited evidence was not found in the resume/persona — possible hallucination.)",
      };
    }

    // Keep only the quotes we could actually verify.
    if (verified.length !== m.evidence.length) {
      return { ...m, evidence: verified };
    }
    return m;
  });
}
