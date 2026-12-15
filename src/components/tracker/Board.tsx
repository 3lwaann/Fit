"use client";

import { memo, useState } from "react";
import { CalendarClock, GripVertical, MapPin } from "lucide-react";
import { BOARD, boardStage, followUp, type BoardStage } from "@/lib/board";
import type { Job } from "@/lib/tracker";
import { CompanyLogo } from "@/components/CompanyLogo";
import { FIT_STYLE, FOLLOW_STYLE, short, when, type Fit } from "./shared";

const COLUMN_NOTE: Record<BoardStage, string> = {
  Saved: "Not applied yet",
  Applied: "Waiting to hear back",
  Interviewing: "Calls and assessments",
  Offer: "Decision time",
  Rejected: "Closed",
};
const COLUMN_DOT: Record<BoardStage, string> = {
  Saved: "bg-slate-300",
  Applied: "bg-brand-400",
  Interviewing: "bg-accent-500",
  Offer: "bg-emerald-500",
  Rejected: "bg-red-400",
};

type CardProps = {
  job: Job;
  fit?: Fit;
  today: string;
  active: boolean;
  onOpen: (j: Job) => void;
  onMove: (j: Job, to: BoardStage) => void;
};

const Card = memo(function Card({ job: j, fit, today, active, onOpen, onMove }: CardProps) {
  const fu = j.status === "Applied" ? followUp(j.follow_up ?? null, today) : { state: "none" as const, days: 0 };
  const stage = boardStage(j);
  const w = when(j.date_applied);
  return (
    <li
      draggable
      data-job={j.id}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", j.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      className={`group relative rounded-lg border bg-alu-50 p-3 transition-[transform,box-shadow,border-color] duration-150 hover:-translate-y-px hover:border-brand-200 hover:shadow-card ${
        active ? "border-brand-500 ring-2 ring-brand-200" : "border-slate-200/80"
      }`}
    >
      <button
        type="button"
        onClick={() => onOpen(j)}
        className="block w-full rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        aria-label={`Open ${j.job_title || "job"} at ${j.company || "unknown company"}`}
      >
        <span className="flex items-start gap-2.5">
          <CompanyLogo name={j.company} link={j.link} location={j.location} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-slate-900">{j.company || "Unknown company"}</span>
            <span className="block truncate text-xs text-slate-500">{j.job_title || "Untitled role"}</span>
          </span>
          <GripVertical className="mt-0.5 hidden h-4 w-4 shrink-0 text-slate-300 group-hover:text-slate-500 md:block" aria-hidden />
        </span>
        <span className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs text-slate-500">
          {j.location && (
            <span className="inline-flex max-w-full items-center gap-1 truncate">
              <MapPin className="h-3 w-3 shrink-0" aria-hidden />
              <span className="truncate">{j.location}</span>
            </span>
          )}
          {j.date_applied && <span>{stage === "Saved" ? short(j.date_applied) : w.ago}</span>}
          {fu.state !== "none" && (
            <span className={`inline-flex items-center gap-1 rounded px-1.5 ${FOLLOW_STYLE[fu.state]}`} title={`Follow up ${short(j.follow_up ?? null)}`}>
              <CalendarClock className="h-3 w-3" aria-hidden />
              {fu.state === "overdue" ? `${Math.abs(fu.days)}d late` : fu.state === "today" ? "today" : short(j.follow_up ?? null)}
            </span>
          )}
          {fit && (
            <span className={`rounded px-1.5 ${FIT_STYLE[fit.label]}`} title={fit.reason}>
              Fit {fit.score}
              {fit.exact ? "" : "~"}
            </span>
          )}
        </span>
      </button>
      <label className="sr-only" htmlFor={`mv-${j.id}`}>Move {j.company || "job"} to</label>
      <select
        id={`mv-${j.id}`}
        value={stage}
        onChange={(e) => onMove(j, e.target.value as BoardStage)}
        className="mt-2.5 w-full rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-xs text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 md:hidden"
      >
        {BOARD.map((s) => (
          <option key={s} value={s}>Move to: {s}</option>
        ))}
      </select>
    </li>
  );
});

export function Board({
  jobs,
  fits,
  today,
  activeId,
  onOpen,
  onMove,
  onAdd,
}: {
  jobs: Job[];
  fits: Map<string, Fit>;
  today: string;
  activeId: string | null;
  onOpen: (j: Job) => void;
  onMove: (j: Job, to: BoardStage) => void;
  onAdd: (stage: BoardStage) => void;
}) {
  const [over, setOver] = useState<BoardStage | null>(null);
  const cols = BOARD.map((stage) => ({ stage, items: jobs.filter((j) => boardStage(j) === stage) }));
  return (
    <div className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2 md:grid md:grid-cols-5 md:overflow-visible" role="list" aria-label="Pipeline board">
      {cols.map(({ stage, items }) => (
        <section
          key={stage}
          role="listitem"
          aria-label={`${stage}, ${items.length} job${items.length === 1 ? "" : "s"}`}
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
            if (over !== stage) setOver(stage);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setOver(null);
            const j = jobs.find((x) => x.id === e.dataTransfer.getData("text/plain"));
            if (j && boardStage(j) !== stage) onMove(j, stage);
          }}
          className={`flex min-h-[12rem] w-[17rem] shrink-0 snap-start flex-col rounded-xl border p-2 transition-colors duration-150 md:w-auto md:min-w-0 ${
            over === stage ? "border-brand-400 bg-brand-50/60" : "border-transparent bg-alu-100/70"
          }`}
        >
          <header className="flex items-center gap-2 px-1.5 pb-2 pt-1">
            <span className={`h-2 w-2 rounded-full ${COLUMN_DOT[stage]}`} aria-hidden />
            <h3 className="!text-sm font-semibold text-slate-900">{stage}</h3>
            <span className="font-mono text-xs tabular-nums text-slate-500">{items.length}</span>
          </header>
          {items.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300/80 px-3 py-6 text-center">
              <p className="text-xs text-slate-500">{over === stage ? "Drop here" : COLUMN_NOTE[stage]}</p>
              {stage === "Saved" && (
                <button type="button" onClick={() => onAdd(stage)} className="text-xs font-semibold text-brand-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
                  Add a job
                </button>
              )}
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {items.map((j) => (
                <Card key={j.id} job={j} fit={fits.get(j.id)} today={today} active={activeId === j.id} onOpen={onOpen} onMove={onMove} />
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
