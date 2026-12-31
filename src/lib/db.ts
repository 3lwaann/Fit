// Data access for the signed-in user. Supabase Row Level Security limits every
// query to the user's own rows, so no user_id filter is needed here.
import { supabase } from "./supabase";
import type { AnalysisReport, SavedAnalysis } from "./types";
import { jobKey, type Job, type JobInput } from "./tracker";
import { fromSaved, type Outreach, type OutreachInput } from "./outreach";
import { fromRow, toRow, type Master, type MasterInput, type MasterRow } from "./masters";
import { emptyBank, normalizeBank, type BankUsed, type MasterProfile } from "./bank";
import type { AiPrefs } from "./writing";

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

export async function updateAnalysis(id: string, patch: Partial<Pick<SavedAnalysis, "rewrite" | "cover_letter" | "report">>) {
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

/** Saves only how the AI should write. Stops if the profile can't be read, so it is never replaced by an empty one. */
export async function saveAiPrefs(ai: AiPrefs): Promise<void> {
  const { data, error } = await supabase.from("master_profiles").select("data").maybeSingle();
  if (error) throw new Error("Your rules couldn't be saved. They still count until you leave this page.");
  await saveBank({ ...normalizeBank(data?.data), ai });
}

// ─── Jobs ───────────────────────────────────────────────────────────────────

// The follow_up column came later. null = not known yet, false = this database doesn't have it.
let followUpColumn: boolean | null = null;

/** False once we know the database has no follow_up column (run supabase/schema.sql to add it). */
export const followUpsAvailable = () => followUpColumn !== false;
export const FOLLOW_UP_HINT = "Follow-up dates need a one-time database update. Run supabase/schema.sql in Supabase, then try again.";

const noFollowUp = <T extends object>(job: T): Omit<T, "follow_up"> => {
  const { follow_up: _f, ...rest } = job as T & { follow_up?: unknown };
  return rest;
};

/** Save a job. If the database has no follow_up column yet, save everything else and remember that. */
async function writeJob(run: (fields: object) => PromiseLike<{ data: Job | null; error: { message: string } | null }>, job: object): Promise<Job> {
  const res = await run(followUpColumn === false ? noFollowUp(job) : job);
  if (res.error && /follow_up/.test(res.error.message) && "follow_up" in job) {
    followUpColumn = false;
    return check(await run(noFollowUp(job)));
  }
  return check(res);
}

export async function listJobs(): Promise<Job[]> {
  const rows = check<Job[]>(
    await supabase
      .from("jobs")
      .select("*")
      .order("date_applied", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false }),
  );
  if (rows.length) followUpColumn = "follow_up" in rows[0];
  return rows;
}

export async function addJob(job: JobInput): Promise<Job> {
  return writeJob((f) => supabase.from("jobs").insert(f).select("*").single(), job);
}

export async function updateJob(id: string, job: JobInput): Promise<Job> {
  // Send only the editable fields, never id / user_id / created_at.
  const { id: _i, created_at: _c, user_id: _u, ...fields } = job as Job & { user_id?: string };
  return writeJob((f) => supabase.from("jobs").update(f).eq("id", id).select("*").single(), fields);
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

// ─── LinkedIn outreach ──────────────────────────────────────────────────────
// Needs the "outreach" table from supabase/schema.sql. Until it exists, the page shows how to add it.

export class OutreachSetupError extends Error {
  constructor() {
    super("The outreach table is not set up yet.");
  }
}

/** The one-time SQL that creates the outreach table. Same as in supabase/schema.sql. */
export const OUTREACH_SQL = `create table if not exists public.outreach (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  person      text not null default '',
  headline    text not null default '',
  company     text not null default '',
  profile_url text not null default '',
  goal        text not null default 'Referral',
  status      text not null default 'Sent',
  date_sent   date,
  follow_up   date,
  message     text not null default '',
  notes       text not null default '',
  photo       text not null default '',
  created_at  timestamptz not null default now()
);
alter table public.outreach enable row level security;
drop policy if exists "own outreach" on public.outreach;
create policy "own outreach" on public.outreach for all using (auth.uid() = user_id) with check (auth.uid() = user_id);`;

/** For a table made before photos were added. Safe to run again. */
export const PHOTO_SQL = `alter table public.outreach add column if not exists photo text not null default '';
notify pgrst, 'reload schema';`;

// The photo column came later. null = not known yet, false = this database doesn't have it.
let photoColumn: boolean | null = null;
export const photosAvailable = () => photoColumn !== false;

/** Save a person. If the database has no photo column yet, save everything else and remember that. */
async function writeOutreach(run: (fields: object) => PromiseLike<{ data: Outreach | null; error: { message: string } | null }>, o: OutreachInput): Promise<Outreach> {
  const { photo, ...rest } = o;
  if (photo === undefined || photoColumn === false) return outreachCheck(await run(rest));
  const res = await run(o);
  if (res.error && /'photo'|\bphoto\b.*does not exist/i.test(res.error.message)) {
    photoColumn = false;
    return outreachCheck(await run(rest));
  }
  return outreachCheck(res);
}

function outreachCheck<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error && /outreach/i.test(res.error.message) && /(schema cache|does not exist|not find)/i.test(res.error.message)) throw new OutreachSetupError();
  return check(res);
}

export async function listOutreach(): Promise<Outreach[]> {
  const rows = outreachCheck<Outreach[]>(
    await supabase
      .from("outreach")
      .select("*")
      .order("date_sent", { ascending: false, nullsFirst: true })
      .order("created_at", { ascending: false }),
  );
  if (rows.length) photoColumn = "photo" in rows[0];
  return rows.map(fromSaved);
}

export async function addOutreach(o: OutreachInput): Promise<Outreach> {
  return writeOutreach((f) => supabase.from("outreach").insert(f).select("*").single(), o);
}

export async function updateOutreach(id: string, o: OutreachInput): Promise<Outreach> {
  const { id: _i, created_at: _c, user_id: _u, ...fields } = o as Outreach & { user_id?: string };
  return writeOutreach((f) => supabase.from("outreach").update(f).eq("id", id).select("*").single(), fields);
}

export async function deleteOutreach(id: string) {
  outreachCheck(await supabase.from("outreach").delete().eq("id", id));
}

// ─── Masters applications ───────────────────────────────────────────────────
// Needs the "masters" table from supabase/schema.sql. Until it exists, the page shows how to add it.

export class MastersSetupError extends Error {
  constructor() {
    super("The masters table is not set up yet.");
  }
}

/** The one-time SQL that creates the masters table. Same as in supabase/schema.sql. */
export const MASTERS_SQL = `create table if not exists public.masters (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  university  text not null default '',
  program     text not null default '',
  status      text not null default 'Shortlisted',
  deadline    date,
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
alter table public.masters enable row level security;
drop policy if exists "own masters" on public.masters;
create policy "own masters" on public.masters for all using (auth.uid() = user_id) with check (auth.uid() = user_id);`;

function mastersCheck<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error && /masters/i.test(res.error.message) && /(schema cache|does not exist|not find)/i.test(res.error.message)) throw new MastersSetupError();
  return check(res);
}

export async function listMasters(): Promise<Master[]> {
  return mastersCheck<MasterRow[]>(await supabase.from("masters").select("*").order("created_at", { ascending: false })).map(fromRow);
}

export async function addMaster(m: MasterInput): Promise<Master> {
  return fromRow(mastersCheck<MasterRow>(await supabase.from("masters").insert(toRow(m)).select("*").single()));
}

export async function updateMaster(id: string, m: MasterInput): Promise<Master> {
  return fromRow(mastersCheck<MasterRow>(await supabase.from("masters").update(toRow(m)).eq("id", id).select("*").single()));
}

export async function deleteMaster(id: string) {
  mastersCheck(await supabase.from("masters").delete().eq("id", id));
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

// ─── Sign-ins and devices ───────────────────────────────────────────────────

export interface ActiveSession {
  id: string;
  created_at: string;
  last_active: string;
  user_agent: string | null;
  ip: string | null;
}

export interface LoginEvent {
  id: number;
  created_at: string;
  session_id: string | null;
  device_id: string | null;
  device: string | null;
  ip: string | null;
  city: string | null;
  country: string | null;
}

/** A random id for this browser, kept in local storage, so a new device stands out. */
export function deviceId(): string {
  const KEY = "jobtrak:device-id";
  try {
    let id = localStorage.getItem(KEY);
    if (!id) {
      id = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    return "unknown";
  }
}

/** Record this sign-in once per session. Quietly does nothing if it fails. */
export async function recordLogin(sessionId: string | null) {
  if (!sessionId) return;
  const KEY = "jobtrak:logged-sessions";
  try {
    const seen: string[] = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (seen.includes(sessionId)) return;
    const res = await fetch("/api/login-event", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await authHeaders()) },
      body: JSON.stringify({ device_id: deviceId() }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ok) localStorage.setItem(KEY, JSON.stringify([...seen, sessionId].slice(-20)));
  } catch {
    /* ignore */
  }
}

/** Devices signed in right now. Null when the SQL for it isn't set up yet. */
export async function mySessions(): Promise<ActiveSession[] | null> {
  const { data, error } = await supabase.rpc("my_sessions");
  return error ? null : ((data ?? []) as ActiveSession[]);
}

/** Your sign-ins from the last 2 days (older ones are deleted), newest first. Null when the table isn't set up yet. */
export async function loginHistory(limit = 30): Promise<LoginEvent[] | null> {
  const { data, error } = await supabase
    .from("login_events")
    .select("id, created_at, session_id, device_id, device, ip, city, country")
    .gte("created_at", new Date(Date.now() - 2 * 86_400_000).toISOString())
    .order("created_at", { ascending: false })
    .limit(limit);
  return error ? null : ((data ?? []) as LoginEvent[]);
}

/** Your names for devices, keyed by device id (or "session:<id>"). Empty when not set up. */
export async function deviceNames(): Promise<Record<string, string>> {
  const { data, error } = await supabase.from("device_names").select("device_key, name");
  if (error) return {};
  return Object.fromEntries((data ?? []).map((r) => [r.device_key as string, r.name as string]));
}

/** Give a device a name, or clear it with an empty name. */
export async function setDeviceName(key: string, name: string) {
  const clean = name.trim().slice(0, 40);
  const { data } = await supabase.auth.getSession();
  const uid = data.session?.user.id;
  if (!uid) throw new Error("Please sign in.");
  const res = clean
    ? await supabase.from("device_names").upsert({ user_id: uid, device_key: key, name: clean, updated_at: new Date().toISOString() })
    : await supabase.from("device_names").delete().eq("device_key", key);
  if (res.error) {
    throw new Error(
      /device_names/.test(res.error.message)
        ? "Naming devices needs one more SQL step in Supabase (see the note on this page)."
        : res.error.message,
    );
  }
}

/** Sign out every device except this one. */
export async function signOutOtherDevices() {
  const { error } = await supabase.auth.signOut({ scope: "others" });
  if (error) throw new Error(error.message);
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
