// Data access for the signed-in user. Supabase Row Level Security limits every
// query to the user's own rows, so no user_id filter is needed here.
import { supabase } from "./supabase";
import type { AnalysisReport, SavedAnalysis } from "./types";
import { jobKey, type Job, type JobInput } from "./tracker";
import { emptyBank, normalizeBank, type BankUsed, type MasterProfile } from "./bank";

/** Throw on a database error, else return the data. */
function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

// ─── Resume ─────────────────────────────────────────────────────────────────

export interface Resume {
  resume_text: string;
  file_name: string | null;
  updated_at: string | null;
}

export async function getResume(): Promise<Resume> {
  const row = check<Resume | null>(await supabase.from("profiles").select("resume_text, file_name, updated_at").maybeSingle());
  return row ?? { resume_text: "", file_name: null, updated_at: null };
}

export async function saveResume(resume_text: string, file_name: string | null): Promise<Resume> {
  const { data } = await supabase.auth.getUser();
  return check(
    await supabase
      .from("profiles")
      .upsert({ user_id: data.user!.id, resume_text, file_name, updated_at: new Date().toISOString() })
      .select("resume_text, file_name, updated_at")
      .single(),
  );
}

// ─── Analyses ───────────────────────────────────────────────────────────────

export type AnalysisSummary = Pick<SavedAnalysis, "id" | "job_title" | "company" | "created_at"> & {
  fit: number;
  ats: number | null;
  bank_used?: BankUsed | null;
};

const SUMMARY_COLS = "id, job_title, company, created_at, fit:report->score->fit, ats:report->ats->score";

export async function listAnalyses(): Promise<AnalysisSummary[]> {
  const order = { ascending: false };
  // bank_used is added by a later schema update; work without it until then.
  const withBank = await supabase.from("analyses").select(`${SUMMARY_COLS}, bank_used`).order("created_at", order);
  if (!withBank.error) return withBank.data as unknown as AnalysisSummary[];
  const rows = check(await supabase.from("analyses").select(SUMMARY_COLS).order("created_at", order));
  return rows as unknown as AnalysisSummary[];
}

export async function getAnalysis(id: string): Promise<SavedAnalysis | null> {
  return check<SavedAnalysis | null>(await supabase.from("analyses").select("*").eq("id", id).maybeSingle());
}

export async function saveAnalysis(a: {
  job_title: string;
  company: string;
  jd_text: string;
  source_url: string | null;
  report: AnalysisReport;
}): Promise<SavedAnalysis> {
  return check(await supabase.from("analyses").insert(a).select("*").single());
}

export async function updateAnalysis(id: string, patch: Partial<Pick<SavedAnalysis, "rewrite" | "cover_letter">>) {
  check(await supabase.from("analyses").update(patch).eq("id", id));
}

/** Remember which Master Profile items a tailored resume used. Never fails loudly. */
export async function saveBankUsed(id: string, used: BankUsed | null) {
  await supabase.from("analyses").update({ bank_used: used }).eq("id", id);
}

export async function deleteAnalysis(id: string) {
  check(await supabase.from("analyses").delete().eq("id", id));
}

// ─── Master Profile (optional) ──────────────────────────────────────────────

/** The user's Master Profile, or an empty one (also when the table isn't set up yet). */
export async function getBank(): Promise<MasterProfile> {
  const { data, error } = await supabase.from("master_profiles").select("data").maybeSingle();
  if (error || !data) return emptyBank();
  return normalizeBank(data.data);
}

export async function saveBank(bank: MasterProfile): Promise<void> {
  const { error } = await supabase
    .from("master_profiles")
    .upsert({ data: normalizeBank(bank), updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) {
    throw new Error(
      /master_profiles/.test(error.message)
        ? "Settings can't be saved yet. Run supabase/schema.sql in Supabase once, then try again."
        : error.message,
    );
  }
}

// ─── Jobs ───────────────────────────────────────────────────────────────────

export async function listJobs(): Promise<Job[]> {
  return check(
    await supabase
      .from("jobs")
      .select("*")
      .order("date_applied", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false }),
  );
}

export async function addJob(job: JobInput): Promise<Job> {
  return check(await supabase.from("jobs").insert(job).select("*").single());
}

export async function updateJob(id: string, job: JobInput): Promise<Job> {
  // Send only the editable fields, never id / user_id / created_at.
  const { id: _i, created_at: _c, user_id: _u, ...fields } = job as Job & { user_id?: string };
  return check(await supabase.from("jobs").update(fields).eq("id", id).select("*").single());
}

export async function deleteJob(id: string) {
  check(await supabase.from("jobs").delete().eq("id", id));
}

/** Add many jobs, skipping ones already in the tracker. Returns how many were added. */
export async function importJobs(jobs: JobInput[], existing: Job[]): Promise<{ added: number; skipped: number }> {
  const seen = new Set(existing.map(jobKey));
  const fresh = jobs.filter((j) => {
    const k = jobKey(j);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  for (let i = 0; i < fresh.length; i += 500) {
    check(await supabase.from("jobs").insert(fresh.slice(i, i + 500)));
  }
  return { added: fresh.length, skipped: jobs.length - fresh.length };
}

// ─── Original resume file (PDF) ─────────────────────────────────────────────
// Stored in Supabase Storage so the Resume page can show it. If storage isn't
// set up yet, these quietly do nothing and the page shows a PDF made from the text.

async function resumePath(): Promise<string | null> {
  const { data } = await supabase.auth.getUser();
  return data.user ? `${data.user.id}/resume.pdf` : null;
}

/** Keep the uploaded PDF, or remove the old one when a non-PDF is uploaded. */
export async function saveResumeFile(file: File): Promise<boolean> {
  const path = await resumePath();
  if (!path) return false;
  const bucket = supabase.storage.from("resumes");
  if (!/\.pdf$/i.test(file.name)) {
    await bucket.remove([path]);
    return false;
  }
  const { error } = await bucket.upload(path, file, { upsert: true, contentType: "application/pdf" });
  return !error;
}

/** A short-lived link to the saved PDF, or null if there isn't one. */
export async function resumeFileUrl(): Promise<string | null> {
  const path = await resumePath();
  if (!path) return null;
  const { data, error } = await supabase.storage.from("resumes").createSignedUrl(path, 60 * 60);
  return error ? null : data.signedUrl;
}

// ─── Admin ──────────────────────────────────────────────────────────────────

export interface AdminUser {
  id: string;
  email: string;
  signed_up: string;
  last_sign_in: string | null;
  confirmed: boolean;
  jobs: number;
  analyses: number;
}

/** True when the signed-in user is in the admins table. False if the admin SQL isn't set up. */
export async function isAdmin(): Promise<boolean> {
  const { data, error } = await supabase.rpc("is_admin");
  return !error && data === true;
}

export async function listUsers(): Promise<AdminUser[]> {
  return check(await supabase.rpc("admin_users")) ?? [];
}

// ─── API helper ─────────────────────────────────────────────────────────────

export async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  return data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {};
}

/** POST JSON to an API route with the user's sign-in token. */
export async function post<T = any>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await authHeaders()) },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data as T;
}
