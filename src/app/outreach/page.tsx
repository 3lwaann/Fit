"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarClock, Check, Copy, ExternalLink, MessageSquare, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { OUTREACH_SQL, OutreachSetupError, addOutreach, deleteOutreach, listJobs, listOutreach, updateOutreach } from "@/lib/db";
import { followUp, addDays } from "@/lib/board";
import {
  EMPTY_OUTREACH,
  OUTREACH_GOALS,
  OUTREACH_STATUSES,
  cleanProfileUrl,
  dueState,
  nameFromProfileUrl,
  outreachFunnel,
  outreachKey,
  setStatus,
  type Outreach,
  type OutreachInput,
  type OutreachStatus,
} from "@/lib/outreach";
import { EmptyState, Modal, PageHeader, Spinner, useToast } from "@/components/ui";
import { StatStrip } from "@/components/tracker/InsightsBar";
import { TrackerSkeleton } from "@/components/tracker/Skeleton";
import { FOLLOW_STYLE, short, when } from "@/components/tracker/shared";
import { today as todayFn } from "@/components/JobForm";

const STATUS_STYLE: Record<OutreachStatus, string> = {
  "To send": "bg-white text-slate-500 ring-1 ring-slate-200",
  Sent: "bg-brand-50 text-brand-600",
  Replied: "bg-accent-50 text-accent-700",
  "Call set": "bg-amber-50 text-amber-700",
  Referred: "bg-emerald-50 text-emerald-700",
  "No reply": "bg-slate-100 text-slate-500",
};
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

type Filter = "all" | "due" | OutreachStatus;

function StatusSelect({ value, onChange, label }: { value: OutreachStatus; onChange: (v: OutreachStatus) => void; label: string }) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value as OutreachStatus)}
      className={`cursor-pointer appearance-none rounded-full border-0 py-1 pl-3 pr-7 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${STATUS_STYLE[value]}`}
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10' viewBox='0 0 24 24' fill='none' stroke='%23765a6a' stroke-width='3'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
        backgroundRepeat: "no-repeat",
        backgroundPosition: "right 0.6rem center",
      }}
    >
      {OUTREACH_STATUSES.map((s) => (
        <option key={s}>{s}</option>
      ))}
    </select>
  );
}

function FollowChip({ o, today }: { o: Outreach; today: string }) {
  const due = dueState(o, today);
  const f = followUp(o.follow_up, today);
  if (due === "nudge")
    return <span className={`inline-flex items-center gap-1 rounded px-1.5 font-mono text-xs ${FOLLOW_STYLE.soon}`}>Nudge due</span>;
  if (f.state === "none" || !["Sent", "Replied", "Call set"].includes(o.status)) return <span className="text-slate-300">–</span>;
  return (
    <span className={`inline-flex items-center gap-1 rounded px-1.5 font-mono text-xs ${FOLLOW_STYLE[f.state]}`}>
      <CalendarClock className="h-3 w-3" aria-hidden />
      {f.state === "overdue" ? `${Math.abs(f.days)}d late` : f.state === "today" ? "today" : short(o.follow_up)}
    </span>
  );
}

function Setup({ onRetry }: { onRetry: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="card mx-auto max-w-2xl">
      <div className="kicker mb-2">One-time setup</div>
      <h3>Add the outreach table</h3>
      <p className="mt-2 text-sm text-slate-500">Your database needs one new table before outreach can be saved. It takes about a minute.</p>
      <ol className="mt-4 list-decimal space-y-1 pl-5 text-sm text-slate-900">
        <li>Open your project at supabase.com, then <b>SQL Editor</b> and <b>New query</b>.</li>
        <li>Paste the code below and click <b>Run</b>.</li>
        <li>Come back here and press <b>Check again</b>.</li>
      </ol>
      <div className="relative mt-4">
        <pre className="max-h-56 overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-700">{OUTREACH_SQL}</pre>
        <button
          type="button"
          className="btn-secondary absolute right-2 top-2 px-3 py-1 text-xs"
          onClick={() => {
            navigator.clipboard?.writeText(OUTREACH_SQL).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            });
          }}
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <div className="mt-4 flex justify-end">
        <button className="btn-primary" onClick={onRetry}>Check again</button>
      </div>
    </div>
  );
}

function OutreachForm({
  value,
  editing,
  busy,
  onChange,
  onSave,
  onCancel,
}: {
  value: OutreachInput;
  editing: boolean;
  busy: boolean;
  onChange: (v: OutreachInput) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const set = <K extends keyof OutreachInput>(k: K, v: OutreachInput[K]) => onChange({ ...value, [k]: v });
  const base = value.follow_up && value.follow_up >= todayFn() ? value.follow_up : todayFn();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
    >
      <div>
        <label className="label" htmlFor="o-url">LinkedIn profile link</label>
        <input
          id="o-url"
          className="input"
          placeholder="linkedin.com/in/…"
          value={value.profile_url}
          onChange={(e) => set("profile_url", e.target.value)}
          onBlur={() => {
            const url = cleanProfileUrl(value.profile_url);
            onChange({ ...value, profile_url: url, person: value.person || nameFromProfileUrl(url) });
          }}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="o-person">Name</label>
          <input id="o-person" className="input" required autoFocus value={value.person} onChange={(e) => set("person", e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="o-head">Their role</label>
          <input id="o-head" className="input" placeholder="Talent Partner" value={value.headline} onChange={(e) => set("headline", e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="o-co">Company</label>
          <input id="o-co" className="input" value={value.company} onChange={(e) => set("company", e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="o-goal">Goal</label>
          <select id="o-goal" className="input" value={value.goal} onChange={(e) => set("goal", e.target.value)}>
            {OUTREACH_GOALS.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="o-status">Status</label>
          <select
            id="o-status"
            className="input"
            value={value.status}
            onChange={(e) => onChange({ ...value, ...setStatus(value, e.target.value as OutreachStatus, todayFn()) })}
          >
            {OUTREACH_STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="o-sent">Date sent</label>
          <input id="o-sent" type="date" className="input font-mono" value={value.date_sent ?? ""} onChange={(e) => set("date_sent", e.target.value || null)} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="o-fu">Follow up on</label>
        <div className="flex flex-wrap items-center gap-2">
          <input id="o-fu" type="date" className="input w-auto font-mono" value={value.follow_up ?? ""} onChange={(e) => set("follow_up", e.target.value || null)} />
          {[3, 7].map((n) => (
            <button key={n} type="button" className="btn-secondary px-3 py-2 font-mono text-xs" onClick={() => set("follow_up", addDays(base, n))}>
              +{n}d
            </button>
          ))}
          {value.follow_up && (
            <button type="button" className="btn-ghost px-2 text-xs" onClick={() => set("follow_up", null)}>Clear</button>
          )}
        </div>
      </div>
      <div>
        <label className="label" htmlFor="o-msg">What you wrote</label>
        <textarea id="o-msg" className="input h-24" placeholder="Paste your message so you remember what you said." value={value.message} onChange={(e) => set("message", e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="o-notes">Notes</label>
        <textarea id="o-notes" className="input h-20" placeholder="Replies, next steps, who they know…" value={value.notes} onChange={(e) => set("notes", e.target.value)} />
      </div>
      <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
        <button type="button" className="btn-secondary" onClick={onCancel}>Cancel</button>
        <button className="btn-primary" disabled={busy || !value.person.trim()}>
          {busy && <Spinner />} {busy ? "Saving" : editing ? "Save changes" : "Add"}
        </button>
      </div>
    </form>
  );
}

export default function OutreachPage() {
  const toast = useToast();
  const [rows, setRows] = useState<Outreach[] | null>(null);
  const [setup, setSetup] = useState(false);
  const [companies, setCompanies] = useState<Set<string>>(new Set());
  const [form, setForm] = useState<{ id: string | null; value: OutreachInput } | null>(null);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const searchRef = useRef<HTMLInputElement>(null);
  const today = useMemo(() => todayFn(), []);

  const reload = useCallback(async () => {
    try {
      setRows(await listOutreach());
      setSetup(false);
    } catch (e) {
      if (e instanceof OutreachSetupError) {
        setSetup(true);
        setRows([]);
      } else {
        toast((e as Error).message, true);
        setRows((r) => r ?? []);
      }
    }
  }, [toast]);

  useEffect(() => {
    reload();
    // Which companies you have already applied to, to tag people who work there.
    listJobs()
      .then((jobs) => setCompanies(new Set(jobs.filter((j) => j.status === "Applied" && j.company.trim()).map((j) => norm(j.company)))))
      .catch(() => {});
  }, [reload]);

  const openNew = useCallback(() => setForm({ id: null, value: { ...EMPTY_OUTREACH, status: "Sent", date_sent: todayFn(), follow_up: addDays(todayFn(), 5) } }), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || form || el.closest("input, textarea, select, [contenteditable]")) return;
      if (e.key === "/") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "n" && !setup) {
        e.preventDefault();
        openNew();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [form, setup, openNew]);

  const list = rows ?? [];
  const f = useMemo(() => outreachFunnel(list, today), [list, today]);
  const counts = useMemo(() => {
    const c: Record<string, number> = { all: list.length, due: list.filter((o) => dueState(o, today) !== "none").length };
    for (const s of OUTREACH_STATUSES) c[s] = list.filter((o) => o.status === s).length;
    return c;
  }, [list, today]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return list.filter(
      (o) =>
        (filter === "all" || (filter === "due" ? dueState(o, today) !== "none" : o.status === filter)) &&
        (!q || [o.person, o.headline, o.company, o.goal, o.message, o.notes].some((v) => v.toLowerCase().includes(q))),
    );
  }, [list, query, filter, today]);

  async function quick(o: Outreach, patch: Partial<OutreachInput>) {
    const next = { ...o, ...patch };
    setRows((r) => r?.map((x) => (x.id === o.id ? next : x)) ?? null);
    try {
      await updateOutreach(o.id, next);
    } catch (e) {
      toast((e as Error).message, true);
      await reload();
    }
  }

  async function save() {
    if (!form) return;
    const value = { ...form.value, person: form.value.person.trim(), profile_url: cleanProfileUrl(form.value.profile_url) };
    if (!form.id && list.some((o) => outreachKey(o) === outreachKey(value))) {
      toast(`You already have ${value.person} at ${value.company || "that company"}. Edit that one instead.`, true);
      return;
    }
    setBusy(true);
    try {
      if (form.id) await updateOutreach(form.id, value);
      else await addOutreach(value);
      toast(form.id ? "Saved" : `Added ${value.person}`);
      setForm(null);
      await reload();
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  async function remove(o: Outreach) {
    if (!confirm(`Delete ${o.person}?`)) return;
    setRows((r) => r?.filter((x) => x.id !== o.id) ?? null);
    try {
      await deleteOutreach(o.id);
      toast("Deleted");
    } catch (e) {
      toast((e as Error).message, true);
      await reload();
    }
  }

  if (!rows) return <TrackerSkeleton />;

  const filters: { value: Filter; label: string }[] = [
    { value: "all", label: "All" },
    { value: "due", label: "Needs follow-up" },
    ...OUTREACH_STATUSES.map((s) => ({ value: s as Filter, label: s })),
  ];

  return (
    <div>
      <PageHeader
        eyebrow="LinkedIn"
        title="Outreach"
        subtitle="The people you message, and where each chat stands."
        actions={
          !setup && (
            <button className="btn-primary" onClick={openNew} aria-keyshortcuts="n">
              <Plus className="h-3.5 w-3.5" /> Add message
            </button>
          )
        }
      />

      {setup ? (
        <Setup onRetry={reload} />
      ) : list.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="No messages yet"
          text="Add each person you DM on LinkedIn. Paste their profile link and the name fills in."
          action={
            <button className="btn-primary" onClick={openNew}>
              <Plus className="h-3.5 w-3.5" /> Add your first message
            </button>
          }
        />
      ) : (
        <>
          <StatStrip
            label="Outreach summary"
            items={[
              { label: "Messages sent", value: String(f.sent), note: f.toSend ? `${f.toSend} to send` : "so far" },
              { label: "Reply rate", value: f.sent ? `${f.replyRate}%` : "–", note: "wrote back" },
              { label: "Calls set", value: String(f.calls), note: "booked" },
              { label: "Follow-ups due", value: String(f.due), note: f.due ? "today or late" : "all clear", alert: f.due > 0 },
            ]}
          />

          <div className="mb-3 flex flex-col gap-2 lg:mb-4 lg:flex-row lg:items-center lg:justify-between lg:gap-3">
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              {filters
                .filter((x) => x.value === "all" || counts[x.value] > 0)
                .map((x) => (
                  <button
                    key={x.value}
                    onClick={() => setFilter(x.value)}
                    aria-pressed={filter === x.value}
                    className={`flex shrink-0 items-center gap-2 rounded-full px-3 py-1 text-sm font-semibold transition sm:px-4 sm:py-2 ${
                      filter === x.value ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                    }`}
                  >
                    {x.label}
                    <span className={`tabular-nums text-xs ${filter === x.value ? "text-brand-200" : "text-slate-500"}`}>{counts[x.value]}</span>
                  </button>
                ))}
            </div>
            <div className="relative lg:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                ref={searchRef}
                type="search"
                className="input pl-9 md:pr-8"
                placeholder="Search people…"
                aria-label="Search people"
                aria-keyshortcuts="/"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && (setQuery(""), e.currentTarget.blur())}
              />
              <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-slate-200 px-2 font-mono text-xs text-slate-500 md:block">/</kbd>
            </div>
          </div>

          {shown.length === 0 ? (
            <div className="card py-10 text-center text-sm text-slate-500">No one matches. Try clearing the search or filter.</div>
          ) : (
            <>
              <div className="card hidden overflow-x-auto p-0 md:block">
                <table className="w-full min-w-[720px] table-fixed text-sm [&_td:first-child]:pl-6 [&_th:first-child]:pl-6">
                  <colgroup>
                    <col />
                    <col className="hidden w-[9rem] lg:table-column" />
                    <col className="w-[8.5rem]" />
                    <col className="w-[9rem]" />
                    <col className="w-[8rem]" />
                    <col className="w-[4.75rem]" />
                  </colgroup>
                  <thead className="bg-slate-50/80">
                    <tr className="text-left text-xs font-semibold text-slate-500">
                      <th className="px-4 py-3">Person</th>
                      <th className="hidden px-4 py-3 lg:table-cell">Goal</th>
                      <th className="px-4 py-3">Sent</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Follow up</th>
                      <th className="px-3 py-3"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((o) => {
                      const w = when(o.date_sent);
                      return (
                        <tr
                          key={o.id}
                          onClick={(e) => !(e.target as HTMLElement).closest("button, a, select, input") && setForm({ id: o.id, value: o })}
                          className="group cursor-pointer border-t border-slate-100 hover:bg-slate-50/60"
                        >
                          <td className="px-4 py-4">
                            <div className="flex items-center gap-3">
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-600" aria-hidden>
                                {(o.person.trim()[0] ?? "?").toUpperCase()}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex min-w-0 items-center gap-2 font-semibold text-slate-900">
                                  <span className="truncate">{o.person}</span>
                                  {o.profile_url && (
                                    <a href={o.profile_url} target="_blank" rel="noopener noreferrer" className="shrink-0 text-slate-500 hover:text-brand-600" aria-label={`Open ${o.person} on LinkedIn`}>
                                      <ExternalLink className="h-3.5 w-3.5" />
                                    </a>
                                  )}
                                  {o.company && companies.has(norm(o.company)) && (
                                    <span className="shrink-0 rounded bg-brand-50 px-1.5 text-xs font-semibold text-brand-600" title="You have applied here">Applied here</span>
                                  )}
                                </div>
                                <div className="truncate text-xs text-slate-500">{[o.headline, o.company].filter(Boolean).join(" at ") || "No details"}</div>
                              </div>
                            </div>
                          </td>
                          <td className="hidden truncate px-4 py-4 text-slate-500 lg:table-cell">{o.goal}</td>
                          <td className="whitespace-nowrap px-4 py-4">
                            <div className="font-mono text-slate-900">{o.date_sent ? short(o.date_sent) : "–"}</div>
                            <div className="font-mono text-xs text-slate-500">{w.ago}</div>
                          </td>
                          <td className="px-4 py-4">
                            <StatusSelect value={o.status} label={`Status for ${o.person}`} onChange={(s) => quick(o, setStatus(o, s, today))} />
                          </td>
                          <td className="px-4 py-4"><FollowChip o={o} today={today} /></td>
                          <td className="px-2 py-4">
                            <div className="flex justify-end gap-0.5 opacity-60 transition group-hover:opacity-100 focus-within:opacity-100">
                              <button className="btn-ghost px-2" aria-label={`Edit ${o.person}`} onClick={() => setForm({ id: o.id, value: o })}>
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button className="btn-ghost px-2 hover:text-red-600" aria-label={`Delete ${o.person}`} onClick={() => remove(o)}>
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200/70 bg-alu-50 md:hidden">
                {shown.map((o) => (
                  <li key={o.id} className="flex items-center gap-3 px-3 py-3">
                    <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setForm({ id: o.id, value: o })}>
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-600" aria-hidden>
                        {(o.person.trim()[0] ?? "?").toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-slate-900">{o.person}</span>
                        <span className="block truncate text-xs text-slate-500">{[o.headline, o.company].filter(Boolean).join(" at ") || "No details"}</span>
                        <span className="mt-0.5 block"><FollowChip o={o} today={today} /></span>
                      </span>
                    </button>
                    <StatusSelect value={o.status} label={`Status for ${o.person}`} onChange={(s) => quick(o, setStatus(o, s, today))} />
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-center text-xs text-slate-500">Showing {shown.length} of {list.length}</p>
            </>
          )}
        </>
      )}

      <Modal open={Boolean(form)} title={form?.id ? "Edit message" : "Add a LinkedIn message"} onClose={() => setForm(null)} wide>
        {form && (
          <OutreachForm
            value={form.value}
            editing={Boolean(form.id)}
            busy={busy}
            onChange={(value) => setForm({ ...form, value })}
            onSave={save}
            onCancel={() => setForm(null)}
          />
        )}
      </Modal>
    </div>
  );
}
