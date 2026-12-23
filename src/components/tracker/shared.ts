import type { FitLabel } from "@/lib/fitScore";

/** A job's fit: the score from a full check when there is one, else the quick estimate. */
export type Fit = { score: number; label: FitLabel; exact: boolean; reason: string };

export const FIT_STYLE: Record<FitLabel, string> = {
  High: "bg-emerald-50 text-emerald-700",
  Moderate: "bg-amber-50 text-amber-700",
  Low: "bg-slate-100 text-slate-500",
};

const DAY = 86_400_000;
/** A date as "Mar 4, 2026" plus how long ago it was. */
export function when(d: string | null) {
  if (!d) return { date: "No date", ago: "" };
  const t = Date.parse(`${d}T00:00:00Z`);
  const days = Math.floor((Date.now() - t) / DAY);
  const date = new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const ago = days <= 0 ? "today" : days === 1 ? "yesterday" : days < 60 ? `${days} days ago` : `${Math.round(days / 30)} months ago`;
  return { date, ago };
}

/** Short date for dense spots: "Mar 4". */
export function short(d: string | null) {
  if (!d) return "";
  return new Date(Date.parse(`${d}T00:00:00Z`)).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
}

export const checkKey = (company: string, title: string) => `${company}|${title}`.toLowerCase().replace(/[^a-z0-9|]+/g, "");

export const FOLLOW_STYLE = {
  overdue: "bg-red-50 text-red-700",
  today: "bg-accent-50 text-accent-700",
  soon: "bg-amber-50 text-amber-700",
  later: "bg-slate-100 text-slate-500",
} as const;

export const RESPONSE_STYLE: Record<string, string> = {
  "No response": "bg-slate-100 text-slate-900",
  "Called for interview": "bg-brand-50 text-brand-600",
  Offer: "bg-emerald-50 text-emerald-700",
  Rejected: "bg-red-50 text-red-700",
  "Not interested": "bg-amber-50 text-amber-700",
  Other: "bg-sky-50 text-sky-700",
};

export const STAGE_STYLE: Record<string, string> = {
  None: "bg-white text-slate-500 ring-1 ring-slate-200",
  Assessment: "bg-brand-50 text-brand-600",
  Interview: "bg-amber-50 text-amber-700",
  Other: "bg-sky-50 text-sky-700",
};

export const BOARD_STYLE: Record<string, string> = {
  Saved: "bg-slate-100 text-slate-500",
  Applied: "bg-brand-50 text-brand-600",
  Interviewing: "bg-amber-50 text-amber-700",
  Offer: "bg-emerald-50 text-emerald-700",
  Rejected: "bg-red-50 text-red-700",
};
