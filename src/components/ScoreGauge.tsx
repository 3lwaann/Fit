function band(score: number): { bar: string; text: string; label: string } {
  if (score >= 75) return { bar: "bg-brand-600", text: "text-brand-600", label: "Strong" };
  if (score >= 50) return { bar: "bg-amber-500", text: "text-amber-700", label: "Fair" };
  return { bar: "bg-rose-500", text: "text-rose-700", label: "Low" };
}

/** A score as a clear number with a thin bar under it. No box of its own: the parent lays
 *  scores out in a strip split by hairlines, so labels never get cut off. */
export function ScoreGauge({
  value,
  title,
  subtitle,
}: {
  value: number;
  title: string;
  subtitle?: string;
  compact?: boolean;
}) {
  const { bar, text, label } = band(value);
  return (
    <div className="flex min-w-0 flex-col" role="img" aria-label={`${title}: ${value} out of 100, ${label}`}>
      <div className="eyebrow">{title}</div>
      <div className="mt-3 flex items-baseline gap-1">
        <span className="figure animate-reveal text-3xl leading-none">{value}</span>
        <span className="font-mono text-xs text-slate-500">/100</span>
      </div>
      <div className="mt-3 h-1 overflow-hidden rounded-full bg-slate-100">
        <div className={`animate-reveal-x h-full rounded-full ${bar}`} style={{ width: `${value}%` }} />
      </div>
      <div className="mt-2 text-xs text-slate-500">
        <span className={`font-semibold ${text}`}>{label}</span>
        {subtitle && <> · {subtitle}</>}
      </div>
    </div>
  );
}
