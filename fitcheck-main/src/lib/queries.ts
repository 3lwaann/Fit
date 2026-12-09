import { getDb, nowIso } from "./db";
import type {
  Profile,
  Persona,
  AnalysisRow,
  AnalysisReport,
  Requirement,
  AnalysisStatus,
  CompanyResearchResult,
} from "./types";

// ─── Profile ─────────────────────────────────────────────────────────────────

export function getProfile(): Profile | null {
  return (getDb().prepare("SELECT * FROM profile WHERE id = 1").get() as Profile) ?? null;
}

export function saveProfile(resumeText: string, fileName: string | null): Profile {
  const db = getDb();
  const ts = nowIso();
  db.prepare(
    `INSERT INTO profile (id, resume_text, file_name, updated_at)
     VALUES (1, @t, @f, @u)
     ON CONFLICT(id) DO UPDATE SET resume_text=@t, file_name=COALESCE(@f, file_name), updated_at=@u`,
  ).run({ t: resumeText, f: fileName, u: ts });
  return getProfile()!;
}

// ─── Persona ─────────────────────────────────────────────────────────────────

export function getPersona(): Persona | null {
  return (getDb().prepare("SELECT * FROM persona WHERE id = 1").get() as Persona) ?? null;
}

export function savePersona(p: {
  roles_wanted: string;
  worker_type: string;
  target_titles: string;
  constraints: string;
}): Persona {
  const db = getDb();
  const ts = nowIso();
  db.prepare(
    `INSERT INTO persona (id, roles_wanted, worker_type, target_titles, constraints, updated_at)
     VALUES (1, @r, @w, @t, @c, @u)
     ON CONFLICT(id) DO UPDATE SET roles_wanted=@r, worker_type=@w, target_titles=@t, constraints=@c, updated_at=@u`,
  ).run({ r: p.roles_wanted, w: p.worker_type, t: p.target_titles, c: p.constraints, u: ts });
  return getPersona()!;
}

// ─── Analyses ────────────────────────────────────────────────────────────────

/** Normalize JD text for dedup comparison (whitespace-insensitive). */
function normalizeJd(s: string): string {
  return (s || "").replace(/\s+/g, " ").trim();
}

/** Find an existing analysis for the same job description (optionally same title+company). */
export function findAnalysisByJob(
  jdText: string,
  jobTitle?: string,
  company?: string,
): AnalysisRow | null {
  const target = normalizeJd(jdText);
  if (!target) return null;
  const rows = getDb()
    .prepare("SELECT * FROM analysis ORDER BY created_at DESC")
    .all() as AnalysisRow[];
  // Prefer an exact title+company match when provided; otherwise match on JD alone.
  const sameJd = rows.filter((r) => normalizeJd(r.jd_text) === target);
  if (sameJd.length === 0) return null;
  if (jobTitle !== undefined && company !== undefined) {
    const exact = sameJd.find(
      (r) => r.job_title === jobTitle && r.company === company,
    );
    if (exact) return exact;
  }
  return sameJd[0];
}

/**
 * Save an analysis. If one already exists for the same job description, UPDATE it
 * in place (refresh score, report, and timestamp) instead of inserting a duplicate.
 * Only inserts a new row when the job description actually differs.
 * Returns the row id and whether it was an update.
 */
export function saveAnalysis(input: {
  jobTitle: string;
  company: string;
  jdText: string;
  sourceUrl: string | null;
  requirements: Requirement[];
  report: AnalysisReport;
}): { id: number; updated: boolean } {
  const db = getDb();
  const ts = nowIso();
  const params = {
    jt: input.jobTitle,
    co: input.company,
    jd: input.jdText,
    url: input.sourceUrl,
    ex: JSON.stringify(input.requirements),
    fit: input.report.score.fit,
    mhc: input.report.score.mustHaveCoverage,
    rep: JSON.stringify(input.report),
    ts,
  };

  const existing = findAnalysisByJob(input.jdText, input.jobTitle, input.company);
  if (existing) {
    db.prepare(
      `UPDATE analysis SET
        job_title = @jt, company = @co, source_url = @url,
        extraction_json = @ex, fit_score = @fit, must_have_coverage = @mhc,
        report_json = @rep, created_at = @ts
       WHERE id = @id`,
    ).run({ ...params, id: existing.id });
    return { id: existing.id, updated: true };
  }

  const info = db
    .prepare(
      `INSERT INTO analysis
        (job_title, company, jd_text, source_url, extraction_json, fit_score, must_have_coverage, report_json, status, created_at)
       VALUES (@jt, @co, @jd, @url, @ex, @fit, @mhc, @rep, 'saved', @ts)`,
    )
    .run(params);
  return { id: Number(info.lastInsertRowid), updated: false };
}

export function getAnalysis(id: number): AnalysisRow | null {
  return (getDb().prepare("SELECT * FROM analysis WHERE id = ?").get(id) as AnalysisRow) ?? null;
}

export function listAnalyses(): AnalysisRow[] {
  return getDb()
    .prepare("SELECT * FROM analysis ORDER BY created_at DESC")
    .all() as AnalysisRow[];
}

export function setAnalysisStatus(id: number, status: AnalysisStatus): void {
  getDb().prepare("UPDATE analysis SET status = ? WHERE id = ?").run(status, id);
}

export function deleteAnalysis(id: number): void {
  getDb().prepare("DELETE FROM analysis WHERE id = ?").run(id);
}

export function setRewrite(id: number, text: string): void {
  getDb().prepare("UPDATE analysis SET rewrite_text = ? WHERE id = ?").run(text, id);
}

export function setCoverLetter(id: number, text: string): void {
  getDb().prepare("UPDATE analysis SET cover_letter_text = ? WHERE id = ?").run(text, id);
}

export function parseReport(row: AnalysisRow): AnalysisReport {
  return JSON.parse(row.report_json) as AnalysisReport;
}

// ─── Company research (Phase 2) ──────────────────────────────────────────────

interface CompanyResearchRow {
  id: number;
  analysis_id: number;
  summary: string;
  talking_points_json: string;
  sources_json: string;
  created_at: string;
}

/** Upsert: one research record per analysis (re-running replaces the previous). */
export function saveCompanyResearch(analysisId: number, result: CompanyResearchResult): void {
  const db = getDb();
  db.prepare("DELETE FROM company_research WHERE analysis_id = ?").run(analysisId);
  db.prepare(
    `INSERT INTO company_research (analysis_id, summary, talking_points_json, sources_json, created_at)
     VALUES (@aid, @summary, @points, @sources, @ts)`,
  ).run({
    aid: analysisId,
    summary: result.summary,
    points: JSON.stringify({
      talkingPoints: result.talkingPoints,
      interviewQuestions: result.interviewQuestions,
    }),
    sources: JSON.stringify(result.sources),
    ts: nowIso(),
  });
}

export function getCompanyResearch(analysisId: number): CompanyResearchResult | null {
  const row = getDb()
    .prepare("SELECT * FROM company_research WHERE analysis_id = ? ORDER BY created_at DESC LIMIT 1")
    .get(analysisId) as CompanyResearchRow | undefined;
  if (!row) return null;
  const points = JSON.parse(row.talking_points_json) as {
    talkingPoints?: CompanyResearchResult["talkingPoints"];
    interviewQuestions?: CompanyResearchResult["interviewQuestions"];
  };
  return {
    company: "",
    summary: row.summary,
    talkingPoints: points.talkingPoints ?? [],
    interviewQuestions: points.interviewQuestions ?? [],
    sources: JSON.parse(row.sources_json) as CompanyResearchResult["sources"],
    createdAt: row.created_at,
  };
}
