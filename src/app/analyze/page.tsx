"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ReportView } from "@/components/ReportView";
import { deleteAnalysis, getResume, listAnalyses, post, saveAnalysis, type AnalysisSummary } from "@/lib/db";
import type { AnalysisReport, SavedAnalysis, UsageInfo } from "@/lib/types";

const scoreColor = (n: number) => (n >= 75 ? "text-green-700" : n >= 50 ? "text-amber-700" : "text-red-700");

export default function AnalyzePage() {
  const [jobTitle, setJobTitle] = useState("");
  const [company, setCompany] = useState("");
  const [url, setUrl] = useState("");
  const [jdText, setJdText] = useState("");
  const [resume, setResume] = useState<string | null>(null);
  const [history, setHistory] = useState<AnalysisSummary[]>([]);
  const [busy, setBusy] = useState<"fetch" | "analyze" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [result, setResult] = useState<{ analysis: SavedAnalysis; usage: UsageInfo } | null>(null);

  useEffect(() => {
    getResume().then((r) => setResume(r.resume_text)).catch((e) => setErr(e.message));
    listAnalyses().then(setHistory).catch(() => {});
  }, []);

  async function fetchUrl() {
    setBusy("fetch");
    setErr(null);
    try {
      setJdText((await post<{ text: string }>("/api/fetch-jd", { url })).text);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function analyze() {
    setBusy("analyze");
    setErr(null);
    setResult(null);
    try {
      const d = await post<{ report: AnalysisReport; usage: UsageInfo }>("/api/analyze", { jdText, resumeText: resume });
      const analysis = await saveAnalysis({ job_title: jobTitle, company, jd_text: jdText, source_url: url || null, report: d.report });
      setResult({ analysis, usage: d.usage });
      setHistory(await listAnalyses());
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function remove(id: string) {
    if (!confirm("Delete this analysis?")) return;
    await deleteAnalysis(id);
    setHistory((h) => h.filter((a) => a.id !== id));
  }

  const noResume = resume !== null && !resume.trim();

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Analyze a job</h1>
        <p className="text-sm text-slate-500">
          Paste a job description to get your fit score, an ATS score, and tips to improve your resume.
        </p>
      </header>

      {noResume && (
        <div className="rounded bg-amber-50 px-3 py-2 text-sm text-amber-800">
          No resume saved yet. Add one on the <Link className="underline" href="/profile">Resume</Link> page first.
        </div>
      )}

      <div className="card space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">Job title</label>
            <input className="input" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="e.g. Data Analyst" />
          </div>
          <div>
            <label className="label">Company</label>
            <input className="input" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="e.g. Acme" />
          </div>
        </div>
        <div>
          <label className="label">Job posting link (optional)</label>
          <div className="flex gap-2">
            <input className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
            <button className="btn-secondary whitespace-nowrap" onClick={fetchUrl} disabled={busy !== null || !url.trim()}>
              {busy === "fetch" ? "Fetching…" : "Get text"}
            </button>
          </div>
          <p className="mt-1 text-xs text-slate-400">Some sites (like LinkedIn) block this. If so, paste the text below.</p>
        </div>
        <div>
          <label className="label">Job description</label>
          <textarea className="textarea h-56" value={jdText} onChange={(e) => setJdText(e.target.value)} placeholder="Paste the full job description here…" />
        </div>
        <button className="btn-primary" onClick={analyze} disabled={busy !== null || !jdText.trim() || !resume?.trim()}>
          {busy === "analyze" ? "Analyzing…" : "Analyze"}
        </button>
        {err && <p className="text-sm text-red-600">{err}</p>}
      </div>

      {result && <ReportView key={result.analysis.id} analysis={result.analysis} usage={result.usage} />}

      {history.length > 0 && (
        <section className="card overflow-x-auto p-0">
          <h2 className="px-4 pt-4 font-semibold text-slate-900">Past analyses</h2>
          <table className="mt-2 w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-500">
                <th className="px-4 py-2">Role</th>
                <th className="px-4 py-2">Company</th>
                <th className="px-4 py-2">Fit</th>
                <th className="px-4 py-2">ATS</th>
                <th className="px-4 py-2">Date</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {history.map((a) => (
                <tr key={a.id} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-2">
                    <Link href={`/analyze/${a.id}`} className="font-medium text-slate-900 hover:underline">
                      {a.job_title || "Untitled role"}
                    </Link>
                  </td>
                  <td className="px-4 py-2 text-slate-600">{a.company || "—"}</td>
                  <td className={`px-4 py-2 font-semibold tabular-nums ${scoreColor(a.fit)}`}>{a.fit}</td>
                  <td className={`px-4 py-2 font-semibold tabular-nums ${a.ats == null ? "" : scoreColor(a.ats)}`}>{a.ats ?? "—"}</td>
                  <td className="px-4 py-2 text-slate-400">{new Date(a.created_at).toLocaleDateString()}</td>
                  <td className="px-4 py-2 text-right">
                    <button className="text-red-600 hover:underline" onClick={() => remove(a.id)}>
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
