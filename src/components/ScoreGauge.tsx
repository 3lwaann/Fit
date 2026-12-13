function band(score: number): { bar: string; text: string; label: string } {
  if (score >= 75) return { bar: "bg-brand-600", text: "text-brand-600", label: "Strong" };
  if (score >= 50) return { bar: "bg-amber-500", text: "text-amber-700", label: "Fair" };
  return { bar: "bg-rose-500", text: "text-rose-700", label: "Low" };
}

/** A score as a clear number with a thin bar under it. */
export function ScoreGauge({
  value,
  title,
  subtitle,
  compact = false,
}: {
  value: number;
  title: string;
  subtitle?: string;
  compact?: boolean;
}) {
  const { bar, text, label } = band(value);
  return (
    <div
      className={`flex flex-col rounded-xl border border-slate-200 bg-white ${compact ? "p-3" : "p-4"}`}
      role="img"
      aria-label={`${title}: ${value} out of 100`}
    >
      <div className="eyebrow truncate">{title}</div>
      <div className="mt-2 flex items-baseline gap-2">
        <span className={`figure animate-reveal ${compact ? "text-3xl" : "text-3xl"} leading-none`}>{value}</span>
        <span className="font-mono text-xs text-slate-500">/100</span>
        <span className={`ml-auto text-xs font-semibold ${text}`}>{label}</span>
      </div>
      <div className="mt-3 h-1 overflow-hidden rounded-full bg-slate-100">
        <div className={`animate-reveal-x h-full rounded-full ${bar}`} style={{ width: `${value}%` }} />
      </div>
      {subtitle && <div className="mt-2 text-xs text-slate-500">{subtitle}</div>}
    </div>
  );
}
