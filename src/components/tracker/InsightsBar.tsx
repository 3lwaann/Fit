"use client";

import { useMemo } from "react";
import { funnel } from "@/lib/board";
import type { Job } from "@/lib/tracker";

/** One compact strip: where the search stands right now. */
export function InsightsBar({ jobs, today }: { jobs: Job[]; today: string }) {
  const f = useMemo(() => funnel(jobs, today), [jobs, today]);
  const items = [
    { label: "Applications", value: String(f.applied), note: f.saved ? `${f.saved} saved` : "sent so far" },
    { label: "Response rate", value: f.applied ? `${f.responseRate}%` : "–", note: "got any reply" },
    { label: "Interviewing", value: String(f.interviewing), note: "active now" },
    { label: "Follow-ups due", value: String(f.dueFollowUps), note: f.dueFollowUps ? "today or late" : "all clear", alert: f.dueFollowUps > 0 },
  ];
  return (
    <dl className="mb-4 grid grid-cols-2 divide-slate-200/70 overflow-hidden rounded-xl border border-slate-200/70 bg-alu-50 sm:grid-cols-4 sm:divide-x" aria-label="Pipeline summary">
      {items.map((i, n) => (
        <div key={i.label} className={`px-4 py-3 ${n > 1 ? "border-t border-slate-200/70 sm:border-t-0" : ""} ${n % 2 ? "border-l border-slate-200/70 sm:border-l-0" : ""}`}>
          <dt className="eyebrow">{i.label}</dt>
          <dd className="mt-1 flex items-baseline gap-2">
            <span className={`font-mono text-2xl font-semibold tabular-nums ${i.alert ? "text-accent-600" : "text-slate-900"}`}>{i.value}</span>
            <span className="truncate text-xs text-slate-500">{i.note}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
