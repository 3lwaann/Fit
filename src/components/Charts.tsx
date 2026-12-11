"use client";

import { useState } from "react";
import type { Count } from "@/lib/tracker";

// One series per chart, so one color. Text stays in text colors, never the bar color.
const BAR = "#257de0";

/** A small number tile. */
export function StatTile({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return (
    <div className="card">
      <div className="text-sm text-slate-500">{label}</div>
      <div className="mt-1 text-3xl font-semibold tabular-nums text-slate-900">{value}</div>
      {note && <div className="mt-1 text-xs text-slate-400">{note}</div>}
    </div>
  );
}

function ChartCard({ title, children, empty }: { title: string; children: React.ReactNode; empty: boolean }) {
  return (
    <section className="card">
      <h3 className="mb-3 text-sm font-semibold text-slate-900">{title}</h3>
      {empty ? <p className="py-6 text-center text-sm text-slate-400">No data yet</p> : children}
    </section>
  );
}

const share = (v: number, total: number) => (total ? Math.round((v / total) * 100) : 0);

/** Horizontal bars: one row per category, biggest first. */
export function HBarChart({ title, data }: { title: string; data: Count[] }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <ChartCard title={title} empty={total === 0}>
      <ul className="space-y-2">
        {data.map((d) => (
          <li
            key={d.label}
            className="group grid grid-cols-[minmax(0,9rem)_1fr] items-center gap-3 rounded text-sm hover:bg-slate-50"
            title={`${d.label}: ${d.value} (${share(d.value, total)}%)`}
            tabIndex={0}
            aria-label={`${d.label}: ${d.value}, ${share(d.value, total)} percent`}
          >
            <span className="truncate text-slate-600">{d.label}</span>
            <span className="flex items-center gap-2">
              <span
                className="block h-5 rounded-r"
                style={{ width: `${(d.value / max) * 85}%`, minWidth: d.value ? 2 : 0, background: BAR }}
              />
              <span className="tabular-nums text-slate-700">{d.value}</span>
            </span>
          </li>
        ))}
      </ul>
    </ChartCard>
  );
}

/** Vertical columns over time, with a hover tooltip per month. */
export function ColumnChart({ title, data }: { title: string; data: Count[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const H = 160;
  return (
    <ChartCard title={title} empty={data.length === 0}>
      <div className="relative">
        {hover !== null && (
          <div
            className="pointer-events-none absolute -top-1 z-10 -translate-x-1/2 rounded bg-slate-900 px-2 py-1 text-xs text-white shadow"
            style={{ left: `${((hover + 0.5) / data.length) * 100}%` }}
          >
            {data[hover].label}: <b className="tabular-nums">{data[hover].value}</b>
          </div>
        )}
        <div className="flex items-end border-b border-slate-200 pt-6" style={{ height: H + 24 }}>
          {data.map((d, i) => (
            <div
              key={d.label}
              className="flex h-full flex-1 cursor-default flex-col items-center justify-end"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              tabIndex={0}
              aria-label={`${d.label}: ${d.value} applications`}
            >
              <span className="mb-1 text-xs tabular-nums text-slate-600">{d.value || ""}</span>
              <span
                className="block w-full max-w-[24px] rounded-t"
                style={{ height: (d.value / max) * H, background: BAR, opacity: hover === null || hover === i ? 1 : 0.6 }}
              />
            </div>
          ))}
        </div>
        <div className="flex pt-1">
          {data.map((d) => (
            <span key={d.label} className="flex-1 truncate text-center text-[11px] text-slate-500">
              {d.label.split(" ")[0]}
            </span>
          ))}
        </div>
      </div>
    </ChartCard>
  );
}
