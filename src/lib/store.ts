// Browser-side storage. The resume, persona and analyses live in localStorage,
// so nothing is stored on the server. This is what lets the app run on Vercel.
import type { AnalysisReport, Persona, SavedAnalysis } from "./types";

const KEYS = { resume: "fitcheck.resume", persona: "fitcheck.persona", analyses: "fitcheck.analyses" };

function read<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value));
}

// ─── Resume ─────────────────────────────────────────────────────────────────

export interface Resume {
  text: string;
  fileName: string | null;
  updatedAt: string | null;
}

export const getResume = () => read<Resume>(KEYS.resume, { text: "", fileName: null, updatedAt: null });

export function saveResume(text: string, fileName: string | null): Resume {
  const r = { text, fileName, updatedAt: new Date().toISOString() };
  write(KEYS.resume, r);
  return r;
}

// ─── Persona ────────────────────────────────────────────────────────────────

export const EMPTY_PERSONA: Persona = { roles_wanted: "", worker_type: "", target_titles: "", constraints: "" };
export const getPersona = () => read<Persona>(KEYS.persona, EMPTY_PERSONA);
export const savePersona = (p: Persona) => write(KEYS.persona, p);

// ─── Analyses ───────────────────────────────────────────────────────────────

export const listAnalyses = () => read<SavedAnalysis[]>(KEYS.analyses, []);
export const getAnalysis = (id: string) => listAnalyses().find((a) => a.id === id) ?? null;

export interface NewAnalysis {
  jobTitle: string;
  company: string;
  jdText: string;
  sourceUrl: string | null;
  report: AnalysisReport;
}

const normalize = (s: string) => (s || "").replace(/\s+/g, " ").trim();

/**
 * Pure helper: add an analysis to the list, or update the existing one for the
 * same job description (whitespace-insensitive). Newest first.
 */
export function upsert(list: SavedAnalysis[], input: NewAnalysis): { list: SavedAnalysis[]; id: string; updated: boolean } {
  const jd = normalize(input.jdText);
  const createdAt = new Date().toISOString();
  const existing = list.find((a) => normalize(a.jdText) === jd);
  if (existing) {
    const merged = { ...existing, ...input, createdAt };
    return { list: [merged, ...list.filter((a) => a.id !== existing.id)], id: existing.id, updated: true };
  }
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  return { list: [{ ...input, id, status: "saved", createdAt }, ...list], id, updated: false };
}

export function saveAnalysis(input: NewAnalysis): string {
  const { list, id } = upsert(listAnalyses(), input);
  write(KEYS.analyses, list);
  return id;
}

export function updateAnalysis(id: string, patch: Partial<SavedAnalysis>) {
  write(KEYS.analyses, listAnalyses().map((a) => (a.id === id ? { ...a, ...patch } : a)));
}

// ─── API helper ─────────────────────────────────────────────────────────────

/** POST JSON to an API route and return the parsed body, or throw its error. */
export async function post<T = any>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data as T;
}
