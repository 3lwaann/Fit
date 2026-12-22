import { Award, ChevronRight, Clock3, MessageSquareReply, PenLine, Send, Users, XCircle } from "lucide-react";
import type { FunnelStep, Insights } from "@/lib/insights";

// Your job search as steps: Applied, Reply, Next step, Interview, Offer, with side cards for
// "no reply yet" and "rejected". Plain cards at normal text size, never scaled to fit.
// Wide cards run left to right, narrow ones go down the page. The width of the card decides
// (see .pipe in globals.css), not the width of the screen.
// Raspberry carries the main path, green marks the win, grey and red are the ways out.

const TONES = {
  navy: { line: "#9d174d", bar: "bg-brand-600", text: "text-brand-600" },
  win: { line: "#059669", bar: "bg-emerald-500", text: "text-emerald-600" },
  waiting: { line: "#d9c3cf", bar: "bg-slate-300", text: "text-slate-500" },
  rejected: { line: "#dc2626", bar: "bg-red-400", text: "text-red-600" },
};
type Tone = keyof typeof TONES;
type Icon = React.ComponentType<{ className?: string }>;

interface Branch {
  label: string;
  value: number;
  pct: number;
  tone: Tone;
  icon: Icon;
}
interface Step {
  f: FunnelStep;
  label: string;
  note: string;
  icon: Icon;
  tone: Tone;
  branch?: Branch;
}

const TIPS: Record<string, string> = {
  "Got a response": "Tailor your resume to each job with Analyze & Tailor, and apply early.",
  "Assessment or interview": "Replies aren't turning into next steps. Follow up, and apply closer to your strengths.",
  Interview: "Practice for assessments and screening calls.",
  Offer: "Practice interviews and ask for feedback after each one.",
};

const SHORT: Record<string, string> = {
  Applied: "applied",
  "Got a response": "reply",
  "Assessment or interview": "next step",
  Interview: "interview",
  Offer: "offer",
};

/** The weakest step-to-step rate is where effort pays off most. */
function weakestStep(s: Insights) {
  const steps = s.funnel
    .slice(1)
    .map((f, i) => ({ ...f, from: s.funnel[i] }))
    .filter((f) => f.from.value > 0);
  return steps.length ? steps.reduce((a, b) => (b.ofPrevious < a.ofPrevious ? b : a)) : null;
}

function stepsOf(s: Insights): { steps: Step[]; total: number; weak: ReturnType<typeof weakestStep> } {
  const [applied, responded, progressed, interview, offer] = s.funnel;
  const total = applied.value || 1;
  return {
    total,
    weak: weakestStep(s),
    steps: [
      {
        f: applied,
        label: "Applied",
        note: "all applications",
        icon: Send,
        tone: "navy",
        branch: { label: "No reply yet", value: s.awaiting, pct: Math.round((s.awaiting / total) * 100), tone: "waiting", icon: Clock3 },
      },
      {
        f: responded,
        label: "Got a reply",
        note: `${responded.ofTotal}% of applied`,
        icon: MessageSquareReply,
        tone: "navy",
        branch: { label: "Rejected", value: s.rejected, pct: s.rejectionRate, tone: "rejected", icon: XCircle },
      },
      { f: progressed, label: "Next step", note: `${s.assessments} assessment${s.assessments === 1 ? "" : "s"}`, icon: PenLine, tone: "navy" },
      { f: interview, label: "Interview", note: `${interview.ofTotal}% of applied`, icon: Users, tone: "navy" },
      { f: offer, label: "Offer", note: `${offer.ofTotal}% of applied`, icon: Award, tone: "win" },
    ],
  };
}

function Tip({ weak, className = "" }: { weak: ReturnType<typeof weakestStep>; className?: string }) {
  if (!weak) return null;
  return (
    <div className={`note-warn ${className}`}>
      <div className="eyebrow mb-1 !text-brand-600">Biggest drop</div>
      <p className="first-letter:uppercase">
        {SHORT[weak.from.label] ?? weak.from.label} to {SHORT[weak.label] ?? weak.label} ({weak.ofPrevious}%). {TIPS[weak.label]}
      </p>
    </div>
  );
}

/** Wide spaces (desktop): the steps go left to right, with the ways out under the step they leave from. */
function WideFlow({ s }: { s: Insights }) {
  const { steps, total, weak } = stepsOf(s);
  return (
    <div className="pipe-grid">
      <ol className="contents" aria-label="Your application pipeline">
        {steps.map((st, i) => {
          const t = TONES[st.tone];
          const isWeak = i > 0 && weak?.label === st.f.label;
          return (
            <li key={st.label} className="contents">
              {i > 0 && (
                <div className="flex flex-col items-center justify-center gap-2" style={{ gridColumn: i * 2, gridRow: 1 }}>
                  <span
                    className={`rounded-md border px-1 py-1 font-mono text-xs font-semibold tabular-nums ${
                      isWeak ? "border-amber-300 bg-amber-50 text-amber-700" : "border-slate-200 bg-white text-slate-900"
                    }`}
                  >
                    {st.f.ofPrevious}%<span className="sr-only"> moved on</span>
                  </span>
                  <span className="flex w-full items-center" style={{ color: t.line, opacity: st.f.value ? 0.9 : 0.3 }} aria-hidden>
                    <span className="ml-1 flex-1 border-t-[3px] border-dotted border-current" />
                    <ChevronRight className="-ml-1 h-4 w-4 shrink-0" strokeWidth={2.5} />
                  </span>
                </div>
              )}
              <div
                className="animate-fade-up min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-4 shadow-card"
                style={{ gridColumn: i * 2 + 1, gridRow: 1, animationDelay: `${i * 60}ms` }}
              >
                <div className="whitespace-nowrap text-xs font-semibold uppercase tracking-[0.02em] text-slate-500">{st.label}</div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="font-display text-3xl font-bold leading-none tracking-[-0.03em] text-slate-900 tabular-nums">{st.f.value}</span>
                  {/* Four-digit numbers need the room. */}
                  {st.f.value < 1000 && <st.icon className={`h-4 w-4 shrink-0 ${t.text}`} />}
                </div>
                <div className="mt-2 whitespace-nowrap text-xs text-slate-500">{st.note.replace("all applications", "in total").replace("of applied", "of total")}</div>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div className={`animate-reveal-x h-full rounded-full ${t.bar}`} style={{ width: `${Math.max(st.f.value ? 4 : 0, (st.f.value / total) * 100)}%` }} />
                </div>
              </div>
              {st.branch && (
                <div className="flex min-w-0 flex-col pr-3" style={{ gridColumn: `${i * 2 + 1} / span 2`, gridRow: 2 }}>
                  <span className="ml-5 h-6 w-0 border-l-2 border-dashed" style={{ borderColor: TONES[st.branch.tone].line }} aria-hidden />
                  <div className="flex-1 rounded-lg border border-dashed border-slate-300 bg-white px-3 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="whitespace-nowrap text-xs font-semibold uppercase tracking-[0.02em] text-slate-500">{st.branch.label}</span>
                      <st.branch.icon className={`h-3.5 w-3.5 shrink-0 ${TONES[st.branch.tone].text}`} />
                    </div>
                    <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
                      <span className="font-display text-xl font-bold leading-tight tracking-[-0.03em] text-slate-900 tabular-nums">{st.branch.value}</span>
                      <span className="whitespace-nowrap text-xs text-slate-500">{st.branch.pct}% of total</span>
                    </div>
                    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div className={`animate-reveal-x h-full rounded-full ${TONES[st.branch.tone].bar}`} style={{ width: `${Math.max(st.branch.value ? 4 : 0, (st.branch.value / total) * 100)}%` }} />
                    </div>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <div className="flex items-center pt-6" style={{ gridColumn: "5 / -1", gridRow: 2 }}>
        <Tip weak={weak} />
      </div>
      <p className="col-span-full mt-6 border-t border-slate-100 pt-4 text-xs text-slate-500">
        The % on each arrow is how many moved on to the next step. Dashed cards left the path.
      </p>
    </div>
  );
}

/** Narrow spaces (phones): the steps go down the page. */
function PhoneFlow({ s }: { s: Insights }) {
  const { steps, total, weak } = stepsOf(s);

  return (
    <ol className="relative" aria-label="Your application pipeline">
      {steps.map((st, i) => {
        const t = TONES[st.tone];
        const Icon = st.icon;
        const isWeak = i > 0 && weak?.label === st.f.label;
        const share = st.f.value / total;
        return (
          <li key={st.label} className="animate-fade-up" style={{ animationDelay: `${i * 60}ms` }}>
            {i > 0 && (
              <div className="flex items-center gap-2 py-2 pl-5">
                <span
                  className="w-0 self-stretch border-l-[3px] border-dotted"
                  style={{ borderColor: t.line, minHeight: 22, opacity: st.f.value ? 0.9 : 0.3 }}
                  aria-hidden
                />
                <span
                  className={`rounded-md border px-2 py-1 font-mono text-xs font-semibold tabular-nums ${
                    isWeak ? "border-amber-300 bg-amber-50 text-amber-700" : "border-slate-200 bg-white text-slate-900"
                  }`}
                >
                  {st.f.ofPrevious}%
                </span>
                <span className="text-xs text-slate-500">moved on{isWeak ? " · biggest drop" : ""}</span>
              </div>
            )}
            <div className="flex items-stretch gap-2">
              <div className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-3 shadow-card">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-[0.07em] text-slate-500">{st.label}</span>
                  <Icon className={`h-3.5 w-3.5 ${t.text}`} />
                </div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="font-display text-xl font-bold leading-none tracking-[-0.03em] text-slate-900 tabular-nums">{st.f.value}</span>
                  <span className="truncate text-xs text-slate-500">{st.note}</span>
                </div>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-slate-100">
                  <div className={`animate-reveal-x h-full rounded-full ${t.bar}`} style={{ width: `${Math.max(st.f.value ? 3 : 0, share * 100)}%` }} />
                </div>
              </div>
              {st.branch && (
                <div className="flex w-[38%] shrink-0 items-center">
                  <span className="w-3 border-t-2 border-dashed" style={{ borderColor: TONES[st.branch.tone].line, opacity: 0.7 }} aria-hidden />
                  <div className="min-w-0 flex-1 rounded-lg border border-dashed border-slate-300 bg-white px-3 py-2">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold uppercase leading-tight tracking-[0.04em] text-slate-500">{st.branch.label}</span>
                      <st.branch.icon className={`h-3 w-3 shrink-0 ${TONES[st.branch.tone].text}`} />
                    </div>
                    <div className="mt-1 font-display text-xl font-bold leading-tight tracking-[-0.03em] text-slate-900 tabular-nums">{st.branch.value}</div>
                    <div className="text-xs text-slate-500">{st.branch.pct}% of applied</div>
                  </div>
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function PipelineFlow({ s }: { s: Insights }) {
  return (
    <div className="pipe">
      <div className="pipe-wide">
        <WideFlow s={s} />
      </div>
      <div className="pipe-narrow">
        <PhoneFlow s={s} />
        <Tip weak={weakestStep(s)} className="mt-6" />
      </div>
    </div>
  );
}
