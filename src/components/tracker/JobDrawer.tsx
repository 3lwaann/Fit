"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Building2, CalendarClock, ExternalLink, FileText, MapPin, Mail, MessagesSquare, Pencil, Trash2, X } from "lucide-react";
import { BOARD, addDays, boardStage, followUp, moveTo, timeline, type BoardStage } from "@/lib/board";
import { FOLLOW_UP_HINT, followUpsAvailable, type AnalysisSummary } from "@/lib/db";
import type { Job, JobInput } from "@/lib/tracker";
import { CompanyLogo } from "@/components/CompanyLogo";
import { FollowUpNote } from "@/components/FollowUpNote";
import { analyzeLink } from "@/lib/nextSteps";
import { FIT_STYLE, FOLLOW_STYLE, short, when, type Fit } from "./shared";

const KIND_DOT: Record<string, string> = {
  added: "bg-slate-300",
  applied: "bg-brand-500",
  check: "bg-accent-500",
  followup: "bg-amber-500",
  now: "bg-emerald-500",
};

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Slide-over with everything about one job. Full height on phones. */
export function JobDrawer({
  job: j,
  check,
  fit,
  today,
  onClose,
  onUpdate,
  onEdit,
  onCompany,
  onDelete,
}: {
  job: Job;
  check?: AnalysisSummary;
  fit?: Fit;
  today: string;
  onClose: () => void;
  onUpdate: (patch: Partial<JobInput>) => void;
  onEdit: () => void;
  onCompany: () => void;
  onDelete: () => void;
}) {
  const panel = useRef<HTMLElement>(null);
  const [notes, setNotes] = useState(j.notes);
  const [writing, setWriting] = useState(false);
  const lastSaved = useRef(j.notes);
  const stage = boardStage(j);
  const w = when(j.date_applied);
  const fu = followUp(j.follow_up ?? null, today);
  const canFollow = followUpsAvailable();
  const events = timeline(j, check ? { id: check.id, created_at: check.created_at } : null);

  // Focus moves in on open and returns to the card on close. Tab stays inside while it is open.
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    return () => back?.focus?.();
  }, []);
  useEffect(() => {
    if (writing) return; // the message window handles its own keys
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !panel.current) return;
      const els = Array.from(panel.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (!els.length) return;
      const first = els[0];
      const last = els[els.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, writing]);

  // Notes save by themselves: a moment after you stop typing, and when you leave the box.
  const saveNotes = (v: string) => {
    if (v === lastSaved.current) return;
    lastSaved.current = v;
    onUpdate({ notes: v });
  };
  useEffect(() => {
    if (notes === lastSaved.current) return;
    const t = setTimeout(() => saveNotes(notes), 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notes]);
  const notesRef = useRef(notes);
  notesRef.current = notes;
  useEffect(() => () => saveNotes(notesRef.current), []); // eslint-disable-line react-hooks/exhaustive-deps

  const base = j.follow_up && j.follow_up >= today ? j.follow_up : today;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="presentation">
      <div className="absolute inset-0 animate-fade-in bg-slate-900/25" onClick={onClose} aria-hidden />
      <aside
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={`${j.job_title || "Job"} at ${j.company || "unknown company"}`}
        tabIndex={-1}
        className="relative flex h-full w-full animate-slide-in flex-col overflow-hidden border-l border-slate-200 bg-alu-50 shadow-lift focus:outline-none sm:max-w-[28rem]"
      >
        <header className="flex items-start gap-3 border-b border-slate-200/80 px-5 py-4">
          <CompanyLogo name={j.company} link={j.link} location={j.location} />
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-display text-lg font-semibold text-slate-900">{j.job_title || "Untitled role"}</h2>
            <p className="truncate text-sm text-slate-500">{j.company || "Unknown company"}</p>
          </div>
          <button type="button" onClick={onClose} className="btn-ghost -mr-2 -mt-1 px-2" aria-label="Close details" aria-keyshortcuts="Escape">
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          <section aria-labelledby="dr-stage">
            <label id="dr-stage" htmlFor="dr-stage-sel" className="eyebrow mb-2 block">Stage</label>
            <select
              id="dr-stage-sel"
              className="input font-semibold"
              value={stage}
              onChange={(e) => onUpdate(moveTo(j, e.target.value as BoardStage, today))}
            >
              {BOARD.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </section>

          <section aria-label="Role details">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <div>
                <dt className="eyebrow">Applied</dt>
                <dd className="mt-1 font-mono text-slate-900">{j.status === "Applied" ? w.date : "Not yet"}</dd>
                {j.status === "Applied" && w.ago && <dd className="font-mono text-xs text-slate-500">{w.ago}</dd>}
              </div>
              <div>
                <dt className="eyebrow">Source</dt>
                <dd className="mt-1 text-slate-900">{j.source || "–"}</dd>
              </div>
              <div>
                <dt className="eyebrow">Location</dt>
                <dd className="mt-1 flex items-center gap-1 text-slate-900">
                  {j.location ? (
                    <>
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden />
                      <span className="truncate">{j.location}</span>
                    </>
                  ) : (
                    "–"
                  )}
                </dd>
              </div>
              <div>
                <dt className="eyebrow">Fit</dt>
                <dd className="mt-1">
                  {fit ? (
                    <span className={`rounded px-1.5 font-mono text-sm font-semibold ${FIT_STYLE[fit.label]}`} title={fit.reason}>
                      {fit.score}
                      {fit.exact ? "" : " est."}
                    </span>
                  ) : (
                    "–"
                  )}
                </dd>
              </div>
              {j.contact.trim() && (
                <div className="col-span-2">
                  <dt className="eyebrow">Contact</dt>
                  <dd className="mt-1 break-words text-slate-900">{j.contact}</dd>
                </div>
              )}
            </dl>
            <div className="mt-3 flex flex-wrap gap-2">
              {j.link && (
                <a href={j.link} target="_blank" rel="noopener noreferrer" className="btn-secondary text-sm">
                  <ExternalLink className="h-3.5 w-3.5" /> Open posting
                </a>
              )}
              <button type="button" className="btn-secondary text-sm" onClick={onCompany}>
                <Building2 className="h-3.5 w-3.5" /> Company
              </button>
            </div>
          </section>

          <section aria-labelledby="dr-fu">
            <div className="mb-2 flex items-center justify-between">
              <label id="dr-fu" htmlFor="dr-fu-date" className="eyebrow">Follow up</label>
              {j.follow_up && fu.state !== "none" && (
                <span className={`inline-flex items-center gap-1 rounded px-1.5 font-mono text-xs ${FOLLOW_STYLE[fu.state]}`}>
                  <CalendarClock className="h-3 w-3" aria-hidden />
                  {fu.state === "overdue" ? `${Math.abs(fu.days)} days late` : fu.state === "today" ? "today" : `in ${fu.days} days`}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="dr-fu-date"
                type="date"
                className="input w-auto font-mono"
                value={j.follow_up ?? ""}
                disabled={!canFollow}
                onChange={(e) => onUpdate({ follow_up: e.target.value || null })}
              />
              {[3, 7].map((n) => (
                <button key={n} type="button" className="btn-secondary px-3 py-2 font-mono text-xs" disabled={!canFollow} onClick={() => onUpdate({ follow_up: addDays(base, n) })}>
                  +{n}d
                </button>
              ))}
              {j.follow_up && (
                <button type="button" className="btn-ghost px-2 text-xs" onClick={() => onUpdate({ follow_up: null })}>
                  Clear
                </button>
              )}
            </div>
            {!canFollow && <p className="note-warn mt-2 text-xs">{FOLLOW_UP_HINT}</p>}
            {(stage === "Applied" || stage === "Interviewing") && (
              <button type="button" className="btn-secondary mt-3 w-full" onClick={() => setWriting(true)}>
                <Mail className="h-3.5 w-3.5" /> Write a follow-up
              </button>
            )}
          </section>

          <section aria-labelledby="dr-time">
            <h3 id="dr-time" className="eyebrow mb-3 !text-xs">Timeline</h3>
            <ol className="relative space-y-3 border-l border-slate-200 pl-4">
              {events.map((e, i) => (
                <li key={i} className="relative">
                  <span className={`absolute -left-[1.3rem] top-1.5 h-2 w-2 rounded-full ring-2 ring-alu-50 ${KIND_DOT[e.kind]}`} aria-hidden />
                  <div className="text-sm text-slate-900">{e.label}</div>
                  {e.date && <div className="font-mono text-xs text-slate-500">{short(e.date)}</div>}
                </li>
              ))}
            </ol>
          </section>

          <section aria-labelledby="dr-notes">
            <label id="dr-notes" htmlFor="dr-notes-box" className="eyebrow mb-2 block">Interview notes</label>
            <textarea
              id="dr-notes-box"
              className="input h-32 resize-y"
              placeholder="Questions asked, names, next steps…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={() => saveNotes(notes)}
            />
            <p className="mt-1 text-xs text-slate-500" aria-live="polite">Saves as you type.</p>
          </section>

          <section aria-labelledby="dr-docs">
            <h3 id="dr-docs" className="eyebrow mb-2 !text-xs">Resume and cover letter</h3>
            {check ? (
              <Link href={`/analyze/${check.id}`} className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm hover:border-brand-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
                <FileText className="h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-slate-900">Tailored for this job</span>
                  <span className="block font-mono text-xs text-slate-500">Fit {Math.round(Number(check.fit))} · {short(check.created_at.slice(0, 10))}</span>
                </span>
                <span className="text-xs font-semibold text-brand-600">Open</span>
              </Link>
            ) : (
              <p className="rounded-lg border border-dashed border-slate-300 px-3 py-3 text-sm text-slate-500">
                Nothing tailored yet.{" "}
                <Link href={analyzeLink(j)} className="font-semibold text-brand-600 hover:underline">
                  Check this job
                </Link>
              </p>
            )}
            {check && stage === "Interviewing" && (
              <Link href={`/analyze/${check.id}#prep`} className="btn-secondary mt-2 w-full">
                <MessagesSquare className="h-3.5 w-3.5" /> Interview prep
              </Link>
            )}
          </section>
        </div>

        <footer className="grid grid-cols-2 gap-2 border-t border-slate-200/80 px-5 py-3">
          <button type="button" className="btn-secondary" onClick={onEdit}>
            <Pencil className="h-3.5 w-3.5" /> Edit all fields
          </button>
          <button type="button" className="btn-danger" onClick={onDelete}>
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </button>
        </footer>
      </aside>
      {writing && (
        <FollowUpNote
          job={{ ...j, notes }}
          onClose={() => setWriting(false)}
          onSent={(patch) => {
            if (patch.notes !== undefined) {
              lastSaved.current = patch.notes;
              setNotes(patch.notes);
            }
            onUpdate(patch);
          }}
        />
      )}
    </div>
  );
}
