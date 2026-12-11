"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ScoreGauge } from "./ScoreGauge";
import { getResume, post, updateAnalysis } from "@/lib/db";
import type { AtsResult } from "@/lib/ats";
import type {
  SavedAnalysis,
  Match,
  Verdict,
  UsageInfo,
  VerdictLevel,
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

export function ReportView({ analysis, usage }: { analysis: SavedAnalysis; usage?: UsageInfo }) {
  const { id, report, job_title: jobTitle, company, jd_text: jdText } = analysis;
  const { score, ceiling, verdict } = report;
  const [resume, setResume] = useState("");
  const [rewrite, setRewrite] = useState(analysis.rewrite);
  const [rewriteViolations, setRewriteViolations] = useState<{ detail: string }[]>([]);
  const [coverLetter, setCoverLetter] = useState(analysis.cover_letter);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    getResume().then((r) => setResume(r.resume_text)).catch(() => {});
  }, []);

  const realGaps = report.gaps.filter((g) => g.kind === "real");
  const actionable = report.suggestions.filter((s) => !s.requiresNewExperience);
  const subjective = report.subjectiveTraits ?? [];
  const trackerLink = `/tracker?${new URLSearchParams({ company, title: jobTitle, link: analysis.source_url ?? "" })}`;

  async function action(kind: "rewrite" | "cover-letter") {
    setBusy(kind);
    setErr(null);
    try {
      const d = await post(`/api/${kind}`, { resumeText: resume, jobTitle, company, jdText, report });
      if (kind === "rewrite") {
        setRewrite(d.text);
        setRewriteViolations(d.valid ? [] : d.violations ?? []);
        // Only keep a rewrite that passed the honesty/structure guard.
        if (d.valid) await updateAnalysis(id, { rewrite: d.text });
      } else {
        setCoverLetter(d.text);
        await updateAnalysis(id, { cover_letter: d.text });
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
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
          </div>
          <div className="flex flex-wrap gap-5">
            <ScoreGauge value={score.fit} title="Current fit" />
            {report.ats && <ScoreGauge value={report.ats.score} title="ATS score" subtitle="keywords + format" />}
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
        <Link className="btn-secondary" href={trackerLink}>
          + Add to tracker
        </Link>
      </div>
      {err && <p className="text-sm text-red-600">{err}</p>}
      {usage && (
        <p className="text-xs text-slate-400">
          This analysis used ~{usage.inputTokens.toLocaleString()} input + {usage.outputTokens.toLocaleString()} output
          ({usage.totalTokens.toLocaleString()} total) tokens on {usage.model}. Gemini free tier — no cost.
        </p>
      )}

      {report.ats && <AtsSection ats={report.ats} />}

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
            the Resume page yourself.
          </p>
          <SideBySide original={resume} proposed={rewrite} />
        </section>
      )}

      {/* Cover letter output */}
      {coverLetter && (
        <section className="card">
          <h3 className="mb-2 font-semibold text-slate-900">Draft cover letter</h3>
          <pre className="whitespace-pre-wrap rounded bg-slate-50 p-3 text-sm text-slate-800">{coverLetter}</pre>
        </section>
      )}

    </div>
  );
}

function AtsSection({ ats }: { ats: AtsResult }) {
  return (
    <section className="card">
      <h3 className="mb-1 font-semibold text-slate-900">ATS check ({ats.score}/100)</h3>
      <p className="mb-3 text-xs text-slate-500">
        How an applicant tracking system might read your resume for this job: {ats.keywordScore}% of the job&apos;s key
        terms appear in your resume. Only add a missing term if it&apos;s true for you.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <div className="mb-1 text-xs font-semibold uppercase text-slate-500">Found in your resume ({ats.matched.length})</div>
          <ul className="flex flex-wrap gap-1.5">
            {ats.matched.map((k) => (
              <li key={k} className="rounded bg-green-50 px-2 py-0.5 text-xs text-green-800">✓ {k}</li>
            ))}
          </ul>
          <div className="mb-1 mt-3 text-xs font-semibold uppercase text-slate-500">Missing ({ats.missing.length})</div>
          <ul className="flex flex-wrap gap-1.5">
            {ats.missing.map((k) => (
              <li key={k} className="rounded bg-red-50 px-2 py-0.5 text-xs text-red-800">✗ {k}</li>
            ))}
          </ul>
        </div>
        <div>
          <div className="mb-1 text-xs font-semibold uppercase text-slate-500">Format checks</div>
          <ul className="space-y-1 text-sm">
            {ats.checks.map((c) => (
              <li key={c.label} className={c.ok ? "text-slate-700" : "text-red-700"}>
                {c.ok ? "✓" : "✗"} {c.label}
                {!c.ok && <span className="text-xs text-slate-500"> · {c.tip}</span>}
              </li>
            ))}
          </ul>
        </div>
      </div>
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

function SideBySide({ original, proposed }: { original: string; proposed: string }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div>
        <div className="mb-1 text-xs font-semibold uppercase text-slate-500">Original</div>
        <pre className="h-96 overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-3 text-xs text-slate-700">
          {original}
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
