"use client";

import { toUrl } from "@/lib/url";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  ClipboardPaste,
  FileText,
  Link2,
  MapPin,
  ScanSearch,
  Search,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import { CompanyLogo } from "@/components/CompanyLogo";
import { LoadingBlock, PageHeader, Spinner, useToast } from "@/components/ui";
import { deleteAnalysis, getResume, listAnalyses, post, saveAnalysis, type AnalysisSummary } from "@/lib/db";
import { rememberLogo } from "@/lib/logoCache";
import dynamic from "next/dynamic";
import type { AnalysisReport, SavedAnalysis, UsageInfo } from "@/lib/types";

// The report brings the PDF maker and the tailoring library with it, so it loads only when there is one to show.
const ReportView = dynamic(() => import("@/components/ReportView").then((m) => m.ReportView), { loading: () => <LoadingBlock /> });

const scoreTone = (n: number) =>
  n >= 75 ? "bg-emerald-50 text-emerald-700" : n >= 50 ? "bg-amber-50 text-amber-700" : "bg-rose-50 text-rose-700";

const isUrl = (s: string) => toUrl(s) !== null;

const STEPS = ["Reading the job", "Finding each requirement", "Matching your experience", "Scoring your fit"];

interface Fetched {
  text: string;
  title: string;
  company: string;
  location: string;
  source: string;
  link: string;
  logoData?: string | null;
}

export default function AnalyzePage() {
  const toast = useToast();
  const [mode, setMode] = useState<"link" | "text">("link");
  const [jobTitle, setJobTitle] = useState("");
  const [company, setCompany] = useState("");
  const [url, setUrl] = useState("");
  const [jdText, setJdText] = useState("");
  const [meta, setMeta] = useState<{ location: string; source: string } | null>(null);
  const [showJd, setShowJd] = useState(false);
  const [resume, setResume] = useState<{ text: string; file: string | null } | null>(null);
  const [history, setHistory] = useState<AnalysisSummary[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<"fetch" | "analyze" | null>(null);
  const [step, setStep] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [linkErr, setLinkErr] = useState<string | null>(null);
  const [result, setResult] = useState<{ analysis: SavedAnalysis; usage: UsageInfo } | null>(null);

  useEffect(() => {
    getResume()
      .then((r) => setResume({ text: r.resume_text, file: r.file_name }))
      .catch((e) => setErr(e.message));
    listAnalyses().then(setHistory).catch(() => {});
    // Coming from a job in the tracker: its link, or its name when there is no link to read.
    const p = new URLSearchParams(window.location.search);
    if (![...p.keys()].length) return;
    window.history.replaceState(null, "", window.location.pathname);
    setCompany(p.get("company") ?? "");
    setJobTitle(p.get("title") ?? "");
    if (toUrl(p.get("link") ?? "")) fetchUrl(p.get("link")!);
    else setMode("text");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Move the progress steps along while the check runs.
  useEffect(() => {
    if (busy !== "analyze") return;
    setStep(0);
    const t = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 5000);
    return () => clearInterval(t);
  }, [busy]);

  async function fetchUrl(raw: string) {
    const link = toUrl(raw);
    if (!link) return;
    setUrl(link);
    setBusy("fetch");
    setLinkErr(null);
    try {
      const d = await post<Fetched>("/api/fetch-jd", { url: link.trim() });
      setJdText(d.text);
      setJobTitle((t) => d.title || t);
      setCompany((c) => d.company || c);
      setMeta({ location: d.location, source: d.source });
      if (d.link) setUrl(d.link);
      rememberLogo(d.company, d.link || link, d.logoData);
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
    setMeta(null);
    setShowJd(false);
    setLinkErr(null);
    setErr(null);
    setResult(null);
  }

  async function analyze() {
    setBusy("analyze");
    setErr(null);
    try {
      const d = await post<{ report: AnalysisReport; usage: UsageInfo }>("/api/analyze", { jdText, resumeText: resume?.text });
      const analysis = await saveAnalysis({ job_title: jobTitle, company, jd_text: jdText, source_url: url || null, report: d.report });
      setResult({ analysis, usage: d.usage });
      window.scrollTo({ top: 0, behavior: "smooth" });
      setHistory(await listAnalyses());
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
  const ready = words >= 30 && !!resume?.text.trim();
  const fetched = mode === "link" && meta !== null;

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? history.filter((a) => `${a.job_title} ${a.company}`.toLowerCase().includes(s)) : history;
  }, [history, q]);

  // ── After a check: the result takes the whole page ─────────────────────
  if (result) {
    return (
      <div>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <button className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-slate-900" onClick={reset}>
            <ArrowLeft className="h-3.5 w-3.5" /> Check another job
          </button>
          <span className="text-xs text-slate-500">Saved to your past checks</span>
        </div>
        <ReportView key={result.analysis.id} analysis={result.analysis} usage={result.usage} />
      </div>
    );
  }

  return (
    <div>
      <PageHeader icon={ScanSearch} eyebrow="Job check" title="Analyze & Tailor" subtitle="See how well you fit a job, fix what's weak, and download a tailored resume." />

      {/* How it works: three columns, each under its own short rule, numbered in a ring. */}
      <ol className="mb-8 hidden gap-6 sm:grid sm:grid-cols-3">
        {[
          ["Add the job", "Paste a link or the text."],
          ["See your fit", "Scores, quick wins and gaps."],
          ["Tailor and download", "An ATS friendly PDF resume."],
        ].map(([title, text], i) => (
          <li key={i} className="border-t border-slate-200 pt-4">
            <span className="flex h-6 w-6 items-center justify-center rounded-full border border-slate-200 bg-white font-mono text-xs text-slate-900">{i + 1}</span>
            <div className="mt-3 text-sm font-semibold text-slate-900">{title}</div>
            <div className="mt-1 text-sm text-slate-500">{text}</div>
          </li>
        ))}
      </ol>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-6">
        <div className="card relative space-y-6">
          {busy === "analyze" && <Progress step={step} />}

          {/* Resume status */}
          {noResume ? (
            <div className="flex items-start gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <AlertTriangle className="mt-1 h-3.5 w-3.5 shrink-0" />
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
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span className="min-w-0 truncate">
                  Using your <b className="font-semibold text-slate-900">profile</b>
                </span>
                <Link href="/profile" className="ml-auto shrink-0 font-semibold text-brand-600 hover:underline">
                  Edit
                </Link>
              </div>
            )
          )}

          {/* How to add the job */}
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1" role="tablist" aria-label="How to add the job">
            {(
              [
                ["link", "Paste a link", Link2],
                ["text", "Paste the text", ClipboardPaste],
              ] as const
            ).map(([m, label, Icon]) => (
              <button
                key={m}
                role="tab"
                aria-selected={mode === m}
                onClick={() => setMode(m)}
                className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold transition ${
                  mode === m ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-900"
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {label}
              </button>
            ))}
          </div>

          {mode === "link" &&
            (fetched ? (
              <div className="animate-fade-up rounded-2xl border border-slate-100 bg-slate-50/70 p-4">
                <div className="flex items-start gap-3">
                  <CompanyLogo name={company} link={url} size={48} />
                  <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
                    <input className="input py-2 font-semibold" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="Job title" aria-label="Job title" />
                    <input className="input py-2" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Company" aria-label="Company" />
                  </div>
                  <button className="btn-ghost shrink-0 p-2" onClick={reset} aria-label="Use a different job">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                  {meta?.location && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" /> {meta.location}
                    </span>
                  )}
                  {meta?.source && <span>From {meta.source}</span>}
                  <span className={words < 30 ? "text-amber-700" : ""}>{words} words found</span>
                  <button className="font-semibold text-brand-600 hover:text-brand-800" onClick={() => setShowJd((v) => !v)}>
                    {showJd ? "Hide description" : "View or edit description"}
                  </button>
                </div>
                {showJd && (
                  <textarea className="textarea mt-3 h-56 bg-white text-sm" value={jdText} onChange={(e) => setJdText(e.target.value)} aria-label="Job description" />
                )}
              </div>
            ) : (
              <div>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Link2 className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                    <input
                      className="input py-3 pl-10 text-base"
                      value={url}
                      autoFocus
                      onChange={(e) => setUrl(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && fetchUrl(url)}
                      onPaste={(e) => {
                        const t = toUrl(e.clipboardData.getData("text")) ?? "";
                        if (t) {
                          e.preventDefault();
                          setUrl(t);
                          fetchUrl(t);
                        }
                      }}
                      placeholder="Paste a job link"
                      inputMode="url"
                      autoCapitalize="off"
                      spellCheck={false}
                      aria-label="Job link"
                    />
                  </div>
                  <button className="btn-primary whitespace-nowrap px-5" onClick={() => fetchUrl(url)} disabled={busy !== null || !isUrl(url)}>
                    {busy === "fetch" ? <Spinner /> : <Search className="h-3.5 w-3.5" />} Get job
                  </button>
                </div>
                <p className="mt-2 text-xs text-slate-500">LinkedIn, Indeed, Bayt, Greenhouse, Lever, Workday, company career pages and more.</p>
                {linkErr && (
                  <div key={linkErr} className="mt-3 flex animate-shake flex-wrap items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> {linkErr}
                    <button className="font-semibold underline" onClick={() => setMode("text")}>
                      Paste the text instead
                    </button>
                  </div>
                )}
              </div>
            ))}

          {mode === "text" && (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <input className="input" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="Job title" aria-label="Job title" />
                <div className="flex items-center gap-2">
                  <CompanyLogo name={company} size={40} />
                  <input className="input" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Company" aria-label="Company" />
                </div>
              </div>
              <div className="relative">
                <textarea
                  className="textarea h-64"
                  value={jdText}
                  onChange={(e) => setJdText(e.target.value)}
                  placeholder="Copy the whole job post (duties, requirements, skills) and paste it here."
                  aria-label="Job description"
                />
                <span className={`absolute bottom-3 right-3 rounded-md bg-white/90 px-2 text-xs tabular-nums ${words && words < 30 ? "text-amber-600" : "text-slate-500"}`}>
                  {words} words
                </span>
              </div>
            </div>
          )}

          {err && <div className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{err}</div>}
          <button className="btn-accent w-full py-4 text-base" onClick={analyze} disabled={busy !== null || !ready}>
            <Sparkles className="h-5 w-5" /> Analyze my fit
          </button>
          {!ready && !noResume && (
            <p className="-mt-2 text-center text-xs text-slate-500">
              {mode === "link" ? "Paste a job link to start." : "Paste at least 30 words of the job post."}
            </p>
          )}
        </div>

        {/* Past checks */}
        <aside className="card p-0 lg:sticky lg:top-20">
          <div className="flex items-baseline justify-between px-5 pt-5 sm:px-6 sm:pt-6">
            <h3>Past checks</h3>
            <span className="text-xs text-slate-500">{history.length}</span>
          </div>
          {history.length > 5 && (
            <div className="relative mx-5 mt-4 sm:mx-6">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input className="input py-2 pl-8 text-sm" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search past checks" />
            </div>
          )}
          {history.length === 0 ? (
            <div className="flex flex-col items-center px-6 pb-8 pt-6 text-center">
              <FileText className="h-8 w-8 text-slate-300" />
              <p className="mt-2 text-sm text-slate-500">Your checks show up here, with their tailored resumes.</p>
            </div>
          ) : (
            <ul className="mt-4 max-h-[calc(100vh-14rem)] divide-y divide-slate-100 overflow-y-auto border-t border-slate-100 pb-2">
              {shown.map((a) => (
                <li key={a.id} className="group flex items-center gap-3 px-5 py-3 hover:bg-slate-50 sm:px-6">
                  <CompanyLogo name={a.company || a.job_title} />
                  <Link href={`/analyze/${a.id}`} className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-slate-900">{a.job_title || "Untitled role"}</div>
                    <div className="truncate text-xs text-slate-500">
                      {a.company || "No company"} · {new Date(a.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                    </div>
                  </Link>
                  <span className={`rounded-md px-2 py-1 text-xs font-semibold tabular-nums ${scoreTone(a.fit)}`} title="Fit score">
                    {a.fit}
                  </span>
                  <button
                    className="rounded-lg p-1 text-slate-300 opacity-0 transition hover:bg-rose-50 hover:text-rose-600 focus:opacity-100 group-hover:opacity-100"
                    onClick={() => remove(a.id)}
                    aria-label="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
                </li>
              ))}
              {shown.length === 0 && <li className="px-5 py-3 text-sm text-slate-500">No match.</li>}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}

function Progress({ step }: { step: number }) {
  return (
    <div className="absolute inset-0 z-10 !mt-0 flex flex-col items-center justify-center rounded-[inherit] bg-white/95 px-6 backdrop-blur-sm">
      <Spinner className="h-8 w-8 text-brand-600" />
      <p className="mt-3 font-semibold text-slate-900">Analyzing your fit</p>
      <p className="text-xs text-slate-500">Usually 20 to 30 seconds</p>
      <ol className="mt-5 space-y-2 text-sm">
        {STEPS.map((s, i) => (
          <li key={s} className={`flex items-center gap-2 transition ${i <= step ? "text-slate-900" : "text-slate-300"}`}>
            {i < step ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
            ) : i === step ? (
              <Spinner className="h-3.5 w-3.5 text-brand-600" />
            ) : (
              <span className="h-3.5 w-3.5 rounded-full border-2 border-slate-200" />
            )}
            {s}
          </li>
        ))}
      </ol>
    </div>
  );
}
