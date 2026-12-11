"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, ChevronRight, FileText, Link2, ScanSearch, Sparkles, Trash2, X } from "lucide-react";
import { ReportView } from "@/components/ReportView";
import { CompanyLogo } from "@/components/CompanyLogo";
import { PageHeader, Spinner, useToast } from "@/components/ui";
import { deleteAnalysis, getResume, listAnalyses, post, saveAnalysis, type AnalysisSummary } from "@/lib/db";
import type { AnalysisReport, SavedAnalysis, UsageInfo } from "@/lib/types";

const scoreTone = (n: number) =>
  n >= 75 ? "bg-emerald-50 text-emerald-700" : n >= 50 ? "bg-amber-50 text-amber-700" : "bg-rose-50 text-rose-700";

const isUrl = (s: string) => /^https?:\/\/\S+$/i.test(s.trim());

export default function AnalyzePage() {
  const toast = useToast();
  const [jobTitle, setJobTitle] = useState("");
  const [company, setCompany] = useState("");
  const [url, setUrl] = useState("");
  const [jdText, setJdText] = useState("");
  const [fetched, setFetched] = useState(false);
  const [resume, setResume] = useState<{ text: string; file: string | null } | null>(null);
  const [history, setHistory] = useState<AnalysisSummary[]>([]);
  const [busy, setBusy] = useState<"fetch" | "analyze" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [linkErr, setLinkErr] = useState<string | null>(null);
  const [result, setResult] = useState<{ analysis: SavedAnalysis; usage: UsageInfo } | null>(null);

  useEffect(() => {
    getResume()
      .then((r) => setResume({ text: r.resume_text, file: r.file_name }))
      .catch((e) => setErr(e.message));
    listAnalyses().then(setHistory).catch(() => {});
  }, []);

  async function fetchUrl(link: string) {
    if (!isUrl(link)) return;
    setBusy("fetch");
    setLinkErr(null);
    try {
      const d = await post<{ text: string; title: string; company: string }>("/api/fetch-jd", { url: link.trim() });
      setJdText(d.text);
      if (d.title) setJobTitle(d.title);
      if (d.company) setCompany(d.company);
      setFetched(true);
    } catch (e) {
      setLinkErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  function reset() {
    setUrl("");
    setJdText("");
    setJobTitle("");
    setCompany("");
    setFetched(false);
    setLinkErr(null);
    setResult(null);
  }

  async function analyze() {
    setBusy("analyze");
    setErr(null);
    setResult(null);
    try {
      const d = await post<{ report: AnalysisReport; usage: UsageInfo }>("/api/analyze", { jdText, resumeText: resume?.text });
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
    if (!confirm("Delete this check?")) return;
    await deleteAnalysis(id);
    setHistory((h) => h.filter((a) => a.id !== id));
    toast("Deleted");
  }

  const noResume = resume !== null && !resume.text.trim();
  const words = jdText.trim() ? jdText.trim().split(/\s+/).length : 0;

  return (
    <div>
      <PageHeader title="Check a job" subtitle="See how well you fit, what to fix, and get a tailored resume." />

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          {/* Resume status */}
          {noResume ? (
            <div className="flex items-start gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                First, add your resume on the{" "}
                <Link className="font-semibold underline" href="/profile">
                  Resume page
                </Link>
                .
              </span>
            </div>
          ) : (
            resume && (
              <div className="flex items-center gap-2 text-sm text-slate-500">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                Using your resume{resume.file ? ` (${resume.file})` : ""}.
                <Link href="/profile" className="font-medium text-indigo-600 hover:text-indigo-800">
                  Change
                </Link>
              </div>
            )
          )}

          <div className="card space-y-4">
            {fetched ? (
              <div className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3">
                <CompanyLogo name={company} link={url} size={44} />
                <div className="grid min-w-0 flex-1 gap-1 sm:grid-cols-2 sm:gap-3">
                  <input className="input py-1.5 font-semibold" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="Job title" aria-label="Job title" />
                  <input className="input py-1.5" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Company" aria-label="Company" />
                </div>
                <button className="btn-ghost shrink-0" onClick={reset} aria-label="Start over">
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div>
                <label className="label" htmlFor="a-url">
                  <span className="mr-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-indigo-600 text-[11px] font-bold text-white">1</span>
                  Paste the job link
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="a-url"
                      className="input pl-9"
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      onPaste={(e) => {
                        const t = e.clipboardData.getData("text").trim();
                        if (isUrl(t)) {
                          e.preventDefault();
                          setUrl(t);
                          fetchUrl(t);
                        }
                      }}
                      placeholder="LinkedIn or any job page"
                    />
                  </div>
                  <button className="btn-secondary whitespace-nowrap" onClick={() => fetchUrl(url)} disabled={busy !== null || !isUrl(url)}>
                    {busy === "fetch" && <Spinner />} Get job
                  </button>
                </div>
                {linkErr && <p className="mt-1.5 text-xs text-amber-700">{linkErr}</p>}
              </div>
            )}

            <div>
              <div className="flex items-baseline justify-between">
                <label className="label" htmlFor="a-jd">
                  {fetched ? (
                    <span className="flex items-center gap-1.5">
                      <FileText className="h-4 w-4 text-slate-400" /> Job description
                    </span>
                  ) : (
                    <>or paste the job description</>
                  )}
                </label>
                {words > 0 && <span className="text-xs tabular-nums text-slate-400">{words} words</span>}
              </div>
              <textarea
                id="a-jd"
                className={`textarea ${fetched ? "h-40" : "h-52"}`}
                value={jdText}
                onChange={(e) => setJdText(e.target.value)}
                placeholder="Paste the full job description here…"
              />
              {!fetched && jdText.trim() && (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <input className="input" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="Job title (optional)" aria-label="Job title" />
                  <input className="input" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Company (optional)" aria-label="Company" />
                </div>
              )}
            </div>

            {err && <div className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{err}</div>}
            <button
              className="btn-primary w-full py-3 text-base"
              onClick={analyze}
              disabled={busy !== null || words < 30 || !resume?.text.trim()}
            >
              {busy === "analyze" ? <Spinner /> : <Sparkles className="h-5 w-5" />}
              {busy === "analyze" ? "Checking your fit… about 20 seconds" : "Check my fit"}
            </button>
          </div>
        </div>

        <aside>
          <div className="card p-0">
            <h2 className="px-5 pt-5 font-semibold text-slate-900">Past checks</h2>
            {history.length === 0 ? (
              <p className="px-5 pb-5 pt-2 text-sm text-slate-500">Your past checks show up here.</p>
            ) : (
              <ul className="mt-2 max-h-[520px] overflow-y-auto pb-2">
                {history.map((a) => (
                  <li key={a.id} className="group flex items-center gap-3 px-5 py-2.5 hover:bg-slate-50">
                    <CompanyLogo name={a.company || a.job_title} />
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
                      className="rounded-lg p-1 text-slate-300 opacity-0 transition hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100"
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
          <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-indigo-700">
            <ScanSearch className="h-4 w-4" /> Your result
          </div>
          <ReportView key={result.analysis.id} analysis={result.analysis} usage={result.usage} />
        </div>
      )}
    </div>
  );
}
