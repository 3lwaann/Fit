"use client";

import { useEffect, useState } from "react";
import { ReportView } from "@/components/ReportView";
import { getAnalysis, getPersona, getResume, post, saveAnalysis } from "@/lib/store";
import type { AnalysisReport, SavedAnalysis, UsageInfo } from "@/lib/types";

export default function AnalyzePage() {
  const [jobTitle, setJobTitle] = useState("");
  const [company, setCompany] = useState("");
  const [url, setUrl] = useState("");
  const [jdText, setJdText] = useState("");
  const [hasResume, setHasResume] = useState<boolean | null>(null);

  const [fetching, setFetching] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const [result, setResult] = useState<{ analysis: SavedAnalysis; usage: UsageInfo } | null>(null);

  useEffect(() => setHasResume(Boolean(getResume().text.trim())), []);

  async function fetchUrl() {
    if (!url.trim()) return;
    setFetching(true);
    setErr(null);
    try {
      setJdText((await post<{ text: string }>("/api/fetch-jd", { url })).text);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setFetching(false);
    }
  }

  async function analyze() {
    setAnalyzing(true);
    setErr(null);
    setResult(null);
    try {
      const d = await post<{ report: AnalysisReport; usage: UsageInfo }>("/api/analyze", {
        jdText,
        resumeText: getResume().text,
        persona: getPersona(),
      });
      const id = saveAnalysis({ jobTitle, company, jdText, sourceUrl: url || null, report: d.report });
      setResult({ analysis: getAnalysis(id)!, usage: d.usage });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setAnalyzing(false);
    }
  }

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Analyze a job</h1>
        <p className="text-sm text-slate-500">
          Paste a job description or fetch it from a URL, then check compatibility against your saved
          resume. Each analysis sends your resume + the JD to the LLM and costs a small amount of tokens.
        </p>
      </header>

      {hasResume === false && (
        <div className="rounded bg-amber-50 px-3 py-2 text-sm text-amber-800">
          No resume saved yet. Add one on the <a className="underline" href="/profile">Profile</a> screen first.
        </div>
      )}

      <div className="card space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">Job title</label>
            <input className="input" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="e.g. Senior Analyst" />
          </div>
          <div>
            <label className="label">Company</label>
            <input className="input" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="e.g. Acme Corp" />
          </div>
        </div>

        <div>
          <label className="label">Job posting URL (optional)</label>
          <div className="flex gap-2">
            <input className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
            <button className="btn-secondary whitespace-nowrap" onClick={fetchUrl} disabled={fetching || !url.trim()}>
              {fetching ? "Fetching…" : "Fetch JD"}
            </button>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            If a page can&apos;t be fetched (JS-rendered or login-walled), paste the text below instead — we never invent content.
          </p>
        </div>

        <div>
          <label className="label">Job description text</label>
          <textarea
            className="textarea h-64"
            value={jdText}
            onChange={(e) => setJdText(e.target.value)}
            placeholder="Paste the full job description here…"
          />
          <div className="mt-1 text-xs text-slate-400">{jdText.length} characters</div>
        </div>

        <button className="btn-primary" onClick={analyze} disabled={analyzing || !jdText.trim() || hasResume === false}>
          {analyzing ? "Analyzing… (this calls the LLM)" : "Analyze Compatibility"}
        </button>
        {err && <p className="text-sm text-red-600">{err}</p>}
      </div>

      {result && (
<ReportView key={result.analysis.id} analysis={result.analysis} usage={result.usage} />
      )}
    </div>
  );
}
