"use client";

import { Lightbulb } from "lucide-react";
import type { Insights } from "@/lib/insights";

// Your job search as a clean funnel: one row per step, a bar sized to the count,
// and the step-to-step rate on the right. The weakest step is marked in amber.

const SHORT: Record<string, string> = {
  Applied: "Applied",
  "Got a response": "Reply",
  "Assessment or interview": "Next step",
  Interview: "Interview",
  Offer: "Offer",
};

const TIPS: Record<string, string> = {
  "Got a response":
    "Tailor your resume to each job with Analyze & Tailor, and apply early.",
  "Assessment or interview":
    "Replies aren't turning into next steps. Follow up, and apply closer to your strengths.",
  Interview: "Practice for assessments and screening calls.",
  Offer: "Practice interviews and ask for feedback after each one.",
};

/** The weakest step-to-step rate is where effort pays off most. */
function weakestStep(s: Insights) {
  const steps = s.funnel
    .slice(1)
    .map((f, i) => ({ ...f, from: s.funnel[i] }))
    .filter((f) => f.from.value > 0);
  return steps.length
    ? steps.reduce((a, b) => (b.ofPrevious < a.ofPrevious ? b : a))
    : null;
}

export function PipelineFlow({ s }: { s: Insights }) {
  const weak = weakestStep(s);
  const total = s.funnel[0]?.value || 0;
  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);

  return (
    <div aria-label="Your application pipeline">
      <ol className="space-y-2">
        {s.funnel.map((f, i) => {
          const w = total ? Math.max((f.value / total) * 100, f.value ? 4 : 0) : 0;
          const isWeak = weak?.label === f.label;
          return (
            <li
              key={f.label}
              className="grid grid-cols-[72px_1fr_44px] items-center gap-3 sm:grid-cols-[96px_1fr_52px]"
            >
              <span className="truncate text-[13px] text-slate-600">
                {SHORT[f.label] ?? f.label}
              </span>
              <div className="relative h-7 overflow-hidden rounded-md bg-slate-100">
                <div
                  className={`animate-reveal-x h-full rounded-md ${i === s.funnel.length - 1 ? "bg-emerald-600" : i === 0 ? "bg-brand-700" : "bg-brand-500"}`}
                  style={{ width: `${w}%`, animationDelay: `${i * 70}ms` }}
                />
                <span
                  className={`absolute inset-y-0 flex items-center font-mono text-[12px] font-medium tabular-nums ${w > 14 ? "left-2.5 text-white" : "text-slate-700"}`}
                  style={w > 14 ? undefined : { left: `calc(${w}% + 8px)` }}
                >
                  {f.value}
                </span>
              </div>
              <span
                className={`text-right font-mono text-[12px] tabular-nums ${isWeak ? "font-semibold text-amber-600" : "text-slate-500"}`}
              >
                {i === 0 ? "" : `${f.ofPrevious}%`}
              </span>
            </li>
          );
        })}
      </ol>

      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 border-t border-slate-100 pt-3 font-mono text-[12px] text-slate-500">
        <span>
          No reply yet <b className="font-medium text-slate-800">{s.awaiting}</b>{" "}
          · {pct(s.awaiting)}%
        </span>
        <span>
          Rejected <b className="font-medium text-slate-800">{s.rejected}</b> ·{" "}
          {s.rejectionRate}%
        </span>
      </div>

      {weak && (
        <p className="mt-3 flex items-start gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-[13px] leading-relaxed text-slate-600">
          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <span>
            <b className="font-semibold text-slate-900">Biggest drop:</b>{" "}
            {SHORT[weak.from.label] ?? weak.from.label} to{" "}
            {(SHORT[weak.label] ?? weak.label).toLowerCase()} ({weak.ofPrevious}
            %). {TIPS[weak.label]}
          </span>
        </p>
      )}
    </div>
  );
}
