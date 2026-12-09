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
}

export interface Profile {
  id: number;
  resume_text: string;
  file_name: string | null;
  updated_at: string;
}

export interface Persona {
  id: number;
  roles_wanted: string;
  worker_type: string;
  target_titles: string;
  constraints: string;
  updated_at: string;
}

export type AnalysisStatus = "saved" | "dismissed";

export interface AnalysisRow {
  id: number;
  job_title: string;
  company: string;
  jd_text: string;
  source_url: string | null;
  extraction_json: string; // Requirement[]
  fit_score: number;
  must_have_coverage: number;
  report_json: string; // AnalysisReport
  suggestions_json: string | null; // Suggestion[]
  rewrite_text: string | null;
  cover_letter_text: string | null;
  status: AnalysisStatus;
  created_at: string;
}

/** Token usage returned alongside an analysis. Gemini free tier has no cost. */
export interface UsageInfo {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  model: string;
}

// ─── Phase 2: Company research ───────────────────────────────────────────────

export interface ResearchSource {
  title: string;
  url: string;
}

/** A talking point or interview question, each grounded in one cited source URL. */
export interface CitedPoint {
  text: string;
  sourceUrl: string;
}

export interface CompanyResearchResult {
  company: string;
  /** Short factual summary. May note when public info is limited. */
  summary: string;
  talkingPoints: CitedPoint[];
  interviewQuestions: CitedPoint[];
  /** The public sources the above were drawn from. */
  sources: ResearchSource[];
  createdAt?: string;
}

// ─── Phase 3: Job discovery ──────────────────────────────────────────────────

export interface JobPosting {
  id: string;
  title: string;
  company: string;
  location: string;
  /** Full JD text used as input to an analysis. */
  description: string;
  url: string;
  salary: string | null;
  created: string | null;
}
