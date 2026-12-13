"use client";

import { canonicalSource } from "@/lib/source";
import { usePersistent } from "@/lib/usePersistent";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Papa from "papaparse";
import { ArrowDown, ArrowUp, ArrowUpDown, Download, ExternalLink, FileSpreadsheet, ListChecks, MapPin, Pencil, Plus, Search, SlidersHorizontal, Trash2, Upload, X } from "lucide-react";
import { deleteJob, getBank, getResume, importJobs, listAnalyses, listJobs, updateJob, type AnalysisSummary } from "@/lib/db";
import { buildFitProfile, estimateFit, fitReason, type FitLabel, type FitProfile } from "@/lib/fitScore";
import Link from "next/link";
import { RESPONSES, ROLE_TYPES, STAGES, companySummary, roleCategory, jobsToCsv, rowsToJobs, type Job, type JobInput } from "@/lib/tracker";
import { gotOffer, reachedAssessment, reachedInterview } from "@/lib/insights";
import { EmptyState, LoadingBlock, Modal, PageHeader, Spinner, useToast } from "@/components/ui";
import { CompanyLogo } from "@/components/CompanyLogo";
import { CompanyDetails } from "@/components/CompanyDetails";
import { JOBS_CHANGED, JobForm, today, useAddJob } from "@/components/JobForm";

const RESPONSE_STYLE: Record<string, string> = {
  "No response": "bg-slate-100 text-slate-700",
  "Called for interview": "bg-brand-50 text-brand-700",
  Offer: "bg-emerald-50 text-emerald-700",
  Rejected: "bg-red-50 text-red-700",
  "Not interested": "bg-amber-50 text-amber-700",
  Other: "bg-sky-50 text-sky-700",
};

const STAGE_STYLE: Record<string, string> = {
  None: "bg-white text-slate-400 ring-1 ring-slate-200",
  Assessment: "bg-brand-50 text-brand-700",
  Interview: "bg-amber-50 text-amber-700",
  Other: "bg-sky-50 text-sky-700",
};

type SortKey = "company" | "date" | "source" | "response" | "stage" | "fit";
type Sort = { key: SortKey; dir: 1 | -1 };
const SORTS: { value: string; label: string }[] = [
  { value: "date:-1", label: "Newest first" },
  { value: "date:1", label: "Oldest first" },
  { value: "company:1", label: "Company A to Z" },
  { value: "company:-1", label: "Company Z to A" },
  { value: "response:-1", label: "Response (best first)" },
  { value: "stage:-1", label: "Stage (furthest first)" },
  { value: "source:1", label: "Source A to Z" },
  { value: "fit:-1", label: "Fit (best first)" },
];

/** A job's fit: the score from a full check when there is one, else the quick estimate. */
type Fit = { score: number; label: FitLabel; exact: boolean; reason: string };
const FIT_STYLE: Record<FitLabel, string> = {
  High: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  Moderate: "bg-amber-50 text-amber-700 ring-amber-200",
  Low: "bg-slate-100 text-slate-600 ring-slate-200",
};

function FitBadge({ fit, noResume }: { fit?: Fit; noResume?: boolean }) {
  if (!fit)
    return (
      <span className="text-xs text-slate-400" title={noResume ? "Add your resume on the Profile page to see fit." : "The job title is too general to score."}>
        n/a
      </span>
    );
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[12px] font-semibold tabular-nums ring-1 ring-inset ${FIT_STYLE[fit.label]}`}
      title={fit.reason}
    >
      {fit.score}
      {!fit.exact && <span className="font-sans text-[10px] font-medium opacity-70">est.</span>}
    </span>
  );
}

function compare(a: Job, b: Job, { key, dir }: Sort, fits?: Map<string, Fit>): number {
  let x: number;
  if (key === "fit") {
    // Jobs without a score always go last.
    const fa = fits?.get(a.id)?.score ?? -1;
    const fb = fits?.get(b.id)?.score ?? -1;
    if (fa < 0 || fb < 0) return fa >= 0 ? -1 : fb >= 0 ? 1 : 0;
    x = fa - fb;
  } else if (key === "date") {
    // Jobs without a date always go last.
    if (!a.date_applied || !b.date_applied) return a.date_applied ? -1 : b.date_applied ? 1 : 0;
    x = a.date_applied.localeCompare(b.date_applied);
  } else if (key === "response") {
    const rank = ["Not interested", "Rejected", "No response", "Called for interview", "Offer"];
    x = rank.indexOf(a.response) - rank.indexOf(b.response);
  } else if (key === "stage") {
    x = STAGES.indexOf(a.stage as (typeof STAGES)[number]) - STAGES.indexOf(b.stage as (typeof STAGES)[number]);
  } else {
    const k = key === "company" ? "company" : "source";
    x = (a[k] || "\uffff").localeCompare(b[k] || "\uffff", undefined, { sensitivity: "base" });
  }
  return x * dir || b.created_at.localeCompare(a.created_at);
}

type Filters = { role: string; source: string; location: string; response: string; stage: string; from: string; to: string };
const NO_FILTERS: Filters = { role: "", source: "", location: "", response: "", stage: "", from: "", to: "" };
const uniq = (vals: string[]) => Array.from(new Set(vals.map((v) => v.trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b));

type Filter = "all" | "waiting" | "progress" | "offer" | "rejected" | "saved";
const FILTERS: { value: Filter; label: string; test: (j: Job) => boolean }[] = [
  { value: "all", label: "All", test: () => true },
  { value: "waiting", label: "Waiting", test: (j) => j.status === "Applied" && j.response === "No response" && j.stage === "None" },
  { value: "progress", label: "Interviewing", test: (j) => reachedInterview(j) || reachedAssessment(j) },
  { value: "offer", label: "Offers", test: gotOffer },
  { value: "rejected", label: "Rejected", test: (j) => j.response === "Rejected" },
  { value: "saved", label: "Not applied yet", test: (j) => j.status !== "Applied" },
];

const DOT: Record<string, string> = {
  Waiting: "bg-slate-300",
  "Not applied": "bg-amber-400",
  "Called for interview": "bg-brand-500",
  Interview: "bg-brand-500",
  Assessment: "bg-sky-500",
  Offer: "bg-emerald-500",
  Rejected: "bg-red-500",
  "Not interested": "bg-amber-500",
  Other: "bg-sky-400",
};
const DOT_TEXT: Record<string, string> = {
  Waiting: "text-slate-500",
  "Not applied": "text-amber-700",
  "Called for interview": "text-brand-700",
  Interview: "text-brand-700",
  Assessment: "text-sky-700",
  Offer: "text-emerald-700",
  Rejected: "text-red-600",
  "Not interested": "text-amber-700",
  Other: "text-sky-700",
};

const DAY = 86_400_000;
function when(d: string | null) {
  if (!d) return { date: "No date", ago: "" };
  const t = Date.parse(`${d}T00:00:00Z`);
  const days = Math.floor((Date.now() - t) / DAY);
  const date = new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const ago = days <= 0 ? "today" : days === 1 ? "yesterday" : days < 60 ? `${days} days ago` : `${Math.round(days / 30)} months ago`;
  return { date, ago };
}

/** Read a CSV or Excel file into jobs. */
async function readFile(file: File): Promise<JobInput[]> {
  if (/\.csv$/i.test(file.name)) {
    const rows = Papa.parse<unknown[]>(await file.text(), { skipEmptyLines: true }).data;
    const jobs = rowsToJobs(rows);
    if (!jobs) throw new Error("Couldn't find a header row with columns like Company and Job Title.");
    return jobs;
  }
  if (/\.xlsx$/i.test(file.name)) {
    const { default: readExcelFile } = await import("read-excel-file/browser");
    // Use the first sheet that has a recognisable header row.
    for (const sheet of await readExcelFile(file)) {
      const jobs = rowsToJobs(sheet.data as unknown[][]);
      if (jobs && jobs.length) return jobs;
    }
    throw new Error("No sheet had a header row with columns like Company and Job Title.");
  }
  throw new Error("Please choose a .csv or .xlsx file.");
}

const checkKey = (company: string, title: string) =>
  `${company}|${title}`.toLowerCase().replace(/[^a-z0-9|]+/g, "");

/** "Tailored" label linking a job to its check, with how many Master Profile items were added. */
function TailoredChip({ check }: { check?: AnalysisSummary }) {
  if (!check) return null;
  const extra = (check.bank_used?.skills.length ?? 0) + (check.bank_used?.items.length ?? 0);
  return (
    <Link
      href={`/analyze/${check.id}`}
      className="shrink-0 rounded bg-brand-50 px-1.5 text-[11px] font-medium text-brand-700 hover:bg-brand-100"
      title={extra ? `Tailored. ${extra} item${extra === 1 ? "" : "s"} added from your Master Profile.` : `Checked: fit ${check.fit}`}
    >
      {extra ? `Tailored · +${extra}` : "Checked"}
    </Link>
  );
}

export default function TrackerPage() {
  const toast = useToast();
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [checks, setChecks] = useState<Map<string, AnalysisSummary>>(new Map());
  const [profile, setProfile] = useState<FitProfile | null>(null);
  const [editing, setEditing] = useState<{ id: string; job: JobInput } | null>(null);
  const [company, setCompany] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Job | null>(null);
  const addNew = useAddJob();
  const [importing, setImporting] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = usePersistent<Filter>("jobtrak:tracker-filter", "all");
  const [busy, setBusy] = useState(false);
  const [sort, setSort] = usePersistent<Sort>("jobtrak:tracker-sort", { key: "date", dir: -1 });
  const [filters, setFilters] = usePersistent<Filters>("jobtrak:tracker-filters", NO_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  // Jakob's law: "/" jumps to search, like most sites people already use.
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key !== "/" || e.metaKey || e.ctrlKey || el.closest("input, textarea, select, [contenteditable]")) return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  const activeFilters = Object.values(filters).filter(Boolean).length;
  // Coming from Home's "Roles you apply to": open with that role filtered.
  useEffect(() => {
    const role = new URLSearchParams(window.location.search).get("role");
    if (!role) return;
    setFilters((p) => ({ ...NO_FILTERS, ...p, role }));
    setFilter("all");
    setShowFilters(true);
    window.history.replaceState(null, "", window.location.pathname);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const options = useMemo(
    () => {
      const have = new Set((jobs ?? []).map((j) => roleCategory(j.job_title)));
      return {
        roles: ROLE_TYPES.filter((r) => have.has(r)),
        sources: uniq((jobs ?? []).map((j) => canonicalSource(j.source))),
        locations: uniq((jobs ?? []).map((j) => j.location)),
      };
    },
    [jobs],
  );
  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === "date" || key === "response" || key === "stage" || key === "fit" ? -1 : 1 }));

  const reload = useCallback(async () => setJobs(await listJobs()), []);

  useEffect(() => {
    reload().catch((e) => toast(e.message, true));
    // Link jobs to past checks by company + title (newest check wins). Optional extra.
    listAnalyses()
      .then((list) => {
        const m = new Map<string, AnalysisSummary>();
        for (const a of [...list].reverse()) m.set(checkKey(a.company, a.job_title), a);
        setChecks(m);
      })
      .catch(() => {});
    // Fit scores are worked out here from your resume and Master Profile. No AI.
    Promise.all([getResume(), getBank()])
      .then(([r, bank]) => setProfile(r.resume_text.trim() ? buildFitProfile(r.resume_text, bank) : null))
      .catch(() => {});
    const p = new URLSearchParams(window.location.search);
    if (p.get("import")) setImporting(true);
    if (p.get("new") || p.get("company") || p.get("title")) {
      addNew({ company: p.get("company") ?? "", job_title: p.get("title") ?? "", link: p.get("link") ?? "" });
    }
    if ([...p.keys()].length) window.history.replaceState(null, "", "/tracker");
    const onChange = () => reload();
    window.addEventListener(JOBS_CHANGED, onChange);
    return () => window.removeEventListener(JOBS_CHANGED, onChange);
  }, [reload, toast, addNew]);

  const fits = useMemo(() => {
    const m = new Map<string, Fit>();
    for (const j of jobs ?? []) {
      const c = checks.get(checkKey(j.company, j.job_title));
      const checked = c ? Number(c.fit) : NaN;
      if (Number.isFinite(checked)) {
        const score = Math.round(checked);
        const label: FitLabel = score >= 70 ? "High" : score >= 45 ? "Moderate" : "Low";
        m.set(j.id, { score, label, exact: true, reason: `Fit ${score} from your full check of this job.` });
        continue;
      }
      const e = profile && estimateFit(j.job_title, profile);
      if (e) m.set(j.id, { score: e.score, label: e.label, exact: false, reason: `${e.label} fit (estimate). ${fitReason(e)}` });
    }
    return m;
  }, [jobs, checks, profile]);

  const counts = useMemo(
    () => Object.fromEntries(FILTERS.map((f) => [f.value, (jobs ?? []).filter(f.test).length])) as Record<Filter, number>,
    [jobs],
  );

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const test = FILTERS.find((f) => f.value === filter)!.test;
    const f = filters;
    const same = (a: string, b: string) => a.trim().toLowerCase() === b.toLowerCase();
    return (jobs ?? [])
      .filter(
        (j) =>
          test(j) &&
          (!q || [j.company, j.job_title, j.location, j.source, j.notes].some((v) => v.toLowerCase().includes(q))) &&
          (!f.role || roleCategory(j.job_title) === f.role) &&
          (!f.source || same(canonicalSource(j.source), f.source)) &&
          (!f.location || same(j.location, f.location)) &&
          (!f.response || j.response === f.response) &&
          (!f.stage || j.stage === f.stage) &&
          (!f.from || (j.date_applied ?? "") >= f.from) &&
          (!f.to || (!!j.date_applied && j.date_applied <= f.to)),
      )
      .sort((a, b) => compare(a, b, sort, fits));
  }, [jobs, query, filter, filters, sort, fits]);

  async function save() {
    if (!editing) return;
    setBusy(true);
    try {
      await updateJob(editing.id, editing.job);
      toast("Job updated");
      setEditing(null);
      await reload();
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  async function quickUpdate(j: Job, patch: Partial<JobInput>) {
    const next = { ...j, ...patch };
    setJobs((list) => list?.map((x) => (x.id === j.id ? next : x)) ?? null);
    try {
      await updateJob(j.id, next);
    } catch (e) {
      toast((e as Error).message, true);
      await reload();
    }
  }

  async function remove(j: Job) {
    if (!confirm(`Delete ${j.job_title || "this job"} at ${j.company || "this company"}?`)) return;
    setJobs((list) => list?.filter((x) => x.id !== j.id) ?? null);
    try {
      await deleteJob(j.id);
      toast("Job deleted");
    } catch (e) {
      toast((e as Error).message, true);
      await reload();
    }
  }

  function exportCsv() {
    const blob = new Blob([jobsToCsv(jobs ?? [])], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `jobtrak-tracker-${today()}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  if (!jobs) return <LoadingBlock />;

  return (
    <div>
      <PageHeader
        icon={ListChecks}
        title="Tracker"
        subtitle={jobs.length ? `${jobs.length} job${jobs.length === 1 ? "" : "s"} tracked. Your dashboard is built from this list.` : "Every job you apply to, in one list."}
        actions={
          <>
            <button className="btn-secondary" onClick={() => setImporting(true)}>
              <Upload className="h-4 w-4" /> <span className="hidden sm:inline">Import</span>
            </button>
            <button className="btn-secondary" onClick={exportCsv} disabled={!jobs.length}>
              <Download className="h-4 w-4" /> <span className="hidden sm:inline">Export</span>
            </button>
          </>
        }
      />

      {jobs.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title="No jobs yet"
          text="Add the jobs you've applied to, or bring in your existing spreadsheet (CSV or Excel)."
          action={
            <>
              <button className="btn-primary" onClick={() => addNew()}>
                <Plus className="h-4 w-4" /> Add a job
              </button>
              <button className="btn-secondary" onClick={() => setImporting(true)}>
                <Upload className="h-4 w-4" /> Import a file
              </button>
            </>
          }
        />
      ) : (
        <>
          <div className="mb-3 flex flex-col gap-2 lg:mb-4 lg:flex-row lg:items-center lg:justify-between lg:gap-3">
            <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
              {FILTERS.filter((f) => f.value === "all" || counts[f.value] > 0).map((f) => (
                <button
                  key={f.value}
                  onClick={() => setFilter(f.value)}
                  className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-medium transition sm:px-3.5 sm:py-1.5 sm:text-sm ${
                    filter === f.value ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {f.label}
                  <span className={`tabular-nums text-xs ${filter === f.value ? "text-slate-300" : "text-slate-400"}`}>{counts[f.value]}</span>
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <div className="relative flex-1 lg:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  ref={searchRef}
                  type="search"
                  className="input pl-9 md:pr-8"
                  placeholder="Search jobs…"
                  aria-label="Search jobs"
                  aria-keyshortcuts="/"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Escape" && (setQuery(""), e.currentTarget.blur())}
                />
                <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-slate-200 px-1.5 font-mono text-[10px] text-slate-400 md:block">/</kbd>
              </div>
              <button
                className={`btn-secondary relative ${showFilters || activeFilters ? "border-brand-200 bg-brand-50 text-brand-700" : ""}`}
                onClick={() => setShowFilters((v) => !v)}
                aria-expanded={showFilters}
              >
                <SlidersHorizontal className="h-4 w-4" /> <span className="hidden sm:inline">Filters</span>
                {activeFilters > 0 && (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-600 px-1 text-[11px] font-bold text-white">{activeFilters}</span>
                )}
              </button>
            </div>
          </div>

          {showFilters && (
            <div className="card mb-4 animate-fade-up p-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
                <FilterSelect label="Role type" value={filters.role ?? ""} options={options.roles} onChange={(role) => setFilters({ ...filters, role })} />
                <FilterSelect label="Source" value={filters.source} options={options.sources} onChange={(source) => setFilters({ ...filters, source })} />
                <FilterSelect label="Location" value={filters.location} options={options.locations} onChange={(location) => setFilters({ ...filters, location })} />
                <FilterSelect label="Response" value={filters.response} options={RESPONSES} onChange={(response) => setFilters({ ...filters, response })} />
                <FilterSelect label="Stage" value={filters.stage} options={STAGES} onChange={(stage) => setFilters({ ...filters, stage })} />
                <div>
                  <label className="label text-xs" htmlFor="f-from">Applied from</label>
                  <input id="f-from" type="date" className="input py-2" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} />
                </div>
                <div>
                  <label className="label text-xs" htmlFor="f-to">Applied to</label>
                  <input id="f-to" type="date" className="input py-2" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} />
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 md:hidden">
                  <label className="text-xs font-medium text-slate-500" htmlFor="f-sort">Sort</label>
                  <select
                    id="f-sort"
                    className="input w-auto py-1.5 text-sm"
                    value={`${sort.key}:${sort.dir}`}
                    onChange={(e) => {
                      const [key, dir] = e.target.value.split(":");
                      setSort({ key: key as SortKey, dir: Number(dir) as 1 | -1 });
                    }}
                  >
                    {SORTS.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                </div>
                <button className="btn-ghost ml-auto text-sm" onClick={() => setFilters(NO_FILTERS)} disabled={!activeFilters}>
                  <X className="h-4 w-4" /> Clear filters
                </button>
              </div>
            </div>
          )}

          {shown.length === 0 ? (
            <div className="card py-10 text-center text-sm text-slate-500">No jobs match.</div>
          ) : (
            <>
              {/* Desktop table */}
              <div className="card hidden overflow-x-auto p-0 md:block">
                <table className="w-full min-w-[800px] table-fixed text-sm">
                  <colgroup>
                    <col />
                    <col className="w-[5.5rem]" />
                    <col className="w-[8.5rem]" />
                    <col className="hidden w-[8.5rem] lg:table-column" />
                    <col className="w-[11.5rem]" />
                    <col className="w-[8.5rem]" />
                    <col className="w-[4.75rem]" />
                  </colgroup>
                  <thead className="bg-slate-50/80">
                    <tr className="text-left text-xs font-semibold text-slate-500">
                      <SortHeader label="Company" k="company" sort={sort} onSort={toggleSort} />
                      <SortHeader label="Fit" k="fit" sort={sort} onSort={toggleSort} />
                      <SortHeader label="Applied" k="date" sort={sort} onSort={toggleSort} />
                      <SortHeader label="Source" k="source" sort={sort} onSort={toggleSort} className="hidden lg:table-cell" />
                      <SortHeader label="Response" k="response" sort={sort} onSort={toggleSort} />
                      <SortHeader label="Stage" k="stage" sort={sort} onSort={toggleSort} />
                      <th className="px-3 py-3" />
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((j) => {
                      const w = when(j.date_applied);
                      return (
                        <tr key={j.id} className="group border-t border-slate-100 hover:bg-slate-50/60">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <CompanyLogo name={j.company} link={j.link} />
                              <div className="min-w-0 flex-1">
                                <div className="flex min-w-0 items-center gap-1.5 font-semibold text-slate-900">
                                  <button className="truncate hover:text-brand-700 hover:underline" title={`See everything at ${j.company || "this company"}`} onClick={() => setCompany(j.company)}>
                                    {j.company || "Unknown company"}
                                  </button>
                                  {j.link && (
                                    <a href={j.link} target="_blank" rel="noopener noreferrer" className="shrink-0 text-slate-400 hover:text-brand-600" aria-label="Open posting">
                                      <ExternalLink className="h-3.5 w-3.5" />
                                    </a>
                                  )}
                                  {j.status !== "Applied" && (
                                    <span className="shrink-0 rounded bg-amber-50 px-1.5 text-[11px] font-medium text-amber-700">Not applied</span>
                                  )}
                                  <TailoredChip check={checks.get(checkKey(j.company, j.job_title))} />
                                </div>
                                <div className="flex min-w-0 items-center gap-2 text-xs text-slate-500">
                                  <span className="truncate" title={j.job_title}>{j.job_title}</span>
                                  {j.location && (
                                    <span className="inline-flex max-w-[40%] shrink-0 items-center gap-0.5 text-slate-400" title={j.location}>
                                      <MapPin className="h-3 w-3 shrink-0" />
                                      <span className="truncate">{j.location}</span>
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <FitBadge fit={fits.get(j.id)} noResume={!profile} />
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <div className="text-slate-700">{w.date}</div>
                            <div className="text-xs text-slate-400">{w.ago}</div>
                          </td>
                          <td className="hidden truncate px-4 py-3 text-slate-600 lg:table-cell" title={j.source}>{j.source || "—"}</td>
                          <td className="px-4 py-3">
                            <PillSelect value={j.response} options={RESPONSES} className={RESPONSE_STYLE[j.response]} onChange={(v) => quickUpdate(j, { response: v })} label="Response" />
                          </td>
                          <td className="px-4 py-3">
                            <PillSelect value={j.stage} options={STAGES} className={STAGE_STYLE[j.stage]} onChange={(v) => quickUpdate(j, { stage: v })} label="Stage" />
                          </td>
                          <td className="px-2 py-3">
                            <RowActions onEdit={() => setEditing({ id: j.id, job: j })} onDelete={() => remove(j)} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Phone: compact rows. Tap one to update it. */}
              <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200/80 bg-white md:hidden">
                {shown.map((j) => {
                  const w = when(j.date_applied);
                  const label = j.status !== "Applied" ? "Not applied" : j.response !== "No response" ? j.response : j.stage !== "None" ? j.stage : "Waiting";
                  return (
                    <li key={j.id}>
                      <button className="flex w-full items-center gap-3 px-3 py-2.5 text-left active:bg-slate-50" onClick={() => setSheet(j)}>
                        <CompanyLogo name={j.company} link={j.link} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-semibold text-slate-900">{j.company || "Unknown company"}</span>
                            <TailoredChip check={checks.get(checkKey(j.company, j.job_title))} />
                          </span>
                          <span className="block truncate text-xs text-slate-500">{j.job_title}</span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-1">
                          <span className={`flex items-center gap-1 text-[11px] font-semibold ${DOT_TEXT[label] ?? "text-slate-500"}`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${DOT[label] ?? "bg-slate-300"}`} />
                            {label === "Called for interview" ? "Interview" : label}
                          </span>
                          <span className="flex items-center gap-1.5 text-[11px] text-slate-400">
                            {fits.get(j.id) && <FitBadge fit={fits.get(j.id)} />}
                            {w.ago || w.date}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-3 text-center text-xs text-slate-400">
                Showing {shown.length} of {jobs.length}
              </p>
            </>
          )}
        </>
      )}

      <Modal open={sheet !== null && !editing && company === null} title={sheet?.company || "Job"} onClose={() => setSheet(null)}>
        {sheet && (
          <JobSheet
            job={jobs.find((x) => x.id === sheet.id) ?? sheet}
            onUpdate={(patch) => quickUpdate(jobs.find((x) => x.id === sheet.id) ?? sheet, patch)}
            onEdit={() => setEditing({ id: sheet.id, job: jobs.find((x) => x.id === sheet.id) ?? sheet })}
            onCompany={() => setCompany(sheet.company)}
            onDelete={() => {
              const j = jobs.find((x) => x.id === sheet.id) ?? sheet;
              setSheet(null);
              remove(j);
            }}
          />
        )}
      </Modal>

      <Modal open={company !== null && !editing} title="Company" onClose={() => setCompany(null)} wide>
        {company !== null && (
          <CompanyDetails
            s={companySummary(jobs, company)}
            onEdit={(j) => setEditing({ id: j.id, job: j })}
            onAdd={() => {
              const c = company;
              setCompany(null);
              addNew({ company: c });
            }}
          />
        )}
      </Modal>

      <Modal open={Boolean(editing)} title="Edit job" onClose={() => setEditing(null)} wide>
        {editing && (
          <JobForm editing value={editing.job} busy={busy} onChange={(job) => setEditing({ ...editing, job })} onSave={save} onCancel={() => setEditing(null)} />
        )}
      </Modal>

      <Modal open={importing} title="Import jobs" onClose={() => setImporting(false)}>
        <ImportPanel
          existing={jobs}
          onDone={async (msg) => {
            setImporting(false);
            toast(msg);
            await reload();
          }}
        />
      </Modal>
    </div>
  );
}

function SortHeader({
  label,
  k,
  sort,
  onSort,
  className = "",
}: {
  label: string;
  k: SortKey;
  sort: Sort;
  onSort: (k: SortKey) => void;
  className?: string;
}) {
  const active = sort.key === k;
  const Icon = !active ? ArrowUpDown : sort.dir === 1 ? ArrowUp : ArrowDown;
  return (
    <th className={`px-4 py-2 ${className}`} aria-sort={active ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
      <button
        onClick={() => onSort(k)}
        className={`-mx-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-1 transition hover:bg-slate-100 ${active ? "text-brand-700" : ""}`}
      >
        {label}
        <Icon className={`h-3.5 w-3.5 ${active ? "" : "opacity-40"}`} />
      </button>
    </th>
  );
}

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly string[];
  onChange: (v: string) => void;
}) {
  const id = `fs-${label}`;
  return (
    <div>
      <label className="label text-xs" htmlFor={id}>{label}</label>
      <select id={id} className={`input py-2 ${value ? "border-brand-300 bg-brand-50/40" : ""}`} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Any</option>
        {options.map((o) => (
          <option key={o} value={o}>{o === "None" ? "No stage" : o}</option>
        ))}
      </select>
    </div>
  );
}

function PillSelect({
  value,
  options,
  className,
  onChange,
  label,
}: {
  value: string;
  options: readonly string[];
  className?: string;
  onChange: (v: string) => void;
  label: string;
}) {
  const [pulse, setPulse] = useState(false);
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => {
        setPulse(true);
        onChange(e.target.value);
      }}
      onAnimationEnd={() => setPulse(false)}
      className={`${pulse ? "animate-pulse1" : ""} cursor-pointer appearance-none rounded-full border-0 py-1 pl-2.5 pr-6 text-xs font-semibold outline-none transition focus:ring-2 focus:ring-brand-500 ${className ?? ""}`}
      style={{
        backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10' viewBox='0 0 24 24' fill='none' stroke='%2394a3b8' stroke-width='3'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E\")",
        backgroundRepeat: "no-repeat",
        backgroundPosition: "right 8px center",
      }}
    >
      {options.map((o) => (
        <option key={o} value={o}>
          {o === "None" ? "No stage" : o}
        </option>
      ))}
    </select>
  );
}

function RowActions({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  return (
    <div className="flex justify-end gap-0.5 md:opacity-0 md:transition md:group-hover:opacity-100 md:group-focus-within:opacity-100">
      <button className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" onClick={onEdit} aria-label="Edit">
        <Pencil className="h-4 w-4" />
      </button>
      <button className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" onClick={onDelete} aria-label="Delete">
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  );
}

function ImportPanel({ existing, onDone }: { existing: Job[]; onDone: (msg: string) => void }) {
  const [file, setFile] = useState<{ name: string; jobs: JobInput[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function pick(f: File | undefined) {
    if (!f) return;
    setErr(null);
    try {
      setFile({ name: f.name, jobs: await readFile(f) });
    } catch (e) {
      setErr((e as Error).message);
      setFile(null);
    }
  }

  async function run() {
    if (!file) return;
    setBusy(true);
    try {
      const { added, skipped } = await importJobs(file.jobs, existing);
      onDone(`Imported ${added} job${added === 1 ? "" : "s"}${skipped ? `, skipped ${skipped} already in your tracker` : ""}`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          pick(e.dataTransfer.files[0]);
        }}
        className={`flex w-full flex-col items-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition ${
          drag ? "border-brand-500 bg-brand-50" : "border-slate-200 hover:border-brand-300 hover:bg-slate-50"
        }`}
      >
        <FileSpreadsheet className="h-9 w-9 text-brand-600" />
        <span className="mt-3 text-sm font-semibold text-slate-900">{file ? file.name : "Drop a file here, or click to choose"}</span>
        <span className="mt-1 text-xs text-slate-500">CSV or Excel (.xlsx)</span>
      </button>
      <input ref={input} type="file" accept=".csv,.xlsx" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
      {file && (
        <div className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          Found <b>{file.jobs.length}</b> jobs. Ones already in your tracker will be skipped.
        </div>
      )}
      {err && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{err}</div>}
      <p className="text-xs leading-relaxed text-slate-500">
        We look for columns like <b>Company</b>, <b>Job Title</b>, <b>Date Applied</b>, <b>Location</b>, <b>Source</b>,{" "}
        <b>Link</b>, <b>Update</b> (response), <b>Stage</b>, <b>Contact</b> and <b>Notes</b>. The header row can be anywhere near the top.
      </p>
      <button className="btn-primary w-full" onClick={run} disabled={!file || busy}>
        {busy && <Spinner />} Import {file ? `${file.jobs.length} jobs` : ""}
      </button>
    </div>
  );
}

/** Phone: a job's details with one-tap updates. */
function JobSheet({
  job: j,
  onUpdate,
  onEdit,
  onCompany,
  onDelete,
}: {
  job: Job;
  onUpdate: (patch: Partial<JobInput>) => void;
  onEdit: () => void;
  onCompany: () => void;
  onDelete: () => void;
}) {
  const w = when(j.date_applied);
  const [tapped, setTapped] = useState("");
  const chips = <T extends string>(list: readonly T[], value: string, key: "response" | "stage", style: Record<string, string>) => (
    <div className="flex flex-wrap gap-1.5">
      {list.map((v) => (
        <button
          key={v}
          onClick={() => {
            setTapped(`${key}:${v}`);
            onUpdate({ [key]: v });
          }}
          onAnimationEnd={() => setTapped("")}
          className={`${tapped === `${key}:${v}` ? "animate-pulse1" : ""} min-h-[40px] rounded-full px-3.5 text-xs font-semibold transition active:scale-95 ${
            value === v ? `${style[v] ?? "bg-slate-100 text-slate-700"} ring-2 ring-brand-500` : "bg-slate-50 text-slate-500 ring-1 ring-slate-200"
          }`}
        >
          {v === "None" ? "No stage" : v}
        </button>
      ))}
    </div>
  );
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <CompanyLogo name={j.company} link={j.link} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold text-slate-900">{j.job_title || "Untitled role"}</div>
          <div className="truncate text-xs text-slate-500">
            {[j.status === "Applied" ? `Applied ${w.date}` : "Not applied yet", j.location, j.source].filter(Boolean).join(" · ")}
          </div>
        </div>
        {j.link && (
          <a href={j.link} target="_blank" rel="noopener noreferrer" className="btn-ghost" aria-label="Open posting">
            <ExternalLink className="h-4 w-4" />
          </a>
        )}
      </div>
      <div>
        <div className="eyebrow mb-1.5">Response</div>
        {chips(RESPONSES, j.response, "response", RESPONSE_STYLE)}
      </div>
      <div>
        <div className="eyebrow mb-1.5">Stage</div>
        {chips(STAGES, j.stage, "stage", STAGE_STYLE)}
      </div>
      {j.status !== "Applied" && (
        <button className="btn-secondary tap w-full" onClick={() => onUpdate({ status: "Applied", date_applied: j.date_applied ?? today() })}>
          Mark as applied today
        </button>
      )}
      {j.notes.trim() && <p className="whitespace-pre-line rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">{j.notes}</p>}
      <div className="grid grid-cols-3 gap-2">
        <button className="btn-secondary tap px-2" onClick={onCompany}>Company</button>
        <button className="btn-secondary tap px-2" onClick={onEdit}>
          <Pencil className="h-4 w-4" /> Edit
        </button>
        <button className="btn-danger tap px-2" onClick={onDelete}>
          <Trash2 className="h-4 w-4" /> Delete
        </button>
      </div>
    </div>
  );
}
