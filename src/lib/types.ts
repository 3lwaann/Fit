import type { AtsResult } from "./ats";

// ─── Shared domain types ─────────────────────────────────────────────────────

export type RequirementCategory =
  | "hard_skill"
  | "soft_skill"
  | "experience"
  | "qualification"
  | "responsibility";

export type RequirementType = "must_have" | "preferred";

export type Verdict = "strong" | "partial" | "none";

/** A single requirement extracted from the JD (Step A). */
export interface Requirement {
  text: string;
  category: RequirementCategory;
  type: RequirementType;
  years_required: number | null;
  /** True when must_have/preferred was ambiguous and we defaulted to must_have. */
  ambiguous?: boolean;
  /**
   * True for subjective personality traits ("energetic", "creative", "passion for…")
   * that no resume can prove. These are EXCLUDED from scoring and shown in a separate
   * "assessed at interview" bucket — never counted as failed must-haves.
   */
  subjective?: boolean;
}

/** The match result for one requirement against the resume + persona (Step B). */
export interface Match {
  requirement: string;
  category: RequirementCategory;
  type: RequirementType;
  years_required: number | null;
  ambiguous?: boolean;
  verdict: Verdict;
  /** Exact quotes / close paraphrases from the resume. Empty iff verdict === "none". */
  evidence: string[];
  reasoning: string;
  /** 0–100: how fully the evidence meets this requirement (level, years, recency). Optional for older reports. */
  strength?: number;
}

/** Deterministic score computed in code from the matches (Step C). */
export interface ScoreResult {
  /** 0–100 weighted fit. */
  fit: number;
  /** 0–100 % of must-haves that are strong or partial. */
  mustHaveCoverage: number;
  /** Count of must_have requirements. */
  mustHaveTotal: number;
  /** Count of must_have requirements that are strong or partial. */
  mustHaveCovered: number;
  /** Count of must_have requirements with a "strong" verdict. */
  mustHaveStrong: number;
  totalRequirements: number;
  /** Before blending: the requirement-by-requirement score (0–100). */
  requirementFit?: number;
  /** The share of the job's key words found in the resume (0–100). */
  keywordFit?: number;
  /** The highest score allowed because must-haves are missing, if any. */
  mustHaveCap?: number;
}

export interface Suggestion {
  /** The gap / requirement this addresses. */
  requirement: string;
  /** Concrete resume-line-level edit. */
  suggestion: string;
  /** The existing evidence this edit is based on (must be non-empty). */
  basedOnEvidence: string[];
  /** True when this gap CANNOT be honestly closed without new real experience. */
  requiresNewExperience: boolean;
}

export interface GapItem {
  requirement: string;
  type: RequirementType;
  verdict: Verdict;
  reasoning: string;
  /** "real" = no evidence at all; "hidden" = partial / may exist but not visible. */
  kind: "real" | "hidden";
}

export type VerdictLevel =
  | "strong"
  | "worth_a_shot"
  | "stretch"
  | "rewrite_wont_close";

/** Plain-English apply guidance derived in code (never a hard block). */
export interface ApplyVerdict {
  level: VerdictLevel;
  headline: string;
  reasoning: string;
}

/** The full report stored per analysis. */
export interface AnalysisReport {
  requirements: Requirement[];
  matches: Match[];
  score: ScoreResult;
  /** Best fit achievable if every closeable (partial) gap were surfaced to strong. */
  ceiling: ScoreResult;
  oneLineRead: string;
  verdict: ApplyVerdict;
  gaps: GapItem[];
  suggestions: Suggestion[];
  /** Subjective traits excluded from scoring — assessed at interview, not provable from a CV. */
  subjectiveTraits: string[];
  /** Keyword + format check, computed in code. */
  ats?: AtsResult;
  /** The choices made for the tailored resume (see tailor.ts). */
  tailor?: import("./tailor").TailorState;
  /** The person's own interview notes (see prep.ts). */
  prep?: import("./prep").PrepNotes;
}

/** One saved analysis (a row in the "analyses" table). */
export interface SavedAnalysis {
  id: string;
  job_title: string;
  company: string;
  jd_text: string;
  source_url: string | null;
  report: AnalysisReport;
  rewrite: string | null;
  cover_letter: string | null;
  /** Master Profile items the tailored resume used (null/absent when none). */
  bank_used?: { skills: string[]; items: string[] } | null;
  created_at: string;
}

/** Token usage returned alongside an analysis. Gemini free tier has no cost. */
export interface UsageInfo {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  model: string;
}
