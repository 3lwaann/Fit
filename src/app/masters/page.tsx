"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ExternalLink, GraduationCap, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { MASTERS_SQL, MastersSetupError, addMaster, deleteMaster, listMasters, updateMaster } from "@/lib/db";
import {
  EMPTY_MASTER,
  MASTER_STATUSES,
  MORE_ITEMS,
  countryFromLink,
  inDays,
  isToSend,
  isWaiting,
  keyDates,
  masterKey,
  mastersSummary,
  nextDateLabel,
  progress,
  setMasterStatus,
  sortMasters,
  startingChecklist,
  type CheckItem,
  type DateTone,
  type Master,
  type MasterInput,
  type MasterStatus,
} from "@/lib/masters";
import { cleanProfileUrl } from "@/lib/outreach";
import { CompanyLogo } from "@/components/CompanyLogo";
import { today as todayFn } from "@/components/JobForm";
import { ADD_MASTER } from "@/components/Nav";
import { SetupTable } from "@/components/SetupTable";
import { StatusSelect } from "@/components/StatusSelect";
import { TrackSwitch } from "@/components/TrackSwitch";
import { StatStrip } from "@/components/tracker/InsightsBar";
import { TrackerSkeleton } from "@/components/tracker/Skeleton";
import { when } from "@/components/tracker/shared";
import { EmptyState, Modal, PageHeader, Spinner, useToast } from "@/components/ui";

const STATUS_STYLE: Record<MasterStatus, string> = {
  Shortlisted: "bg-white text-slate-500 ring-1 ring-slate-200",
  Preparing: "bg-amber-50 text-amber-700",
  Submitted: "bg-brand-50 text-brand-600",
  Interview: "bg-accent-50 text-accent-700",
  Offer: "bg-emerald-50 text-emerald-700",
  Waitlisted: "bg-sky-50 text-sky-700",
  Enrolled: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
  Rejected: "bg-slate-100 text-slate-500",
};
const TONE: Record<DateTone, string> = {
  late: "bg-red-50 text-red-700",
  soon: "bg-red-50 text-red-700",
  near: "bg-amber-50 text-amber-700",
  calm: "bg-slate-100 text-slate-500",
};

type Filter = "all" | "send" | "wait" | "offer" | "no";
const FILTERS: { value: Filter; label: string; test: (m: Master) => boolean }[] = [
  { value: "all", label: "All", test: () => true },
  { value: "send", label: "To submit", test: isToSend },
  { value: "wait", label: "Waiting", test: isWaiting },
  { value: "offer", label: "Offers", test: (m) => m.status === "Offer" || m.status === "Enrolled" },
  { value: "no", label: "Rejected", test: (m) => m.status === "Rejected" },
];

function Bar({ done, total }: { done: number; total: number }) {
  return (
    <span className="block h-1.5 w-full overflow-hidden rounded-full bg-brand-50" aria-hidden>
      <span className={`block h-full rounded-full transition-[width] duration-500 ${done === total && total ? "bg-emerald-600" : "bg-brand-600"}`} style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
    </span>
  );
}

/** The nearest date, how far away it is, and the other one when there are two. */
function Dates({ m, today, inline }: { m: Master; today: string; inline?: boolean }) {
  const [first, second] = keyDates(m, today);
  if (!first) return <span className="text-xs text-slate-500">{isToSend(m) ? "No deadline yet" : "–"}</span>;
  const chip = <span className={`whitespace-nowrap rounded px-1.5 text-xs font-semibold ${TONE[first.tone]}`}>{inDays(first.days)}</span>;
  if (inline)
    return (
      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
        {first.label === "Deadline" ? "Due" : first.label} {when(first.date).date} {chip}
      </span>
    );
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-2 text-slate-900">
        <span className="whitespace-nowrap">{when(first.date).date}</span> {chip}
      </div>
      <div className="text-xs text-slate-500">
        {first.kind !== "deadline" && <div>{first.label}</div>}
        {second && <div>{second.kind === "deadline" ? "Application" : "Scholarship"} {when(second.date).date}</div>}
      </div>
    </div>
  );
}

function Ready({ m }: { m: Master }) {
  const { done, total } = progress(m);
  if (!isToSend(m)) return <span className="text-xs text-slate-500">{m.date_submitted ? `Sent ${when(m.date_submitted).date}` : "–"}</span>;
  if (!total) return <span className="text-xs text-slate-500">No checklist</span>;
  return (
    <span className="block">
      <span className="mb-1 block text-xs text-slate-500">
        <b className="font-semibold text-slate-900">{done}</b> of {total} ready
      </span>
      <Bar done={done} total={total} />
    </span>
  );
}

function Checklist({ items, onChange }: { items: CheckItem[]; onChange: (v: CheckItem[]) => void }) {
  const [text, setText] = useState("");
  const has = (n: string) => items.some((i) => i.name.toLowerCase() === n.toLowerCase());
  const add = (name: string) => {
    const n = name.trim();
    if (n && !has(n)) onChange([...items, { name: n, done: false }]);
    setText("");
  };
  const more = MORE_ITEMS.filter((n) => !has(n));
  return (
    <>
      <ul className="grid gap-x-6 sm:grid-cols-2">
        {items.map((it, i) => (
          <li key={it.name} className="group flex items-center border-b border-slate-100">
            <label className="flex min-h-[44px] min-w-0 flex-1 cursor-pointer items-center gap-3 text-sm sm:min-h-[40px]">
              <input type="checkbox" className="h-4 w-4 shrink-0 accent-brand-600" checked={it.done} onChange={() => onChange(items.map((x, k) => (k === i ? { ...x, done: !x.done } : x)))} />
              <span className={`truncate ${it.done ? "text-slate-500 line-through decoration-slate-300" : "text-slate-900"}`}>{it.name}</span>
            </label>
            <button
              type="button"
              className="btn-ghost shrink-0 px-2 sm:opacity-0 sm:transition sm:focus-visible:opacity-100 sm:group-hover:opacity-100"
              aria-label={`Remove ${it.name}`}
              onClick={() => onChange(items.filter((_, k) => k !== i))}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </li>
        ))}
      </ul>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add(text);
        }}
      >
        <input className="input" placeholder="Add something they ask for" aria-label="New checklist item" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn-secondary shrink-0" disabled={!text.trim()}>Add</button>
      </form>
      {more.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {more.map((n) => (
            <button key={n} type="button" className="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 px-3 py-1 text-xs font-semibold text-slate-500 hover:border-brand-300 hover:text-brand-600" onClick={() => add(n)}>
              <Plus className="h-3 w-3" /> {n}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

/** One program: its dates, what is ready, and the details. Every change here saves by itself. */
function ProgramView({ m, today, onPatch, onEdit, onDelete }: { m: Master; today: string; onPatch: (p: Partial<MasterInput>) => void; onEdit: () => void; onDelete: () => void }) {
  const { done, total } = progress(m);
  const label = nextDateLabel(m.status);
  const facts = [
    ["Deadline", m.deadline && when(m.deadline).date],
    ["Starts", m.intake],
    ["Fees", m.fees],
    ["Scholarship", m.funding],
    ["Scholarship deadline", m.funding_deadline && when(m.funding_deadline).date],
    ["Submitted", m.date_submitted && when(m.date_submitted).date],
  ].filter((f): f is [string, string] => Boolean(f[1]));
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <CompanyLogo name={m.university} link={m.link} location={m.country} size={40} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold text-slate-900">{m.university}</div>
          <div className="flex flex-wrap items-center gap-x-3 text-sm text-slate-500">
            {m.country}
            {m.link && (
              <a href={m.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline">
                Program page <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>
        <StatusSelect value={m.status} options={MASTER_STATUSES} styles={STATUS_STYLE} label="Status" onChange={(s) => onPatch(setMasterStatus(m, s, today))} />
      </div>

      {label && (
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-sm font-semibold text-slate-900" htmlFor="m-next">{label}</label>
          <input id="m-next" type="date" className="input w-auto" value={m.next_date ?? ""} onChange={(e) => onPatch({ next_date: e.target.value || null })} />
        </div>
      )}

      {isToSend(m) && (
        <section aria-label="Checklist">
          <div className="mb-2 flex items-end justify-between gap-3">
            <h3>{done === total && total ? "Everything is ready" : "What you need"}</h3>
            <span className="text-sm tabular-nums text-slate-500">{done} of {total}</span>
          </div>
          <Bar done={done} total={total} />
          <div className="mt-2">
            <Checklist items={m.checklist} onChange={(checklist) => onPatch({ checklist, ...(m.status === "Shortlisted" && checklist.filter((c) => c.done).length > done ? { status: "Preparing" as const } : {}) })} />
          </div>
        </section>
      )}

      {facts.length > 0 && (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
          {facts.map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="text-xs text-slate-500">{k}</dt>
              <dd className="break-words text-sm text-slate-900">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {m.notes.trim() && (
        <div>
          <div className="text-xs text-slate-500">Notes</div>
          <p className="whitespace-pre-line break-words text-sm text-slate-900">{m.notes}</p>
        </div>
      )}

      <div className="flex justify-between gap-2 border-t border-slate-100 pt-4">
        <button type="button" className="btn-ghost -ml-3 hover:text-red-600" onClick={onDelete}>
          <Trash2 className="h-3.5 w-3.5" /> Delete
        </button>
        <button type="button" className="btn-secondary" onClick={onEdit}>
          <Pencil className="h-3.5 w-3.5" /> Edit details
        </button>
      </div>
    </div>
  );
}

function ProgramForm({ value, editing, busy, today, onChange, onSave, onCancel }: { value: MasterInput; editing: boolean; busy: boolean; today: string; onChange: (v: MasterInput) => void; onSave: () => void; onCancel: () => void }) {
  const set = <K extends keyof MasterInput>(k: K, v: MasterInput[K]) => onChange({ ...value, [k]: v });
  const text = (k: "university" | "program" | "country" | "intake" | "fees" | "funding", label: string, placeholder = "", required = false) => (
    <div>
      <label className="label" htmlFor={`m-${k}`}>{label}</label>
      <input id={`m-${k}`} className="input" placeholder={placeholder} required={required} value={value[k]} onChange={(e) => set(k, e.target.value)} />
    </div>
  );
  const date = (k: "deadline" | "funding_deadline" | "date_submitted", label: string) => (
    <div>
      <label className="label" htmlFor={`m-${k}`}>{label}</label>
      <input id={`m-${k}`} type="date" className="input" value={value[k] ?? ""} onChange={(e) => set(k, e.target.value || null)} />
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
      <div>
        <label className="label" htmlFor="m-link">Program link</label>
        <input
          id="m-link"
          className="input"
          inputMode="url"
          placeholder="Paste the program page"
          value={value.link}
          onChange={(e) => set("link", e.target.value)}
          onBlur={() => {
            const link = cleanProfileUrl(value.link);
            onChange({ ...value, link, country: value.country || countryFromLink(link) });
          }}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {text("university", "University", "University of Leeds", true)}
        {text("program", "Program", "MSc Data Science")}
        {text("country", "Country")}
        {text("intake", "Starts", "September 2027")}
        {date("deadline", "Application deadline")}
        <div>
          <label className="label" htmlFor="m-status">Status</label>
          <select id="m-status" className="input" value={value.status} onChange={(e) => onChange({ ...value, ...setMasterStatus(value, e.target.value as MasterStatus, today) })}>
            {MASTER_STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        {!isToSend(value) && date("date_submitted", "Submitted on")}
        {text("fees", "Fees", "£30,000 a year")}
        {text("funding", "Scholarship", "Name or amount")}
        {date("funding_deadline", "Scholarship deadline")}
      </div>
      <div>
        <label className="label" htmlFor="m-notes">Notes</label>
        <textarea id="m-notes" className="input h-24" placeholder="Requirements, contacts, why you like it" value={value.notes} onChange={(e) => set("notes", e.target.value)} />
      </div>
      <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
        <button type="button" className="btn-secondary" onClick={onCancel}>Cancel</button>
        <button className="btn-primary" disabled={busy || !value.university.trim()}>
          {busy && <Spinner />} {busy ? "Saving" : editing ? "Save changes" : "Add program"}
        </button>
      </div>
    </form>
  );
}

export default function MastersPage() {
  const toast = useToast();
  const [rows, setRows] = useState<Master[] | null>(null);
  const [setup, setSetup] = useState(false);
  const [form, setForm] = useState<{ id: string | null; value: MasterInput } | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const today = useMemo(() => todayFn(), []);
  // Always the newest rows, so two quick ticks build on each other.
  const latest = useRef<Master[]>([]);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const put = useCallback((next: Master[]) => {
    latest.current = next;
    setRows(next);
  }, []);

  const reload = useCallback(async () => {
    try {
      put(await listMasters());
      setSetup(false);
    } catch (e) {
      if (e instanceof MastersSetupError) setSetup(true);
      else toast((e as Error).message, true);
      put(latest.current);
    }
  }, [put, toast]);

  useEffect(() => {
    reload().then(() => {
      // Home links straight to one program.
      const id = new URLSearchParams(window.location.search).get("open");
      if (!id) return;
      if (latest.current.some((m) => m.id === id)) setViewing(id);
      window.history.replaceState(null, "", "/masters");
    });
  }, [reload]);

  const openNew = useCallback(() => {
    if (!setup && rows) setForm({ id: null, value: { ...EMPTY_MASTER, status: "Submitted", date_submitted: today, checklist: startingChecklist(latest.current) } });
  }, [setup, rows, today]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key !== "n" || e.metaKey || e.ctrlKey || e.altKey || form || viewing || el.closest("input, textarea, select, [contenteditable]")) return;
      e.preventDefault();
      openNew();
    };
    document.addEventListener("keydown", onKey);
    window.addEventListener(ADD_MASTER, openNew);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener(ADD_MASTER, openNew);
    };
  }, [form, viewing, openNew]);

  const list = rows ?? [];
  const s = useMemo(() => mastersSummary(list, today), [list, today]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const test = FILTERS.find((f) => f.value === filter)!.test;
    return sortMasters(list, today).filter((m) => test(m) && (!q || [m.university, m.program, m.country, m.funding, m.notes].some((v) => v.toLowerCase().includes(q))));
  }, [list, query, filter, today]);
  const open = list.find((m) => m.id === viewing) ?? null;

  /** Shows the change at once and saves in order, so a slow save can't undo a newer one. */
  function patch(id: string, p: Partial<MasterInput>) {
    put(latest.current.map((m) => (m.id === id ? { ...m, ...p } : m)));
    const next = latest.current.find((m) => m.id === id);
    if (!next) return;
    queue.current = queue.current
      .then(() => updateMaster(id, next))
      .catch(async (e) => {
        toast(`Not saved. ${(e as Error).message}`, true);
        await reload();
      });
  }

  async function save() {
    if (!form) return;
    const v = form.value;
    const link = cleanProfileUrl(v.link);
    const value = { ...v, university: v.university.trim(), program: v.program.trim(), link, country: v.country.trim() || countryFromLink(link) };
    if (list.some((m) => m.id !== form.id && masterKey(m) === masterKey(value))) {
      toast(`You already have ${[value.program, value.university].filter(Boolean).join(" at ")}.`, true);
      return;
    }
    setBusy(true);
    try {
      if (form.id) {
        await queue.current;
        const saved = await updateMaster(form.id, value);
        put(latest.current.map((m) => (m.id === saved.id ? saved : m)));
        toast("Saved");
      } else {
        const saved = await addMaster(value);
        put([saved, ...latest.current]);
        setFilter("all");
        setQuery("");
        toast(`Added ${value.university}`);
        // Next step: tick what is already there.
        if (isToSend(saved)) setViewing(saved.id);
      }
      setForm(null);
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  async function remove(m: Master) {
    if (!confirm(`Delete ${[m.program, m.university].filter(Boolean).join(" at ")}?`)) return;
    setViewing(null);
    put(latest.current.filter((x) => x.id !== m.id));
    try {
      await queue.current;
      await deleteMaster(m.id);
      toast("Deleted");
    } catch (e) {
      toast((e as Error).message, true);
      await reload();
    }
  }

  if (!rows) return <TrackerSkeleton />;

  const edit = (m: Master) => {
    setViewing(null);
    setForm({ id: m.id, value: m });
  };

  return (
    <div>
      <TrackSwitch on="masters" />
      <PageHeader
        eyebrow="Study"
        title="Masters"
        subtitle="Your programs, their deadlines, and what is still missing for each."
        actions={
          !setup && (
            <button className="btn-primary" onClick={openNew} aria-keyshortcuts="n">
              <Plus className="h-3.5 w-3.5" /> Add program
            </button>
          )
        }
      />

      {setup ? (
        <SetupTable title="Add the masters table" text="Your database needs one new table before programs can be saved. It takes about a minute." sql={MASTERS_SQL} onRetry={reload} />
      ) : list.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="No programs yet"
          text="Add a program you like. You get its deadline, a checklist of what to send, and a reminder on Home."
          action={
            <button className="btn-primary" onClick={openNew}>
              <Plus className="h-3.5 w-3.5" /> Add your first program
            </button>
          }
        />
      ) : (
        <>
          <StatStrip
            label="Masters summary"
            items={[
              { label: "Next deadline", value: s.next ? (s.next.days === 0 ? "Today" : `${s.next.days}d`) : "–", note: s.next?.university ?? "none set", alert: Boolean(s.next && s.next.days <= 7) },
              { label: "To submit", value: String(s.toSend), note: `of ${s.total}` },
              { label: "Submitted", value: String(s.sent), note: s.waiting ? `${s.waiting} waiting` : "none waiting" },
              { label: "Offers", value: String(s.offers), note: "so far" },
            ]}
          />

          <div className="mb-3 flex flex-col gap-2 lg:mb-4 lg:flex-row lg:items-center lg:justify-between lg:gap-3">
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              {FILTERS.map((f) => ({ ...f, n: list.filter(f.test).length }))
                .filter((f) => f.value === "all" || f.n > 0)
                .map((f) => (
                  <button
                    key={f.value}
                    onClick={() => setFilter(f.value)}
                    aria-pressed={filter === f.value}
                    className={`flex shrink-0 items-center gap-2 rounded-full px-3 py-1 text-sm font-semibold transition sm:px-4 sm:py-2 ${filter === f.value ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-500 hover:bg-slate-200"}`}
                  >
                    {f.label}
                    <span className={`text-xs tabular-nums ${filter === f.value ? "text-brand-200" : "text-slate-500"}`}>{f.n}</span>
                  </button>
                ))}
            </div>
            {list.length > 7 && (
              <div className="relative lg:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                <input type="search" className="input pl-9" placeholder="Search programs" aria-label="Search programs" value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
            )}
          </div>

          {shown.length === 0 ? (
            <div className="card py-10 text-center text-sm text-slate-500">Nothing matches. Try another filter.</div>
          ) : (
            <>
              <div className="card hidden overflow-x-auto p-0 md:block">
                <table className="w-full min-w-[680px] table-fixed text-sm [&_td:first-child]:pl-6 [&_th:first-child]:pl-6">
                  <colgroup>
                    <col />
                    <col className="w-[14rem]" />
                    <col className="w-[9.5rem]" />
                    <col className="w-[9.5rem]" />
                    <col className="w-[5rem]" />
                  </colgroup>
                  <thead className="bg-slate-50/80">
                    <tr className="text-left text-xs font-semibold text-slate-500">
                      <th className="px-4 py-3">Program</th>
                      <th className="px-4 py-3">Next date</th>
                      <th className="px-4 py-3">Ready</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-3 py-3"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((m) => (
                      <tr key={m.id} onClick={(e) => !(e.target as HTMLElement).closest("button, a, select, input") && setViewing(m.id)} className="group cursor-pointer border-t border-slate-100 hover:bg-slate-50/60">
                        <td className="px-4 py-4">
                          <div className="flex items-center gap-3">
                            <CompanyLogo name={m.university} link={m.link} location={m.country} />
                            <div className="min-w-0 flex-1">
                              <button className="block max-w-full truncate text-left font-semibold text-slate-900 hover:text-brand-600" onClick={() => setViewing(m.id)}>
                                {m.program || m.university}
                              </button>
                              <div className="truncate text-xs text-slate-500">{[m.program && m.university, m.country, m.intake].filter(Boolean).join(" · ")}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-4"><Dates m={m} today={today} /></td>
                        <td className="px-4 py-4"><Ready m={m} /></td>
                        <td className="px-4 py-4">
                          <StatusSelect value={m.status} options={MASTER_STATUSES} styles={STATUS_STYLE} label={`Status for ${m.university}`} onChange={(v) => patch(m.id, setMasterStatus(m, v, today))} />
                        </td>
                        <td className="px-2 py-4">
                          <div className="flex justify-end gap-0.5 opacity-60 transition focus-within:opacity-100 group-hover:opacity-100">
                            <button className="btn-ghost px-2" aria-label={`Edit ${m.university}`} onClick={() => edit(m)}>
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button className="btn-ghost px-2 hover:text-red-600" aria-label={`Delete ${m.university}`} onClick={() => remove(m)}>
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200/70 bg-alu-50 md:hidden">
                {shown.map((m) => (
                  <li key={m.id} className="px-3 py-3">
                    <div className="flex items-start gap-3">
                      <button className="flex min-w-0 flex-1 items-start gap-3 text-left" onClick={() => setViewing(m.id)}>
                        <CompanyLogo name={m.university} link={m.link} location={m.country} size={36} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-slate-900">{m.program || m.university}</span>
                          <span className="block truncate text-xs text-slate-500">{[m.program && m.university, m.country].filter(Boolean).join(" · ")}</span>
                        </span>
                      </button>
                      <StatusSelect value={m.status} options={MASTER_STATUSES} styles={STATUS_STYLE} label={`Status for ${m.university}`} onChange={(v) => patch(m.id, setMasterStatus(m, v, today))} />
                    </div>
                    <button className="mt-2 block w-full space-y-1.5 pl-12 text-left" onClick={() => setViewing(m.id)} tabIndex={-1} aria-hidden>
                      <Dates m={m} today={today} inline />
                      <Ready m={m} />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}

      <Modal open={Boolean(open)} title={open?.program || open?.university || "Program"} onClose={() => setViewing(null)} wide>
        {open && <ProgramView m={open} today={today} onPatch={(p) => patch(open.id, p)} onEdit={() => edit(open)} onDelete={() => remove(open)} />}
      </Modal>
      <Modal open={Boolean(form)} title={form?.id ? "Edit program" : "Add a program"} onClose={() => setForm(null)} wide>
        {form && <ProgramForm value={form.value} editing={Boolean(form.id)} busy={busy} today={today} onChange={(value) => setForm({ ...form, value })} onSave={save} onCancel={() => setForm(null)} />}
      </Modal>
    </div>
  );
}
