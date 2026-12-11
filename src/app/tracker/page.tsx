"use client";

import { useEffect, useMemo, useState } from "react";
import Papa from "papaparse";
import { addJob, deleteJob, importJobs, listJobs, updateJob } from "@/lib/db";
import { EMPTY_JOB, RESPONSES, STAGES, STATUSES, jobsToCsv, rowsToJobs, type Job, type JobInput } from "@/lib/tracker";

const RESPONSE_STYLE: Record<string, string> = {
  "No response": "bg-slate-100 text-slate-700",
  "Called for interview": "bg-sky-100 text-sky-800",
  Offer: "bg-green-100 text-green-800",
  Rejected: "bg-red-100 text-red-800",
  "Not interested": "bg-amber-100 text-amber-800",
};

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

export default function TrackerPage() {
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [editing, setEditing] = useState<{ id: string | null; job: JobInput } | null>(null);
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState<{ name: string; jobs: JobInput[] } | null>(null);
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  async function reload() {
    setJobs(await listJobs());
  }

  useEffect(() => {
    reload().catch((e) => setMsg({ text: e.message, error: true }));
    // "Add to tracker" from an analysis passes details in the URL.
    const p = new URLSearchParams(window.location.search);
    if (p.get("company") || p.get("title")) {
      setEditing({
        id: null,
        job: {
          ...EMPTY_JOB,
          company: p.get("company") ?? "",
          job_title: p.get("title") ?? "",
          link: p.get("link") ?? "",
          date_applied: new Date().toISOString().slice(0, 10),
        },
      });
    }
  }, []);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!jobs || !q) return jobs ?? [];
    return jobs.filter((j) =>
      [j.company, j.job_title, j.location, j.source, j.response, j.stage].some((v) => v.toLowerCase().includes(q)),
    );
  }, [jobs, query]);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      setMsg({ text: (e as Error).message, error: true });
    } finally {
      setBusy(false);
    }
  }

  const save = () =>
    run(async () => {
      if (!editing) return;
      if (editing.id) await updateJob(editing.id, editing.job);
      else await addJob(editing.job);
      setEditing(null);
      await reload();
    });

  const remove = (j: Job) => {
    if (!confirm(`Delete ${j.job_title || "this job"} at ${j.company || "this company"}?`)) return;
    run(async () => {
      await deleteJob(j.id);
      await reload();
    });
  };

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    run(async () => setPending({ name: file.name, jobs: await readFile(file) }));
  }

  const confirmImport = () =>
    run(async () => {
      if (!pending || !jobs) return;
      const { added, skipped } = await importJobs(pending.jobs, jobs);
      setPending(null);
      setMsg({ text: `Imported ${added} jobs.${skipped ? ` Skipped ${skipped} already in your tracker.` : ""}` });
      await reload();
    });

  function exportCsv() {
    const blob = new Blob([jobsToCsv(jobs ?? [])], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `job-tracker-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Tracker</h1>
          <p className="text-sm text-slate-500">Every job you applied to. Your dashboard is built from this list.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" onClick={() => setEditing({ id: null, job: { ...EMPTY_JOB, date_applied: new Date().toISOString().slice(0, 10) } })}>
            + Add job
          </button>
          <label className="btn-secondary cursor-pointer">
            Import CSV / Excel
            <input type="file" accept=".csv,.xlsx" className="hidden" onChange={onFile} disabled={busy} />
          </label>
          <button className="btn-secondary" onClick={exportCsv} disabled={!jobs?.length}>
            Export CSV
          </button>
        </div>
      </header>

      {msg && <p className={`text-sm ${msg.error ? "text-red-600" : "text-green-700"}`}>{msg.text}</p>}

      {pending && (
        <div className="card flex flex-wrap items-center justify-between gap-3 border-sky-300 bg-sky-50">
          <div className="text-sm">
            Found <b>{pending.jobs.length}</b> jobs in <b>{pending.name}</b>. Jobs already in your tracker are skipped.
          </div>
          <div className="flex gap-2">
            <button className="btn-primary" onClick={confirmImport} disabled={busy}>
              {busy ? "Importing…" : "Import"}
            </button>
            <button className="btn-secondary" onClick={() => setPending(null)} disabled={busy}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {editing && <JobForm value={editing.job} isNew={!editing.id} busy={busy} onChange={(job) => setEditing({ ...editing, job })} onSave={save} onCancel={() => setEditing(null)} />}

      <input className="input max-w-xs" placeholder="Search company, title, status…" value={query} onChange={(e) => setQuery(e.target.value)} />

      {!jobs ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : jobs.length === 0 ? (
        <div className="card text-sm text-slate-600">
          No jobs yet. Click <b>+ Add job</b>, or import a CSV or Excel file with columns like Company, Job Title, Date
          Applied, Location, Source, Update and Stage.
        </div>
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-500">
                <th className="px-3 py-2">Company</th>
                <th className="px-3 py-2">Job title</th>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Location</th>
                <th className="px-3 py-2">Source</th>
                <th className="px-3 py-2">Response</th>
                <th className="px-3 py-2">Stage</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {shown.map((j) => (
                <tr key={j.id} className="border-b border-slate-100 align-top hover:bg-slate-50">
                  <td className="px-3 py-2 font-medium text-slate-900">
                    {j.link ? (
                      <a href={j.link} target="_blank" rel="noopener noreferrer" className="hover:underline">
                        {j.company || "—"} ↗
                      </a>
                    ) : (
                      j.company || "—"
                    )}
                    {j.status !== "Applied" && <div className="text-xs font-normal text-amber-700">{j.status}</div>}
                  </td>
                  <td className="px-3 py-2 text-slate-700">{j.job_title}</td>
                  <td className="whitespace-nowrap px-3 py-2 tabular-nums text-slate-500">{j.date_applied ?? "—"}</td>
                  <td className="px-3 py-2 text-slate-600">{j.location || "—"}</td>
                  <td className="px-3 py-2 text-slate-600">{j.source || "—"}</td>
                  <td className="px-3 py-2">
                    <span className={`whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-medium ${RESPONSE_STYLE[j.response] ?? ""}`}>
                      {j.response}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-slate-600">{j.stage === "None" ? "—" : j.stage}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    <button className="text-slate-600 hover:underline" onClick={() => setEditing({ id: j.id, job: j })}>
                      Edit
                    </button>
                    <button className="ml-3 text-red-600 hover:underline" onClick={() => remove(j)}>
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="px-3 py-2 text-xs text-slate-400">
            Showing {shown.length} of {jobs.length}
          </div>
        </div>
      )}
    </div>
  );
}

function JobForm({
  value,
  isNew,
  busy,
  onChange,
  onSave,
  onCancel,
}: {
  value: JobInput;
  isNew: boolean;
  busy: boolean;
  onChange: (j: JobInput) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const set = (k: keyof JobInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    onChange({ ...value, [k]: e.target.value || (k === "date_applied" ? null : "") });
  const text = (k: keyof JobInput, label: string, type = "text") => (
    <div>
      <label className="label">{label}</label>
      <input className="input" type={type} value={value[k] ?? ""} onChange={set(k)} />
    </div>
  );
  const select = (k: keyof JobInput, label: string, options: readonly string[]) => (
    <div>
      <label className="label">{label}</label>
      <select className="input" value={value[k] ?? ""} onChange={set(k)}>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </div>
  );

  return (
    <form
      className="card space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
    >
      <h2 className="font-semibold text-slate-900">{isNew ? "Add job" : "Edit job"}</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {text("company", "Company")}
        {text("job_title", "Job title")}
        {text("date_applied", "Date applied", "date")}
        {text("location", "Location")}
        {text("source", "Source (e.g. LinkedIn)")}
        {text("link", "Link to posting", "url")}
        {select("status", "Application status", STATUSES)}
        {select("response", "Response", RESPONSES)}
        {select("stage", "Stage", STAGES)}
        {text("contact", "Contact person")}
      </div>
      <div>
        <label className="label">Notes</label>
        <textarea className="input h-20" value={value.notes} onChange={set("notes")} />
      </div>
      <div className="flex gap-2">
        <button className="btn-primary" disabled={busy || !(value.company.trim() || value.job_title.trim())}>
          {busy ? "Saving…" : "Save"}
        </button>
        <button type="button" className="btn-secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
