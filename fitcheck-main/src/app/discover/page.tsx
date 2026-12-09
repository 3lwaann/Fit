"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { JobPosting } from "@/lib/types";

interface Analyzed {
  id: number;
  fit: number;
  coverage: number;
}

export default function DiscoverPage() {
  const [what, setWhat] = useState("");
  const [where, setWhere] = useState("");
  const [salaryMin, setSalaryMin] = useState("");
  const [jobs, setJobs] = useState<JobPosting[]>([]);
  const [searching, setSearching] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);

  // job.id -> analysis result; and which job is currently analyzing
  const [results, setResults] = useState<Record<string, Analyzed>>({});
  const [analyzing, setAnalyzing] = useState<string | null>(null);
  const [sortByFit, setSortByFit] = useState(false);

  useEffect(() => {
    fetch("/api/persona")
      .then((r) => r.json())
      .then((d) => {
        if (d.persona?.target_titles) setWhat(d.persona.target_titles);
      })
      .catch(() => {});
  }, []);

  async function search() {
    setSearching(true);
    setErr(null);
    setSearched(true);
    setResults({});
    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ what, where, salaryMin: salaryMin || undefined }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Search failed");
      setJobs(d.jobs);
    } catch (e) {
      setErr((e as Error).message);
      setJobs([]);
    } finally {
      setSearching(false);
    }
  }

  async function analyze(job: JobPosting) {
    setAnalyzing(job.id);
    setErr(null);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jdText: job.description,
          jobTitle: job.title,
          company: job.company,
          sourceUrl: job.url || null,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Analysis failed");
      setResults((prev) => ({
        ...prev,
        [job.id]: { id: d.id, fit: d.report.score.fit, coverage: d.report.score.mustHaveCoverage },
      }));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setAnalyzing(null);
    }
  }

  const ordered = sortByFit
    ? [...jobs].sort((a, b) => (results[b.id]?.fit ?? -1) - (results[a.id]?.fit ?? -1))
    : jobs;

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Find jobs</h1>
        <p className="text-sm text-slate-500">
          Searches the Adzuna job board with your persona&apos;s target titles. Listing is free;
          analyzing a job is the only step that uses a Gemini request — so analyze the ones you care about.
        </p>
      </header>

      <div className="card space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-1">
            <label className="label">Title / keywords</label>
            <input className="input" value={what} onChange={(e) => setWhat(e.target.value)} placeholder="e.g. Data Analyst" />
          </div>
          <div>
            <label className="label">Location</label>
            <input className="input" value={where} onChange={(e) => setWhere(e.target.value)} placeholder="e.g. London" />
          </div>
          <div>
            <label className="label">Salary floor (optional)</label>
            <input className="input" type="number" value={salaryMin} onChange={(e) => setSalaryMin(e.target.value)} placeholder="e.g. 40000" />
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button className="btn-primary" onClick={search} disabled={searching || !what.trim()}>
            {searching ? "Searching…" : "Search jobs"}
          </button>
          {jobs.length > 0 && (
            <label className="flex items-center gap-1.5 text-sm text-slate-600">
              <input type="checkbox" checked={sortByFit} onChange={(e) => setSortByFit(e.target.checked)} />
              Sort analyzed by fit
            </label>
          )}
        </div>
        {err && <p className="text-sm text-red-600">{err}</p>}
        <p className="text-[11px] text-slate-400">
          LinkedIn and other sites that prohibit automated access aren&apos;t supported — paste their
          URL or text into the <Link href="/analyze" className="underline">Analyze</Link> screen instead.
        </p>
      </div>

      {searched && !searching && jobs.length === 0 && !err && (
        <div className="card text-sm text-slate-500">No jobs found. Try broader keywords or a different location.</div>
      )}

      {jobs.length > 0 && (
        <div className="space-y-3">
          {ordered.map((job) => {
            const r = results[job.id];
            return (
              <div key={job.id} className="card">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold text-slate-900">{job.title}</h3>
                    <div className="text-sm text-slate-600">
                      {job.company || "—"}
                      {job.location && <span className="text-slate-400"> · {job.location}</span>}
                      {job.salary && <span className="text-slate-400"> · {job.salary}</span>}
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm text-slate-500">{job.description.slice(0, 220)}…</p>
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                      {job.url && (
                        <a href={job.url} target="_blank" rel="noopener noreferrer" className="text-sky-700 underline">
                          View posting ↗
                        </a>
                      )}
                      {r && (
                        <Link href={`/analyze/${r.id}`} className="text-sky-700 underline">
                          View full analysis →
                        </Link>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-2">
                    {r ? (
                      <div className="text-right">
                        <div className={`text-lg font-bold ${r.fit >= 75 ? "text-green-700" : r.fit >= 50 ? "text-amber-700" : "text-red-700"}`}>
                          {r.fit}
                          <span className="text-xs font-normal text-slate-400"> / 100</span>
                        </div>
                        <div className="text-[11px] text-slate-500">must-have {r.coverage}%</div>
                      </div>
                    ) : (
                      <button
                        className="btn-secondary"
                        disabled={analyzing !== null || !job.description.trim()}
                        onClick={() => analyze(job)}
                      >
                        {analyzing === job.id ? "Analyzing…" : "Analyze fit"}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
