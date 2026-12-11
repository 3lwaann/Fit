"use client";

import { useState } from "react";
import type { Count } from "@/lib/tracker";
import type { FunnelStep } from "@/lib/insights";

// Every chart shows one series, so one color. Text uses text colors, never the bar color.
const BAR = "#4f46e5";
const BAR_SOFT = "#c7d2fe";

export function ChartCard({
  title,
  subtitle,
  action,
  children,
  empty,
  className = "",
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  empty?: boolean;
  className?: string;
}) {
  return (
    <section className={`card ${className}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-slate-900">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
        </div>
        {action}
      </div>
      {empty ? <p className="py-8 text-center text-sm text-slate-400">No data for this period</p> : children}
    </section>
  );
}

/** A number tile with an icon and an optional note. */
export function StatTile({
  icon: Icon,
  label,
  value,
  note,
  tone = "slate",
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: React.ReactNode;
  note?: React.ReactNode;
  tone?: "slate" | "brand" | "green" | "red" | "amber";
}) {
  const tones = {
    slate: "bg-slate-100 text-slate-600",
    brand: "bg-brand-50 text-brand-600",
    green: "bg-emerald-50 text-emerald-600",
    red: "bg-red-50 text-red-600",
    amber: "bg-amber-50 text-amber-600",
  };
  return (
    <div className="card animate-fade-up">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-slate-500">{label}</span>
        <span className={`rounded-xl p-2 ${tones[tone]}`}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <div className="mt-3 text-3xl font-bold tracking-tight tabular-nums text-slate-900">{value}</div>
      {note && <div className="mt-1 text-xs text-slate-500">{note}</div>}
    </div>
  );
}

const share = (v: number, total: number) => (total ? Math.round((v / total) * 100) : 0);

/** Horizontal bars, one row per category. */
export function HBars({ data }: { data: Count[] }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <ul className="space-y-3">
      {data.map((d) => (
        <li
          key={d.label}
          tabIndex={0}
          title={`${d.label}: ${d.value} (${share(d.value, total)}%)`}
          aria-label={`${d.label}: ${d.value}, ${share(d.value, total)} percent`}
          className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          <div className="mb-1 flex justify-between gap-3 text-sm">
            <span className="truncate text-slate-700">{d.label}</span>
            <span className="shrink-0 tabular-nums text-slate-500">
              <span className="font-semibold text-slate-900">{d.value}</span> · {share(d.value, total)}%
            </span>
          </div>
          <div className="h-2 rounded-full bg-slate-100">
            <div className="h-2 rounded-full" style={{ width: `${(d.value / max) * 100}%`, background: BAR }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Vertical columns with a hover tooltip. The last column can be highlighted (e.g. "this week"). */
export function Columns({ data, height = 160, highlightLast = false }: { data: Count[]; height?: number; highlightLast?: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const peak = data.reduce((best, d, i) => (d.value > data[best].value ? i : best), 0);
  return (
    <div className="relative">
      {hover !== null && (
        <div
          className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs text-white shadow-lift"
          style={{ left: `${((hover + 0.5) / data.length) * 100}%` }}
        >
          {data[hover].label}: <b className="tabular-nums">{data[hover].value}</b>
        </div>
      )}
      <div className="flex items-end gap-1 border-b border-slate-200 pt-7" style={{ height: height + 28 }}>
        {data.map((d, i) => {
          const soft = highlightLast && i < data.length - 1;
          const showLabel = hover === null ? i === peak || (highlightLast && i === data.length - 1) : hover === i;
          return (
            <div
              key={d.label + i}
              className="flex h-full flex-1 cursor-default flex-col items-center justify-end outline-none"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              tabIndex={0}
              aria-label={`${d.label}: ${d.value}`}
            >
              <span className={`mb-1 text-[11px] font-semibold tabular-nums text-slate-600 ${showLabel && d.value ? "" : "invisible"}`}>{d.value}</span>
              <span
                className="block w-full max-w-[24px] rounded-t transition-[height] duration-500"
                style={{
                  height: Math.max(d.value ? 3 : 0, (d.value / max) * height),
                  background: soft ? BAR_SOFT : BAR,
                  opacity: hover === null || hover === i ? 1 : 0.55,
                }}
              />
            </div>
          );
        })}
      </div>
      <div className="flex gap-1 pt-1.5">
        {data.map((d, i) => (
          <span key={d.label + i} className="flex-1 whitespace-nowrap text-center text-[10px] text-slate-400 sm:text-[11px]">
            {data.length > 8 && i % 3 ? "" : d.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Funnel: each step's bar is its share of all applications; the note shows the step-to-step rate. */
export function Funnel({ steps }: { steps: FunnelStep[] }) {
  const total = steps[0]?.value || 1;
  return (
    <ol className="space-y-3.5">
      {steps.map((s, i) => (
        <li key={s.label} tabIndex={0} aria-label={`${s.label}: ${s.value}`} className="outline-none">
          <div className="mb-1.5 flex items-baseline justify-between gap-3">
            <span className="text-sm font-medium text-slate-700">{s.label}</span>
            <span className="text-sm tabular-nums">
              <span className="font-bold text-slate-900">{s.value}</span>
              {i > 0 && <span className="ml-2 text-xs text-slate-500">{s.ofPrevious}% of previous</span>}
            </span>
          </div>
          <div className="h-3 rounded-full bg-slate-100">
            <div
              className="h-3 rounded-full transition-[width] duration-700"
              style={{ width: `${Math.max(s.value ? 1.5 : 0, (s.value / total) * 100)}%`, background: BAR }}
            />
          </div>
        </li>
      ))}
    </ol>
  );
}

/** A thin bar for a percentage inside tables. */
export function RateBar({ value, max = 100 }: { value: number; max?: number }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-16 rounded-full bg-slate-100 sm:w-24">
        <div className="h-1.5 rounded-full" style={{ width: `${Math.min(100, (value / Math.max(max, 1)) * 100)}%`, background: BAR }} />
      </div>
      <span className="w-12 text-right text-sm tabular-nums text-slate-700">{value}%</span>
    </div>
  );
}
