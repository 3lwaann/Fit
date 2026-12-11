function band(score: number): { color: string; label: string } {
  if (score >= 75) return { color: "#16a34a", label: "Strong" };
  if (score >= 50) return { color: "#d97706", label: "Moderate" };
  return { color: "#dc2626", label: "Low" };
}

export function ScoreGauge({
  value,
  title,
  subtitle,
}: {
  value: number;
  title: string;
  subtitle?: string;
}) {
  const { color, label } = band(value);
  const r = 52;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - value / 100);
  return (
    <div className="flex flex-col items-center">
      <svg width="140" height="140" viewBox="0 0 140 140">
        <circle cx="70" cy="70" r={r} fill="none" stroke="#e2e8f0" strokeWidth="12" />
        <circle
          cx="70"
          cy="70"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          transform="rotate(-90 70 70)"
        />
        <text x="70" y="66" textAnchor="middle" className="fill-slate-900" fontSize="30" fontWeight="700">
          {value}
        </text>
        <text x="70" y="88" textAnchor="middle" className="fill-slate-400" fontSize="12">
          / 100
        </text>
      </svg>
      <div className="mt-1 text-center">
        <div className="text-sm font-semibold text-slate-700">{title}</div>
        <div className="text-xs font-medium" style={{ color }}>
          {label}
        </div>
        {subtitle && <div className="text-xs text-slate-400">{subtitle}</div>}
      </div>
    </div>
  );
}
