"use client";

import { useState } from "react";
import { ScoreGauge } from "./ScoreGauge";
import type {
  AnalysisReport,
  Match,
  Verdict,
  UsageInfo,
  VerdictLevel,
  CompanyResearchResult,
} from "@/lib/types";

const VERDICT_STYLE: Record<Verdict, { bg: string; text: string; label: string }> = {
  strong: { bg: "bg-green-100", text: "text-green-800", label: "Strong" },
  partial: { bg: "bg-amber-100", text: "text-amber-800", label: "Partial" },
  none: { bg: "bg-red-100", text: "text-red-800", label: "None" },
};

const LEVEL_STYLE: Record<VerdictLevel, { border: string; bg: string; text: string }> = {
  strong: { border: "border-green-500", bg: "bg-green-50", text: "text-green-800" },
  worth_a_shot: { border: "border-sky-500", bg: "bg-sky-50", text: "text-sky-800" },
  stretch: { border: "border-amber-500", bg: "bg-amber-50", text: "text-amber-800" },
  rewrite_wont_close: { border: "border-red-500", bg: "bg-red-50", text: "text-red-800" },
};

function VerdictBadge({ v }: { v: Verdict }) {
  const s = VERDICT_STYLE[v];
  return <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${s.bg} ${s.text}`}>{s.label}</span>;
}

function TypeBadge({ type, ambiguous }: { type: string; ambiguous?: boolean }) {
  return (
    <span
      className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
        type === "must_have" ? "bg-slate-800 text-white" : "bg-slate-200 text-slate-700"
      }`}
      title={ambiguous ? "Ambiguous in JD" : undefined}
    >
      {type === "must_have" ? "must-have" : "preferred"}
      {ambiguous ? " ⚠" : ""}
    </span>
  );
}

export function ReportView({
  analysisId,
  report,
  jobTitle,
  company,
  usage,
  initialStatus,
  initialRewrite,
  initialCoverLetter,
  initialResearch,
}: {
  analysisId: number;
  report: AnalysisReport;
  jobTitle: string;
  company: string;
  usage?: UsageInfo;
  initialStatus?: "saved" | "dismissed";
  initialRewrite?: string | null;
  initialCoverLetter?: string | null;
  initialResearch?: CompanyResearchResult | null;
}) {
  const { score, ceiling, verdict } = report;
  const [status, setStatus] = useState(initialStatus ?? "saved");
  const [rewrite, setRewrite] = useState<string | null>(initialRewrite ?? null);
  const [rewriteViolations, setRewriteViolations] = useState<{ detail: string }[]>([]);
  const [coverLetter, setCoverLetter] = useState<string | null>(initialCoverLetter ?? null);
  const [research, setResearch] = useState<CompanyResearchResult | null>(initialResearch ?? null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const realGaps = report.gaps.filter((g) => g.kind === "real");
  const actionable = report.suggestions.filter((s) => !s.requiresNewExperience);
  const subjective = report.subjectiveTraits ?? [];

  async function action(kind: "rewrite" | "cover-letter" | "research") {
    setBusy(kind);
    setErr(null);
    try {
      const res = await fetch(`/api/${kind}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ analysisId }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Failed");
      if (kind === "rewrite") {
        setRewrite(d.text);
        setRewriteViolations(d.valid ? [] : d.violations ?? []);
      } else if (kind === "cover-letter") {
        setCoverLetter(d.text);
      } else {
        setResearch(d.research);
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function toggleStatus() {
    const next = status === "saved" ? "dismissed" : "saved";
    await fetch(`/api/analyses/${analysisId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    setStatus(next);
  }

  const lvl = verdict ? LEVEL_STYLE[verdict.level] : LEVEL_STYLE.stretch;

  return (
    <div className="space-y-5">
      {/* Score + verdict header */}
      <div className="card">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-bold text-slate-900">
              {jobTitle || "Untitled role"} {company && <span className="text-slate-400">· {company}</span>}
            </h2>
            <p className="mt-1 text-sm text-slate-600">{report.oneLineRead}</p>
            {status === "dismissed" && (
              <span className="mt-1 inline-block rounded bg-slate-200 px-2 py-0.5 text-xs text-slate-600">
                Dismissed
              </span>
            )}
          </div>
          <div className="flex gap-5">
            <ScoreGauge value={score.fit} title="Current fit" />
            {ceiling && (
              <ScoreGauge value={ceiling.fit} title="Realistic ceiling" subtitle="if you surface all you have" />
            )}
            <ScoreGauge
              value={score.mustHaveCoverage}
              title="Must-have coverage"
              subtitle={`${score.mustHaveCovered}/${score.mustHaveTotal} hard prereqs`}
            />
          </div>
        </div>

        {/* Plain-English verdict */}
        {verdict && (
          <div className={`mt-4 rounded-md border-l-4 ${lvl.border} ${lvl.bg} px-4 py-3`}>
            <div className={`font-semibold ${lvl.text}`}>{verdict.headline}</div>
            <p className="mt-1 text-sm text-slate-700">{verdict.reasoning}</p>
            <p className="mt-1 text-[11px] text-slate-400">
              Honest guidance, not a rule — the decision to apply is always yours.
            </p>
          </div>
        )}
      </div>

      {/* Action buttons */}
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" disabled={busy !== null} onClick={() => action("rewrite")}>
          {busy === "rewrite" ? "Rewriting…" : "Rewrite for this role"}
        </button>
        <button className="btn-secondary" disabled={busy !== null} onClick={() => action("cover-letter")}>
          {busy === "cover-letter" ? "Drafting…" : "Draft cover letter"}
        </button>
        <button className="btn-secondary" disabled={busy !== null} onClick={() => action("research")}>
          {busy === "research" ? "Researching…" : research ? "Re-research company" : "Research company"}
        </button>
        <button className="btn-secondary" onClick={toggleStatus}>
          {status === "saved" ? "Dismiss" : "Restore"}
        </button>
      </div>
      {err && <p className="text-sm text-red-600">{err}</p>}
      {usage && (
        <p className="text-xs text-slate-400">
          This analysis used ~{usage.inputTokens.toLocaleString()} input + {usage.outputTokens.toLocaleString()} output
          ({usage.totalTokens.toLocaleString()} total) tokens on {usage.model}. Gemini free tier — no cost.
        </p>
      )}

      {/* Actionable suggestions FIRST — the things a rewrite can actually fix */}
      <section className="card">
        <h3 className="mb-1 font-semibold text-slate-900">Surface what you already have ({actionable.length})</h3>
        <p className="mb-3 text-xs text-slate-500">
          Evidence-anchored edits that re-surface or re-phrase things already in your resume. No fabrication.
        </p>
        {actionable.length === 0 ? (
          <p className="text-sm text-slate-400">Nothing to re-surface — your strong matches are already visible.</p>
        ) : (
          <ul className="space-y-3">
            {actionable.map((s, i) => (
              <li key={i} className="rounded border border-slate-200 p-3 text-sm">
                <div className="font-medium text-slate-800">{s.requirement}</div>
                <div className="mt-1 text-slate-700">{s.suggestion}</div>
                <div className="mt-2 text-xs text-slate-500">
                  <span className="font-medium text-slate-600">Based on your existing evidence:</span>
                  <ul className="mt-1 list-disc pl-5">
                    {s.basedOnEvidence.map((e, j) => (
                      <li key={j} className="italic">&ldquo;{e}&rdquo;</li>
                    ))}
                  </ul>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Real gaps — collapsed into ONE grouped list, not re-listed per item */}
      {realGaps.length > 0 && (
        <section className="card border-l-4 border-red-400">
          <h3 className="mb-1 font-semibold text-red-700">
            Needs real new experience ({realGaps.length})
          </h3>
          <p className="mb-2 text-xs text-slate-500">
            A rewrite can&apos;t honestly close these — there&apos;s no supporting evidence in your resume. Don&apos;t fabricate them.
          </p>
          <ul className="flex flex-wrap gap-2">
            {realGaps.map((g, i) => (
              <li
                key={i}
                className="rounded bg-red-50 px-2 py-1 text-xs text-red-800"
                title={g.reasoning}
              >
                {g.requirement}
                {g.type === "must_have" && <span className="ml-1 font-semibold">(must-have)</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Subjective traits — assessed at interview, never scored */}
      {subjective.length > 0 && (
        <section className="card">
          <h3 className="mb-1 font-semibold text-slate-700">Assessed at interview — not scored ({subjective.length})</h3>
          <p className="mb-2 text-xs text-slate-500">
            Personality traits the JD asks for that no resume can prove. Excluded from the score on purpose.
          </p>
          <ul className="flex flex-wrap gap-2">
            {subjective.map((t, i) => (
              <li key={i} className="rounded bg-slate-100 px-2 py-1 text-xs text-slate-600">
                {t}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Full per-requirement detail — shown ONCE, collapsible to reduce noise */}
      <section className="card">
        <button
          className="flex w-full items-center justify-between text-left"
          onClick={() => setShowAll((v) => !v)}
        >
          <h3 className="font-semibold text-slate-900">All requirements & evidence ({report.matches.length})</h3>
          <span className="text-sm text-slate-500">{showAll ? "Hide ▲" : "Show ▼"}</span>
        </button>
        {showAll && (
          <div className="mt-3">
            <MatchesTable matches={report.matches} />
          </div>
        )}
      </section>

      {/* Rewrite output */}
      {rewrite && (
        <section className="card">
          <h3 className="mb-2 font-semibold text-slate-900">Tailored resume (proposed)</h3>
          {rewriteViolations.length > 0 && (
            <div className="mb-3 rounded border-l-4 border-red-500 bg-red-50 px-3 py-2 text-sm">
              <div className="font-semibold text-red-700">
                ⚠ This rewrite failed the honesty/structure check and was NOT saved.
              </div>
              <p className="mt-1 text-xs text-red-700">
                It restructured or invented content. Don&apos;t use it as-is:
              </p>
              <ul className="mt-1 list-disc pl-5 text-xs text-red-700">
                {rewriteViolations.map((v, i) => (
                  <li key={i}>{v.detail}</li>
                ))}
              </ul>
            </div>
          )}
          <p className="mb-2 text-xs text-slate-500">
            Review before using. Nothing overwrites your saved master resume automatically — copy what you approve into
            Profile yourself.
          </p>
          <SideBySide proposed={rewrite} />
        </section>
      )}

      {/* Cover letter output */}
      {coverLetter && (
        <section className="card">
          <h3 className="mb-2 font-semibold text-slate-900">Draft cover letter</h3>
          <pre className="whitespace-pre-wrap rounded bg-slate-50 p-3 text-sm text-slate-800">{coverLetter}</pre>
        </section>
      )}

      {/* Company research output */}
      {research && <CompanyResearchView research={research} company={company} />}
    </div>
  );
}

function CitedList({ items }: { items: { text: string; sourceUrl: string }[] }) {
  return (
    <ul className="space-y-2">
      {items.map((p, i) => (
        <li key={i} className="text-sm text-slate-700">
          {p.text}{" "}
          <a
            href={p.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-sky-700 underline"
          >
            [source]
          </a>
        </li>
      ))}
    </ul>
  );
}

function CompanyResearchView({
  research,
  company,
}: {
  research: CompanyResearchResult;
  company: string;
}) {
  return (
    <section className="card space-y-4">
      <div>
        <h3 className="font-semibold text-slate-900">Company research — {company}</h3>
        <p className="mt-1 text-xs text-slate-400">
          Drawn from public web search. Each point cites its source; claims aren&apos;t stated as fact
          beyond what the sources show.
        </p>
      </div>

      <div>
        <div className="mb-1 text-xs font-semibold uppercase text-slate-500">Summary</div>
        <p className="text-sm text-slate-700">{research.summary}</p>
      </div>

      {research.talkingPoints.length > 0 && (
        <div>
          <div className="mb-1 text-xs font-semibold uppercase text-slate-500">Talking points</div>
          <CitedList items={research.talkingPoints} />
        </div>
      )}

      {research.interviewQuestions.length > 0 && (
        <div>
          <div className="mb-1 text-xs font-semibold uppercase text-slate-500">Questions you could ask</div>
          <CitedList items={research.interviewQuestions} />
        </div>
      )}

      {research.sources.length > 0 && (
        <div>
          <div className="mb-1 text-xs font-semibold uppercase text-slate-500">Sources</div>
          <ul className="list-disc space-y-1 pl-5">
            {research.sources.map((s, i) => (
              <li key={i} className="text-xs">
                <a
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sky-700 underline"
                >
                  {s.title || s.url}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function MatchesTable({ matches }: { matches: Match[] }) {
  // must-haves first, then by verdict strength
  const order: Record<Verdict, number> = { none: 0, partial: 1, strong: 2 };
  const sorted = [...matches].sort((a, b) => {
    if (a.type !== b.type) return a.type === "must_have" ? -1 : 1;
    return order[a.verdict] - order[b.verdict];
  });
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-500">
            <th className="py-2 pr-3">Requirement</th>
            <th className="py-2 pr-3">Type</th>
            <th className="py-2 pr-3">Verdict</th>
            <th className="py-2">Evidence</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((m, i) => (
            <tr key={i} className="border-b border-slate-100 align-top">
              <td className="py-2 pr-3">
                <div className="text-slate-800">{m.requirement}</div>
                <div className="text-xs text-slate-400">{m.reasoning}</div>
              </td>
              <td className="py-2 pr-3 whitespace-nowrap">
                <TypeBadge type={m.type} ambiguous={m.ambiguous} />
              </td>
              <td className="py-2 pr-3">
                <VerdictBadge v={m.verdict} />
              </td>
              <td className="py-2">
                {m.evidence.length === 0 ? (
                  <span className="text-xs text-slate-400">— no evidence</span>
                ) : (
                  <ul className="space-y-1">
                    {m.evidence.map((e, j) => (
                      <li key={j} className="text-xs italic text-slate-600">&ldquo;{e}&rdquo;</li>
                    ))}
                  </ul>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SideBySide({ proposed }: { proposed: string }) {
  const [original, setOriginal] = useState<string | null>(null);
  if (original === null) {
    fetch("/api/profile")
      .then((r) => r.json())
      .then((d) => setOriginal(d.profile?.resume_text ?? ""));
  }
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div>
        <div className="mb-1 text-xs font-semibold uppercase text-slate-500">Original</div>
        <pre className="h-96 overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-3 text-xs text-slate-700">
          {original ?? "Loading…"}
        </pre>
      </div>
      <div>
        <div className="mb-1 text-xs font-semibold uppercase text-slate-500">Proposed (tailored)</div>
        <pre className="h-96 overflow-auto whitespace-pre-wrap rounded bg-green-50 p-3 text-xs text-slate-800">
          {proposed}
        </pre>
      </div>
    </div>
  );
}
