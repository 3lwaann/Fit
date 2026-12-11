"use client";

import { useEffect, useRef, useState } from "react";
import type { Count } from "@/lib/tracker";

// Each chart shows one series, so one color (a soft indigo-to-violet gradient).
// Text always uses text colors, never the bar color.
const BAR = "linear-gradient(180deg, #2dd4bf 0%, #0f766e 100%)";
const BAR_X = "linear-gradient(90deg, #0f766e 0%, #14b8a6 100%)";
const BAR_SOFT = "#e0e7ff";

/** Counts up to the target, for a bit of life. Respects reduced motion. */
export function useCountUp(target: number, ms = 700) {
  const [v, setV] = useState(target);
  const from = useRef(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setV(target);
      return;
    }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / ms);
      setV(a + (target - a) * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
      else from.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

export function CountUp({ value, decimals = 0, suffix = "" }: { value: number; decimals?: number; suffix?: string }) {
  const v = useCountUp(value);
  return (
    <>
      {v.toFixed(decimals)}
      {suffix}
    </>
  );
}

export function ChartCard({
  title,
  subtitle,
  action,
  children,
  empty,
  className = "",
}: {
  title: React.ReactNode;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  empty?: boolean;
  className?: string;
}) {
  return (
    <section className={`card ${className}`}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 font-semibold text-slate-900">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
        </div>
        {action}
      </div>
      {empty ? <p className="py-8 text-center text-sm text-slate-400">No data for this period</p> : children}
    </section>
  );
}

const TONES = {
  brand: { icon: "from-brand-500 to-brand-700", glow: "bg-brand-400/10", line: "#0f766e" },
  sky: { icon: "from-sky-400 to-cyan-500", glow: "bg-sky-400/10", line: "#0ea5e9" },
  amber: { icon: "from-amber-400 to-orange-500", glow: "bg-amber-400/10", line: "#f59e0b" },
  green: { icon: "from-emerald-400 to-teal-500", glow: "bg-emerald-400/10", line: "#10b981" },
};

/** A compact number tile: gradient icon, big number, a note, and an optional sparkline. */
export function StatTile({
  icon: Icon,
  label,
  value,
  note,
  tone = "brand",
  spark,
  delay = 0,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: React.ReactNode;
  note?: React.ReactNode;
  tone?: keyof typeof TONES;
  spark?: number[];
  delay?: number;
}) {
  const t = TONES[tone];
  return (
    <div
      className="card group relative animate-fade-up overflow-hidden p-3 transition hover:shadow-lift sm:p-4"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className={`pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full ${t.glow} transition duration-500 group-hover:scale-150`} />
      <div className="relative flex items-center gap-2.5">
        <span className={`rounded-lg bg-gradient-to-br p-1.5 text-white ${t.icon}`}>
          <Icon className="h-3.5 w-3.5" />
        </span>
        <span className="truncate text-[13px] font-medium text-slate-500">{label}</span>
      </div>
      <div className="relative mt-2 flex items-end justify-between gap-2">
        <div className="text-2xl font-bold sm:text-[28px] leading-none tracking-tight tabular-nums text-slate-900">{value}</div>
        {spark && spark.length > 1 && <Sparkline data={spark} color={t.line} />}
      </div>
      {note && <div className="relative mt-1 truncate text-[11px] text-slate-500 sm:text-xs">{note}</div>}
    </div>
  );
}

/** Tiny area chart for a trend inside a stat tile. */
export function Sparkline({ data, color, w = 80, h = 28 }: { data: number[]; color: string; w?: number; h?: number }) {
  const max = Math.max(1, ...data);
  const pts = data.map((v, i) => [(i / (data.length - 1)) * w, h - 2 - (v / max) * (h - 4)]);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  const id = `sp-${color.slice(1)}`;
  const last = pts[pts.length - 1];
  return (
    <svg width={w} height={h} className="hidden shrink-0 overflow-visible sm:block" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.25" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${w},${h} L0,${h} Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" pathLength={1} className="animate-draw" />
      <circle cx={last[0]} cy={last[1]} r="2.5" fill={color} />
    </svg>
  );
}

const share = (v: number, total: number) => (total ? Math.round((v / total) * 100) : 0);

/** Horizontal bars, one row per category. Bars grow in on load. */
export function HBars({ data, rows = 6 }: { data: Count[]; rows?: number }) {
  const list = data.slice(0, rows);
  const max = Math.max(1, ...list.map((d) => d.value));
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <ul className="space-y-2.5">
      {list.map((d, i) => (
        <li
          key={d.label}
          tabIndex={0}
          title={`${d.label}: ${d.value} (${share(d.value, total)}%)`}
          aria-label={`${d.label}: ${d.value}, ${share(d.value, total)} percent`}
          className="group rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          <div className="mb-1 flex justify-between gap-3 text-sm">
            <span className="truncate text-slate-700">{d.label}</span>
            <span className="shrink-0 tabular-nums text-slate-500">
              <span className="font-semibold text-slate-900">{d.value}</span>
              <span className="ml-1.5 text-xs">{share(d.value, total)}%</span>
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-2 origin-left animate-grow-x rounded-full transition-opacity group-hover:opacity-80"
              style={{ width: `${(d.value / max) * 100}%`, background: BAR_X, animationDelay: `${i * 60}ms` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Vertical columns with soft gridlines and a hover tooltip. The last column can be highlighted ("this week"). */
export function Columns({ data, height = 150, highlightLast = false }: { data: Count[]; height?: number; highlightLast?: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const peak = data.reduce((best, d, i) => (d.value > data[best].value ? i : best), 0);
  const every = Math.ceil(data.length / 6);
  return (
    <div className="relative">
      {hover !== null && (
        <div
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs text-white shadow-lift"
          style={{ left: `${((hover + 0.5) / data.length) * 100}%` }}
        >
          {data[hover].label}: <b className="tabular-nums">{data[hover].value}</b>
        </div>
      )}
      <div className="relative" style={{ height: height + 24 }}>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 top-6 flex flex-col justify-between">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`border-t ${i === 3 ? "border-slate-200" : "border-dashed border-slate-100"}`} />
          ))}
        </div>
        <div className="relative flex h-full items-end gap-1.5 pt-6">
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
                  className="block w-full max-w-[24px] origin-bottom animate-grow-y rounded-t-md transition-opacity"
                  style={{
                    height: Math.max(d.value ? 3 : 0, (d.value / max) * height),
                    background: soft ? BAR_SOFT : BAR,
                    opacity: hover === null || hover === i ? 1 : 0.5,
                    animationDelay: `${i * 35}ms`,
                  }}
                />
              </div>
            );
          })}
        </div>
      </div>
      <div className="flex gap-1.5 pt-1.5">
        {data.map((d, i) => (
          <span key={d.label + i} className="flex-1 whitespace-nowrap text-center text-[10px] text-slate-400 sm:text-[11px]">
            {(data.length - 1 - i) % every ? "" : d.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** A thin bar for a percentage inside tables. */
export function RateBar({ value, max = 100 }: { value: number; max?: number }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-100 sm:w-20">
        <div
          className="h-1.5 origin-left animate-grow-x rounded-full"
          style={{ width: `${Math.min(100, (value / Math.max(max, 1)) * 100)}%`, background: BAR_X }}
        />
      </div>
      <span className="w-11 text-right text-sm tabular-nums text-slate-700">{value}%</span>
    </div>
  );
}
