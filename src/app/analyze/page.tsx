"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ChevronRight, Link2, ScanSearch, Sparkles, Trash2 } from "lucide-react";
import { ReportView } from "@/components/ReportView";
import { Initial, PageHeader, Spinner, useToast } from "@/components/ui";
import { deleteAnalysis, getResume, listAnalyses, post, saveAnalysis, type AnalysisSummary } from "@/lib/db";
import type { AnalysisReport, SavedAnalysis, UsageInfo } from "@/lib/types";

const scoreTone = (n: number) =>
  n >= 75 ? "bg-emerald-50 text-emerald-700" : n >= 50 ? "bg-amber-50 text-amber-700" : "bg-red-50 text-red-700";

export default function AnalyzePage() {
  const toast = useToast();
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
      toast("Got the job text");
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
      setTimeout(() => document.getElementById("report")?.scrollIntoView({ behavior: "smooth" }), 50);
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
    toast("Analysis deleted");
  }

  const noResume = resume !== null && !resume.trim();

  return (
    <div>
      <PageHeader title="Check a job" subtitle="Paste a job description. Get your fit score, ATS score and what to fix." />

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          {noResume && (
            <div className="flex items-start gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Add your resume first. Go to the{" "}
                <Link className="font-semibold underline" href="/profile">
                  Resume page
                </Link>
                .
              </span>
            </div>
          )}

          <div className="card space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="a-title">Job title</label>
                <input id="a-title" className="input" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="Data Analyst" />
              </div>
              <div>
                <label className="label" htmlFor="a-company">Company</label>
                <input id="a-company" className="input" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Acme" />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="a-url">Job link (optional)</label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input id="a-url" className="input pl-9" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
                </div>
                <button className="btn-secondary whitespace-nowrap" onClick={fetchUrl} disabled={busy !== null || !url.trim()}>
                  {busy === "fetch" && <Spinner />} Get text
                </button>
              </div>
              <p className="mt-1.5 text-xs text-slate-400">Some sites, like LinkedIn, block this. Then paste the text below.</p>
            </div>
            <div>
              <div className="flex items-baseline justify-between">
                <label className="label" htmlFor="a-jd">Job description</label>
                {jdText && <span className="text-xs tabular-nums text-slate-400">{jdText.trim().split(/\s+/).length} words</span>}
              </div>
              <textarea id="a-jd" className="textarea h-60" value={jdText} onChange={(e) => setJdText(e.target.value)} placeholder="Paste the full job description here…" />
            </div>
            {err && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{err}</div>}
            <button className="btn-primary w-full py-3 sm:w-auto" onClick={analyze} disabled={busy !== null || !jdText.trim() || !resume?.trim()}>
              {busy === "analyze" ? <Spinner /> : <Sparkles className="h-4 w-4" />}
              {busy === "analyze" ? "Checking your fit… (about 20 seconds)" : "Check my fit"}
            </button>
          </div>
        </div>

        <aside className="space-y-6">
          <div className="card">
            <h2 className="font-semibold text-slate-900">What you get</h2>
            <ul className="mt-3 space-y-2.5 text-sm text-slate-600">
              {[
                ["Fit score", "How well your resume matches, out of 100."],
                ["ATS score", "How likely a resume filter passes you."],
                ["Fixes", "Missing keywords and better bullet points."],
                ["Cover letter", "A draft you can edit in one click."],
              ].map(([t, d]) => (
                <li key={t} className="flex gap-2.5">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
                  <span>
                    <b className="text-slate-900">{t}.</b> {d}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="card p-0">
            <h2 className="px-5 pt-5 font-semibold text-slate-900">Past checks</h2>
            {history.length === 0 ? (
              <p className="px-5 pb-5 pt-2 text-sm text-slate-500">Your past checks show up here.</p>
            ) : (
              <ul className="mt-2 max-h-[420px] overflow-y-auto pb-2">
                {history.map((a) => (
                  <li key={a.id} className="group flex items-center gap-3 px-5 py-2.5 hover:bg-slate-50">
                    <Initial name={a.company || a.job_title} />
                    <Link href={`/analyze/${a.id}`} className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-slate-900">{a.job_title || "Untitled role"}</div>
                      <div className="truncate text-xs text-slate-500">
                        {a.company || "No company"} · {new Date(a.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                      </div>
                    </Link>
                    <span className={`rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums ${scoreTone(a.fit)}`} title="Fit score">
                      {a.fit}
                    </span>
                    <button
                      className="rounded-lg p-1 text-slate-300 opacity-0 transition hover:bg-red-50 hover:text-red-600 group-hover:opacity-100"
                      onClick={() => remove(a.id)}
                      aria-label="Delete"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                    <ChevronRight className="h-4 w-4 text-slate-300" />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>

      {result && (
        <div id="report" className="mt-8 scroll-mt-20">
          <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-brand-700">
            <ScanSearch className="h-4 w-4" /> Your result
          </div>
          <ReportView key={result.analysis.id} analysis={result.analysis} usage={result.usage} />
        </div>
      )}
    </div>
  );
}
