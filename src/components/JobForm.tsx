"use client";

import { toUrl } from "@/lib/url";
import { COMPANY_SITE, sourceFromUrl } from "@/lib/source";
import { createContext, useCallback, useContext, useState } from "react";
import { CheckCircle2, ChevronDown, Link2, PencilLine, Wand2 } from "lucide-react";
import { DatePicker } from "@/components/DatePicker";
import { Select } from "@/components/Select";
import { RESPONSE_STYLE, STAGE_STYLE } from "./tracker/shared";
import { addJob, post } from "@/lib/db";
import { EMPTY_JOB, RESPONSES, STAGES, STATUSES, type JobInput } from "@/lib/tracker";
import { CompanyLogo } from "./CompanyLogo";
import { rememberLogo } from "@/lib/logoCache";
import { Modal, Spinner, useToast } from "./ui";

/** Today where the person is, as yyyy-mm-dd. */
export const today = () => new Date().toLocaleDateString("sv-SE");
const LAST_SOURCE = "jobtrak:last-source";
const lastSource = () => {
  try {
    return localStorage.getItem(LAST_SOURCE) ?? "";
  } catch {
    return "";
  }
};
// Frequency of use: start a new job with the source you used last time.
export const newJob = (p: Partial<JobInput> = {}): JobInput => ({
  ...EMPTY_JOB,
  date_applied: today(),
  source: (p.link && sourceFromUrl(toUrl(p.link) ?? "")) || lastSource(),
  ...p,
});

/** Pages listen for this to reload their jobs after one is added anywhere. */
export const JOBS_CHANGED = "jobfit:jobs-changed";

interface Posting {
  title: string;
  company: string;
  location: string;
  source: string;
  link: string;
  logoData?: string | null;
}

/** The add/edit job form. Paste a link and it fills in the rest. */
export function JobForm({
  value,
  busy,
  onChange,
  onSave,
  onCancel,
  editing = false,
}: {
  value: JobInput;
  busy: boolean;
  onChange: (j: JobInput) => void;
  onSave: () => void;
  onCancel: () => void;
  editing?: boolean;
}) {
  const [more, setMore] = useState(editing);
  const [mode, setMode] = useState<"link" | "manual">(editing ? "manual" : "link");
  const [filling, setFilling] = useState(false);
  const [fillMsg, setFillMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // "Found on" fills itself from the link until the person types their own.
  // When editing, a source that is already set is kept.
  const [sourceTouched, setSourceTouched] = useState(editing && Boolean(value.source.trim()));
  const [sourceAuto, setSourceAuto] = useState(false);
  const withSource = (j: JobInput, link: string): JobInput => {
    if (sourceTouched) return j;
    const found = sourceFromUrl(toUrl(link) ?? "");
    if (!found) return j;
    setSourceAuto(true);
    return { ...j, source: found };
  };
  const set = (k: keyof JobInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const next = { ...value, [k]: e.target.value || (k === "date_applied" ? null : "") };
    if (k === "source") {
      setSourceTouched(true);
      setSourceAuto(false);
      onChange(next);
    } else if (k === "link") onChange(withSource(next, e.target.value));
    else onChange(next);
  };

  async function autofill(raw: string, current: JobInput) {
    const url = toUrl(raw);
    if (!url) {
      if (raw.trim()) setFillMsg({ ok: false, text: "That doesn't look like a link. Check it and try again." });
      return;
    }
    current = withSource({ ...current, link: url }, url);
    onChange(current);
    setFilling(true);
    setFillMsg(null);
    try {
      const p = await post<Posting>("/api/fetch-jd", { url: url.trim() });
      onChange({
        ...current,
        link: p.link || url.trim(),
        company: p.company || current.company,
        job_title: p.title || current.job_title,
        location: p.location || current.location,
        source: sourceTouched ? current.source : p.source || current.source,
      });
      rememberLogo(p.company || current.company, p.link || url.trim(), p.logoData);
      setFillMsg({ ok: true, text: `Filled in from ${p.source || "the link"}. Check it looks right.` });
    } catch (e) {
      setFillMsg({ ok: false, text: (e as Error).message });
    } finally {
      setFilling(false);
    }
  }

  const field = (k: keyof JobInput, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label className="label" htmlFor={`f-${k}`}>{label}</label>
      <input id={`f-${k}`} className="input" value={value[k] ?? ""} onChange={set(k)} {...props} />
    </div>
  );
  const select = (k: keyof JobInput, label: string, options: readonly string[]) => (
    <div>
      <label className="label" htmlFor={`f-${k}`}>{label}</label>
      <Select id={`f-${k}`} value={String(value[k] ?? "")} options={options.map((o) => ({ value: o, label: o === "None" ? "No stage yet" : o }))} styles={k === "response" ? RESPONSE_STYLE : k === "stage" ? STAGE_STYLE : undefined} onChange={(v) => onChange({ ...value, [k]: v })} />
    </div>
  );

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
    >
      {!editing && (
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1" role="tablist" aria-label="How to add">
          {(
            [
              ["link", "From a link", Wand2],
              ["manual", "Type it in", PencilLine],
            ] as const
          ).map(([m, label, Icon]) => (
            <button
              key={m}
              type="button"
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
      )}

      {mode === "link" && (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <label className="label flex items-center gap-2 text-slate-900" htmlFor="f-link">
          <Wand2 className="h-3.5 w-3.5" /> Paste the job link to fill this in
        </label>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Link2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              id="f-link"
              type="text"
              inputMode="url"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className="input bg-white pl-9"
              placeholder="LinkedIn, Indeed, Bayt, a company careers page…"
              value={value.link}
              autoFocus={!editing}
              onChange={set("link")}
              onPaste={(e) => {
                const url = toUrl(e.clipboardData.getData("text"));
                if (url) {
                  e.preventDefault();
                  const next = withSource({ ...value, link: url }, url);
                  onChange(next);
                  autofill(url, next);
                }
              }}
            />
          </div>
          <button type="button" className="btn-secondary bg-white" onClick={() => autofill(value.link, value)} disabled={filling || !value.link.trim()}>
            {filling ? <Spinner /> : <Wand2 className="h-3.5 w-3.5" />} Fill
          </button>
        </div>
        {fillMsg && (
          <p
            key={fillMsg.text}
            className={`mt-2 flex items-center gap-2 text-xs ${fillMsg.ok ? "animate-fade-up text-emerald-700" : "animate-shake text-slate-500"}`}
          >
            {fillMsg.ok && <CheckCircle2 className="h-3.5 w-3.5 animate-check-pop" />}
            {fillMsg.text}
            {!fillMsg.ok && (
              <button type="button" className="font-semibold text-brand-600 underline" onClick={() => setMode("manual")}>
                Type it in
              </button>
            )}
          </p>
        )}
        <p className="mt-2 text-xs text-slate-900/60">Works with LinkedIn, Indeed, Bayt, Greenhouse, Lever, Workday and most career pages.</p>
      </div>
      )}

      <div className="flex items-center gap-3">
        <CompanyLogo name={value.company} link={value.link} location={value.location} size={40} />
        <div className="grid flex-1 gap-3 sm:grid-cols-2">
          {field("company", "Company", { placeholder: "Acme", autoFocus: mode === "manual" && !editing })}
          {field("job_title", "Job title", { placeholder: "Data Analyst" })}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor="f-date_applied">Date applied</label>
          <DatePicker id="f-date_applied" value={value.date_applied} onChange={(date_applied) => onChange({ ...value, date_applied })} />
        </div>
        {field("location", "Location", { placeholder: "Dubai, Remote…", list: "locations" })}
        <div>
          {field("source", "Found on", { placeholder: "LinkedIn", list: "sources" })}
          {sourceAuto && value.source && (
            <p className="mt-1 animate-fade-up text-xs text-slate-500">From the link. You can change it.</p>
          )}
        </div>
      </div>
      {mode === "manual" && field("link", "Job link (optional)", { inputMode: "url", autoCapitalize: "off", spellCheck: false, placeholder: "linkedin.com/jobs/…", onBlur: () => { const u = toUrl(value.link); if (u && u !== value.link) onChange(withSource({ ...value, link: u }, u)); } })}
      <datalist id="sources">
        {["LinkedIn", COMPANY_SITE, "Indeed", "Bayt", "Glassdoor", "GulfTalent", "Email", "Referral", "Recruiter"].map((s) => <option key={s} value={s} />)}
      </datalist>
      <datalist id="locations">
        {["Remote", "Hybrid", "On-site"].map((s) => <option key={s} value={s} />)}
      </datalist>

      <button type="button" className="flex items-center gap-1 text-sm font-semibold text-brand-600 hover:text-brand-800" onClick={() => setMore((m) => !m)}>
        <ChevronDown className={`h-3.5 w-3.5 transition ${more ? "rotate-180" : ""}`} />
        {more ? "Fewer details" : "Status, response, contact and notes"}
      </button>
      {more && (
        <div className="animate-fade-up space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            {select("status", "Status", STATUSES)}
            {select("response", "Response", RESPONSES)}
            {select("stage", "Stage", STAGES)}
          </div>
          {field("contact", "Contact person", { placeholder: "Name or email" })}
          <div>
            <label className="label" htmlFor="f-notes">Notes</label>
            <textarea id="f-notes" className="input h-20" value={value.notes} onChange={set("notes")} />
          </div>
        </div>
      )}

      <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
        <button type="button" className="btn-secondary" onClick={onCancel}>Cancel</button>
        <button className="btn-primary" disabled={busy || !(value.company.trim() || value.job_title.trim())}>
          {busy && <Spinner />} {busy ? "Saving" : editing ? "Save changes" : "Add job"}
        </button>
      </div>
    </form>
  );
}

// ─── "Add job" from anywhere ────────────────────────────────────────────────

const AddJobCtx = createContext<(prefill?: Partial<JobInput>) => void>(() => {});
export const useAddJob = () => useContext(AddJobCtx);

export function AddJobProvider({ children }: { children: React.ReactNode }) {
  const toast = useToast();
  const [job, setJob] = useState<JobInput | null>(null);
  const [busy, setBusy] = useState(false);
  const open = useCallback((prefill?: Partial<JobInput>) => setJob(newJob(prefill)), []);
  const close = useCallback(() => setJob(null), []);

  async function save() {
    if (!job) return;
    setBusy(true);
    try {
      const clean = { ...job, link: toUrl(job.link) ?? job.link.trim() };
      await addJob(clean);
      try {
        if (clean.source.trim()) localStorage.setItem(LAST_SOURCE, clean.source.trim());
      } catch {
        /* ignore */
      }
      toast(`Added ${job.company || job.job_title} to your tracker`);
      setJob(null);
      window.dispatchEvent(new Event(JOBS_CHANGED));
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AddJobCtx.Provider value={open}>
      {children}
      <Modal open={Boolean(job)} title="Add a job" onClose={close} wide>
        {job && <JobForm value={job} busy={busy} onChange={setJob} onSave={save} onCancel={close} />}
      </Modal>
    </AddJobCtx.Provider>
  );
}
