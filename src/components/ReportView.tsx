"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, Copy, Download, Eye, EyeOff, FileSignature, Plus, Wand2, X } from "lucide-react";
import { PdfFrame, Spinner, useToast } from "./ui";
import { useAddJob } from "./JobForm";
import { downloadBlob, letterToPdf, pdfName, resumeToPdf } from "@/lib/resumePdf";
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
  strong: { bg: "bg-emerald-50", text: "text-emerald-700", label: "Strong" },
  partial: { bg: "bg-amber-50", text: "text-amber-700", label: "Partial" },
  none: { bg: "bg-red-50", text: "text-red-700", label: "Missing" },
};

const LEVEL_STYLE: Record<VerdictLevel, { border: string; bg: string; text: string }> = {
  strong: { border: "border-emerald-500", bg: "bg-emerald-50", text: "text-emerald-800" },
  worth_a_shot: { border: "border-brand-500", bg: "bg-brand-50", text: "text-brand-900" },
  stretch: { border: "border-amber-500", bg: "bg-amber-50", text: "text-amber-800" },
  rewrite_wont_close: { border: "border-red-500", bg: "bg-red-50", text: "text-red-800" },
};

function VerdictBadge({ v }: { v: Verdict }) {
  const s = VERDICT_STYLE[v];
  return <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${s.bg} ${s.text}`}>{s.label}</span>;
}

function TypeBadge({ type, ambiguous }: { type: string; ambiguous?: boolean }) {
  return (
    <span
      className={`rounded-md px-1.5 py-0.5 text-[11px] font-medium ${
        type === "must_have" ? "bg-slate-800 text-white" : "bg-slate-200 text-slate-700"
      }`}
      title={ambiguous ? "Ambiguous in JD" : undefined}
    >
      {type === "must_have" ? "must-have" : "preferred"}
      {ambiguous ? " (unclear)" : ""}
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
  const toast = useToast();

  useEffect(() => {
    getResume().then((r) => setResume(r.resume_text)).catch(() => {});
  }, []);

  const realGaps = report.gaps.filter((g) => g.kind === "real");
  const actionable = report.suggestions.filter((s) => !s.requiresNewExperience);
  const subjective = report.subjectiveTraits ?? [];
  const addJob = useAddJob();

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
            <h2 className="text-xl font-bold tracking-tight text-slate-900">
              {jobTitle || "Untitled role"} {company && <span className="text-slate-400">· {company}</span>}
            </h2>
            <p className="mt-1 text-sm text-slate-600">{report.oneLineRead}</p>
          </div>
          <div className="grid w-full grid-cols-2 gap-3 sm:grid-cols-4">
            <ScoreGauge value={score.fit} title="Current fit" />
            {report.ats && <ScoreGauge value={report.ats.score} title="ATS score" subtitle="keywords and format" />}
            {ceiling && (
              <ScoreGauge value={ceiling.fit} title="Possible fit" subtitle="if you show all you have" />
            )}
            <ScoreGauge
              value={score.mustHaveCoverage}
              title="Must-haves"
              subtitle={`${score.mustHaveCovered} of ${score.mustHaveTotal} covered`}
            />
          </div>
        </div>

        {score.requirementFit !== undefined && (
          <p className="mt-3 text-xs text-slate-500">
            How your fit is worked out: requirements met <b className="text-slate-700">{score.requirementFit}</b> (75%) + job keywords
            in your resume <b className="text-slate-700">{score.keywordFit}</b> (25%)
            {score.mustHaveCap !== undefined && (
              <>
                , capped at <b className="text-slate-700">{score.mustHaveCap}</b> because must-haves are missing
              </>
            )}
            .
          </p>
        )}

        {/* Plain-English verdict */}
        {verdict && (
          <div className={`mt-5 rounded-xl border-l-4 ${lvl.border} ${lvl.bg} px-4 py-3`}>
            <div className={`font-semibold ${lvl.text}`}>{verdict.headline}</div>
            <p className="mt-1 text-sm text-slate-700">{verdict.reasoning}</p>
            <p className="mt-1 text-[11px] text-slate-400">
              Honest guidance, not a rule. The choice to apply is always yours.
            </p>
          </div>
        )}
      </div>

      {/* Action buttons */}
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" disabled={busy !== null} onClick={() => action("rewrite")}>
          {busy === "rewrite" ? <Spinner /> : <Wand2 className="h-4 w-4" />}
          {busy === "rewrite" ? "Rewriting…" : "Tailor my resume"}
        </button>
        <button className="btn-secondary" disabled={busy !== null} onClick={() => action("cover-letter")}>
          {busy === "cover-letter" ? <Spinner /> : <FileSignature className="h-4 w-4" />}
          {busy === "cover-letter" ? "Writing…" : "Write cover letter"}
        </button>
        <button className="btn-secondary" onClick={() => addJob({ company, job_title: jobTitle, link: analysis.source_url ?? "" })}>
          <Plus className="h-4 w-4" /> Add to tracker
        </button>
      </div>
      {err && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{err}</div>}
      {usage && (
        <p className="text-xs text-slate-400">
          Used about {usage.totalTokens.toLocaleString()} tokens on {usage.model}. Free with the Gemini free tier.
        </p>
      )}

      {report.ats && <AtsSection ats={report.ats} />}

      {/* Actionable suggestions FIRST — the things a rewrite can actually fix */}
      <section className="card">
        <h3 className="mb-1 font-semibold text-slate-900">Quick wins: show what you already have ({actionable.length})</h3>
        <p className="mb-3 text-xs text-slate-500">
          Edits based on things already in your resume. Nothing made up.
        </p>
        {actionable.length === 0 ? (
          <p className="text-sm text-slate-400">Nothing to add. Your strong matches already show.</p>
        ) : (
          <ul className="space-y-3">
            {actionable.map((s, i) => (
              <li key={i} className="rounded-xl border border-slate-200 p-4 text-sm">
                <div className="font-medium text-slate-800">{s.requirement}</div>
                <div className="mt-1 text-slate-700">{s.suggestion}</div>
                <div className="mt-2 text-xs text-slate-500">
                  <span className="font-medium text-slate-600">Based on:</span>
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
        <section className="card">
          <h3 className="mb-1 font-semibold text-red-700">
            Gaps a rewrite can't fix ({realGaps.length})
          </h3>
          <p className="mb-2 text-xs text-slate-500">
            Your resume has no proof of these. Build the skill or mention it in a cover letter. Don&apos;t make it up.
          </p>
          <ul className="flex flex-wrap gap-2">
            {realGaps.map((g, i) => (
              <li
                key={i}
                className="rounded-lg bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700"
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
          <h3 className="mb-1 font-semibold text-slate-700">Judged at interview, not scored ({subjective.length})</h3>
          <p className="mb-2 text-xs text-slate-500">
            Traits the job asks for that no resume can prove. Left out of the score on purpose.
          </p>
          <ul className="flex flex-wrap gap-2">
            {subjective.map((t, i) => (
              <li key={i} className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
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
          <h3 className="font-semibold text-slate-900">Every requirement ({report.matches.length})</h3>
          <ChevronDown className={`h-5 w-5 text-slate-400 transition ${showAll ? "rotate-180" : ""}`} />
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
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold text-slate-900">Tailored resume</h3>
            <PdfActions text={rewrite} kind="Resume" parts={[jobTitle, company]} />
          </div>
          {rewriteViolations.length > 0 && (
            <div className="mb-3 rounded-xl bg-red-50 px-4 py-3 text-sm">
              <div className="font-semibold text-red-700">
                This rewrite failed the honesty check and was not saved.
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
            Edit anything below, then download. The PDF is ATS friendly: one column, real text, standard font. Your saved resume isn&apos;t changed.
          </p>
          <textarea
            className="textarea h-[420px] font-mono text-[13px] leading-relaxed"
            value={rewrite}
            onChange={(e) => setRewrite(e.target.value)}
            onBlur={() => updateAnalysis(id, { rewrite }).catch(() => {})}
            aria-label="Tailored resume text"
          />
          <details className="mt-3">
            <summary className="cursor-pointer text-sm font-medium text-slate-500 hover:text-slate-800">Compare with your original</summary>
            <div className="mt-3">
              <SideBySide original={resume} proposed={rewrite} />
            </div>
          </details>
        </section>
      )}

      {/* Cover letter output */}
      {coverLetter && (
        <section className="card">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">Cover letter</h3>
            <PdfActions text={coverLetter} kind="Cover letter" parts={[jobTitle, company]} letter />
          </div>
          <textarea
            className="textarea h-80 text-sm leading-relaxed"
            value={coverLetter}
            onChange={(e) => setCoverLetter(e.target.value)}
            onBlur={() => updateAnalysis(id, { cover_letter: coverLetter }).catch(() => {})}
            aria-label="Cover letter text"
          />
        </section>
      )}

    </div>
  );
}

/** Preview, download and copy buttons for text that becomes a PDF. */
function PdfActions({ text, kind, parts, letter = false }: { text: string; kind: string; parts: string[]; letter?: boolean }) {
  const toast = useToast();
  const [show, setShow] = useState(false);
  const url = useMemo(() => {
    if (!show) return null;
    return URL.createObjectURL(letter ? letterToPdf(text, kind) : resumeToPdf(text, kind));
  }, [show, text, kind, letter]);
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <button className="btn-secondary py-1.5 text-xs" onClick={() => navigator.clipboard.writeText(text).then(() => toast("Copied"))}>
          <Copy className="h-3.5 w-3.5" /> Copy
        </button>
        <button className="btn-secondary py-1.5 text-xs" onClick={() => setShow((v) => !v)}>
          {show ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />} {show ? "Hide PDF" : "Preview PDF"}
        </button>
        <button
          className="btn-primary py-1.5 text-xs"
          onClick={() => downloadBlob(letter ? letterToPdf(text, kind) : resumeToPdf(text, kind), pdfName(kind, ...parts))}
        >
          <Download className="h-3.5 w-3.5" /> Download PDF
        </button>
      </div>
      {url && (
        <div className="mt-3 basis-full">
          <PdfFrame src={url} title={`${kind} PDF preview`} className="h-[560px]" />
        </div>
      )}
    </>
  );
}

function AtsSection({ ats }: { ats: AtsResult }) {
  return (
    <section className="card">
      <h3 className="mb-1 font-semibold text-slate-900">ATS check: {ats.score}/100</h3>
      <p className="mb-3 text-xs text-slate-500">
        Resume filters look for the job&apos;s key words. {ats.keywordScore}% of them are in your resume. Only add a missing
        word if it&apos;s true for you.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <div className="mb-1 text-xs font-semibold uppercase text-slate-500">Found in your resume ({ats.matched.length})</div>
          <ul className="flex flex-wrap gap-1.5">
            {ats.matched.map((k) => (
              <li key={k} className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700"><Check className="h-3 w-3" /> {k}</li>
            ))}
          </ul>
          <div className="mb-1 mt-3 text-xs font-semibold uppercase text-slate-500">Missing ({ats.missing.length})</div>
          <ul className="flex flex-wrap gap-1.5">
            {ats.missing.map((k) => (
              <li key={k} className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-2 py-1 text-xs font-medium text-red-700"><X className="h-3 w-3" /> {k}</li>
            ))}
          </ul>
        </div>
        <div>
          <div className="mb-1 text-xs font-semibold uppercase text-slate-500">Format checks</div>
          <ul className="space-y-1 text-sm">
            {ats.checks.map((c) => (
              <li key={c.label} className="flex gap-2">
                <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${c.ok ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}`}>
                  {c.ok ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
                </span>
                <span className={c.ok ? "text-slate-700" : "text-slate-900"}>
                  {c.label}
                  {!c.ok && <span className="block text-xs text-slate-500">{c.tip}</span>}
                </span>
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
                  <span className="text-xs text-slate-400">No proof found</span>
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
        <pre className="h-96 overflow-auto whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-xs leading-relaxed text-slate-700">
          {original}
        </pre>
      </div>
      <div>
        <div className="mb-1 text-xs font-semibold uppercase text-slate-500">Tailored</div>
        <pre className="h-96 overflow-auto whitespace-pre-wrap rounded-xl bg-brand-50 p-4 text-xs leading-relaxed text-slate-800">
          {proposed}
        </pre>
      </div>
    </div>
  );
}
