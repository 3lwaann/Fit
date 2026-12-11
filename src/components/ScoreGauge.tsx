function band(score: number): { color: string; label: string } {
  if (score >= 75) return { color: "#059669", label: "Strong" };
  if (score >= 50) return { color: "#d97706", label: "Fair" };
  return { color: "#dc2626", label: "Low" };
}

export function ScoreGauge({ value, title, subtitle }: { value: number; title: string; subtitle?: string }) {
  const { color, label } = band(value);
  const r = 40;
  const circ = 2 * Math.PI * r;
  return (
    <div className="flex flex-col items-center rounded-2xl bg-slate-50 px-4 py-4">
      <svg width="104" height="104" viewBox="0 0 104 104" role="img" aria-label={`${title}: ${value} out of 100`}>
        <circle cx="52" cy="52" r={r} fill="none" stroke="#e2e8f0" strokeWidth="9" />
        <circle
          cx="52"
          cy="52"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={circ * (1 - value / 100)}
          transform="rotate(-90 52 52)"
          style={{ transition: "stroke-dashoffset 0.8s ease" }}
        />
        <text x="52" y="58" textAnchor="middle" className="fill-slate-900" fontSize="24" fontWeight="800">
          {value}
        </text>
      </svg>
      <div className="mt-2 text-center">
        <div className="text-sm font-semibold text-slate-800">{title}</div>
        <div className="text-xs font-semibold" style={{ color }}>
          {label}
        </div>
        {subtitle && <div className="mt-0.5 text-[11px] text-slate-400">{subtitle}</div>}
      </div>
    </div>
  );
}
