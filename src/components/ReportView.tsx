"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileSignature,
  FileText,
  Lightbulb,
  Sparkles,
  Plus,

  Wand2,
  X,
} from "lucide-react";
import { Spinner, useToast } from "./ui";
import { useAddJob } from "./JobForm";
import { CompanyLogo } from "./CompanyLogo";
import { classify, cvFileName, downloadBlob, letterToPdf, nameFromResume, plain, resumeToPdf, type LineKind } from "@/lib/resumePdf";
import { useProfileName } from "@/lib/profile";
import { ScoreGauge } from "./ScoreGauge";
import { getBank, getResume, post, saveBankUsed, updateAnalysis } from "@/lib/db";
import { isBankEmpty, type BankUsed, type MasterProfile } from "@/lib/bank";
import Link from "next/link";
import type { AtsResult } from "@/lib/ats";
import type { SavedAnalysis, Match, Verdict, UsageInfo, VerdictLevel } from "@/lib/types";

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
      className={`whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-medium ${
        type === "must_have" ? "bg-slate-800 text-white" : "bg-slate-200 text-slate-700"
      }`}
      title={ambiguous ? "Unclear in the job post" : undefined}
    >
      {type === "must_have" ? "must-have" : "preferred"}
      {ambiguous ? " (unclear)" : ""}
    </span>
  );
}

/** Underlined tabs with optional counts. */
function Tabs<T extends string>({
  value,
  onChange,
  tabs,
}: {
  value: T;
  onChange: (v: T) => void;
  tabs: { value: T; label: string; count?: number | string; tone?: string }[];
}) {
  return (
    <div className="-mx-1 flex gap-1 overflow-x-auto border-b border-slate-100 px-1" role="tablist">
      {tabs.map((t) => {
        const on = t.value === value;
        return (
          <button
            key={t.value}
            role="tab"
            aria-selected={on}
            onClick={() => onChange(t.value)}
            className={`-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-semibold transition ${
              on ? "border-brand-600 text-brand-700" : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {t.label}
            {t.count !== undefined && (
              <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${on ? "bg-brand-100 text-brand-700" : (t.tone ?? "bg-slate-100 text-slate-500")}`}>
                {t.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

type FixTab = "wins" | "gaps" | "keywords" | "all";
type DocTab = "resume" | "letter";
type DocView = "pdf" | "edit" | "compare";

export function ReportView({ analysis, usage }: { analysis: SavedAnalysis; usage?: UsageInfo }) {
  const { id, report, job_title: jobTitle, company, jd_text: jdText } = analysis;
  const { score, ceiling, verdict } = report;
  const [resume, setResume] = useState("");
  const [rewrite, setRewrite] = useState(analysis.rewrite);
  const [rewriteViolations, setRewriteViolations] = useState<{ detail: string }[]>([]);
  const [coverLetter, setCoverLetter] = useState(analysis.cover_letter);
  const [bank, setBank] = useState<MasterProfile | null>(null);
  const [bankUsed, setBankUsed] = useState<BankUsed | null>(analysis.bank_used ?? null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [fixTab, setFixTab] = useState<FixTab>("wins");
  const [docTab, setDocTab] = useState<DocTab>("resume");
  const [view, setView] = useState<DocView>("pdf");
  const docs = useRef<HTMLDivElement>(null);
  const addJob = useAddJob();

  useEffect(() => {
    getResume()
      .then((r) => setResume(r.resume_text))
      .catch(() => {});
    // Optional: the Master Profile. Empty or missing just means "resume only".
    getBank()
      .then((b) => setBank(isBankEmpty(b) ? null : b))
      .catch(() => {});
  }, []);

  const realGaps = report.gaps.filter((g) => g.kind === "real");
  const actionable = report.suggestions.filter((s) => !s.requiresNewExperience);
  const subjective = report.subjectiveTraits ?? [];

  async function action(kind: "rewrite" | "cover-letter") {
    setBusy(kind);
    setErr(null);
    setDocTab(kind === "rewrite" ? "resume" : "letter");
    setView("pdf");
    // On phones the documents panel sits below: bring it into view.
    if (window.innerWidth < 1024) docs.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    try {
      const d = await post(`/api/${kind}`, { resumeText: resume, jobTitle, company, jdText, report, bank });
      if (kind === "rewrite") {
        setRewrite(d.text);
        setRewriteViolations(d.valid ? [] : d.violations ?? []);
        // Only keep a rewrite that passed the honesty/structure guard.
        if (d.valid) {
          await updateAnalysis(id, { rewrite: d.text });
          setBankUsed(d.bankUsed ?? null);
          saveBankUsed(id, d.bankUsed ?? null).catch(() => {});
        }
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
  const docText = docTab === "resume" ? rewrite : coverLetter;
  const docBusy = busy === (docTab === "resume" ? "rewrite" : "cover-letter");

  return (
    <div className="space-y-5">
      {/* ── Summary ─────────────────────────────────────────────────────── */}
      <div className="card">
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-center">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <CompanyLogo name={company || jobTitle} link={analysis.source_url ?? undefined} size={44} />
              <div className="min-w-0">
                <h2 className="truncate text-xl font-bold tracking-tight text-slate-900">{jobTitle || "Untitled role"}</h2>
                <div className="flex items-center gap-2 text-sm text-slate-500">
                  <span className="truncate">{company || "No company"}</span>
                  {analysis.source_url && (
                    <a href={analysis.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 items-center gap-1 text-brand-600 hover:text-brand-800">
                      <ExternalLink className="h-3.5 w-3.5" /> Job post
                    </a>
                  )}
                </div>
              </div>
            </div>
            {verdict ? (
              <div className={`mt-4 rounded-xl border-l-4 ${lvl.border} ${lvl.bg} px-4 py-3`}>
                <div className={`font-semibold ${lvl.text}`}>{verdict.headline}</div>
                <p className="mt-1 text-sm text-slate-700">{verdict.reasoning}</p>
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-600">{report.oneLineRead}</p>
            )}
            {verdict && report.oneLineRead && <p className="mt-2 text-sm text-slate-500">{report.oneLineRead}</p>}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:w-[440px]">
            <ScoreGauge compact value={score.fit} title="Your fit" />
            {report.ats && <ScoreGauge compact value={report.ats.score} title="ATS score" />}
            {ceiling && <ScoreGauge compact value={ceiling.fit} title="Possible fit" subtitle="after tailoring" />}
            <ScoreGauge compact value={score.mustHaveCoverage} title="Must-haves" subtitle={`${score.mustHaveCovered} of ${score.mustHaveTotal}`} />
          </div>
        </div>
        {score.requirementFit !== undefined && (
          <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
            Fit = requirements met <b className="text-slate-700">{score.requirementFit}</b> (75%) + job keywords in your resume{" "}
            <b className="text-slate-700">{score.keywordFit}</b> (25%)
            {score.mustHaveCap !== undefined && (
              <>
                , capped at <b className="text-slate-700">{score.mustHaveCap}</b> because must-haves are missing
              </>
            )}
            . Honest guidance, not a rule. The choice to apply is yours.
          </p>
        )}
      </div>

      {/* ── Actions ─────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-primary" disabled={busy !== null} onClick={() => action("rewrite")}>
          {busy === "rewrite" ? <Spinner /> : <Wand2 className="h-4 w-4" />}
          {busy === "rewrite" ? "Tailoring…" : rewrite ? "Tailor again" : "Tailor my resume"}
        </button>
        <button className="btn-secondary" disabled={busy !== null} onClick={() => action("cover-letter")}>
          {busy === "cover-letter" ? <Spinner /> : <FileSignature className="h-4 w-4" />}
          {busy === "cover-letter" ? "Writing…" : coverLetter ? "New cover letter" : "Write cover letter"}
        </button>
        <button className="btn-secondary" onClick={() => addJob({ company, job_title: jobTitle, link: analysis.source_url ?? "" })}>
          <Plus className="h-4 w-4" /> Add to tracker
        </button>
        {usage && (
          <span className="ml-auto text-xs text-slate-400">
            {usage.totalTokens.toLocaleString()} tokens on {usage.model}, free tier
          </span>
        )}
      </div>
      {err && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{err}</div>}

      {/* ── Two columns: what to fix | your documents ──────────────────── */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start">
        <section className="card p-0">
          <div className="px-5 pt-3">
            <Tabs
              value={fixTab}
              onChange={setFixTab}
              tabs={[
                { value: "wins", label: "Quick wins", count: actionable.length },
                { value: "gaps", label: "Gaps", count: realGaps.length, tone: realGaps.length ? "bg-red-50 text-red-600" : undefined },
                ...(report.ats ? [{ value: "keywords" as FixTab, label: "Keywords", count: `${report.ats.keywordScore}%` }] : []),
                { value: "all", label: "All requirements", count: report.matches.length },
              ]}
            />
          </div>
          <div className="max-h-none p-5 lg:max-h-[calc(100vh-9rem)] lg:overflow-y-auto">
            {fixTab === "wins" && <QuickWins items={actionable} />}
            {fixTab === "gaps" && <Gaps gaps={realGaps} subjective={subjective} />}
            {fixTab === "keywords" && report.ats && <AtsSection ats={report.ats} />}
            {fixTab === "all" && <MatchesList matches={report.matches} />}
          </div>
        </section>

        <section ref={docs} className="card scroll-mt-20 p-0 lg:sticky lg:top-20">
          <div className="flex flex-wrap items-end justify-between gap-2 px-5 pt-3">
            <div className="min-w-0 flex-1">
              <Tabs
                value={docTab}
                onChange={(t) => {
                  setDocTab(t);
                  if (t === "letter" && view === "compare") setView("pdf");
                }}
                tabs={[
                  { value: "resume", label: "Tailored resume" },
                  { value: "letter", label: "Cover letter" },
                ]}
              />
            </div>
          </div>
          <div className="p-5">
            {docBusy ? (
              <div className="flex h-[60vh] flex-col items-center justify-center gap-3 rounded-xl bg-slate-50 text-center">
                <Spinner className="h-6 w-6 text-brand-600" />
                <p className="text-sm font-medium text-slate-700">{docTab === "resume" ? "Tailoring your resume…" : "Writing your cover letter…"}</p>
                <p className="text-xs text-slate-400">About 20 seconds. Only real things from your resume are used.</p>
              </div>
            ) : !docText ? (
              <DocEmpty kind={docTab} busy={busy !== null} onMake={() => action(docTab === "resume" ? "rewrite" : "cover-letter")} />
            ) : (
              <>
                {docTab === "resume" && bankUsed && <BankUsedStrip used={bankUsed} />}
                {docTab === "resume" && rewriteViolations.length > 0 && (
                  <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                    <div className="font-semibold">Please check this version before you use it</div>
                    <p className="mt-0.5 text-xs">Our fact check thinks a few things may not match your original CV:</p>
                    <ul className="mt-1 list-disc pl-5 text-xs">
                      {rewriteViolations.slice(0, 5).map((v, i) => (
                        <li key={i}>{v.detail}</li>
                      ))}
                      {rewriteViolations.length > 5 && <li>and {rewriteViolations.length - 5} more</li>}
                    </ul>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <button className="btn-secondary px-3 py-1.5 text-xs" disabled={busy !== null} onClick={() => action("rewrite")}>
                        <Wand2 className="h-3.5 w-3.5" /> Try again
                      </button>
                      <button
                        className="btn-secondary px-3 py-1.5 text-xs"
                        onClick={() => {
                          setRewriteViolations([]);
                          updateAnalysis(id, { rewrite }).catch(() => {});
                        }}
                      >
                        <Check className="h-3.5 w-3.5" /> It&apos;s correct, keep it
                      </button>
                    </div>
                  </div>
                )}
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-xl bg-slate-100 p-1" role="tablist" aria-label="View">
                    {(
                      [
                        ["pdf", "PDF preview"],
                        ["edit", "Edit text"],
                        ...(docTab === "resume" && resume ? [["compare", "Compare"]] : []),
                      ] as [DocView, string][]
                    ).map(([v, label]) => (
                      <button
                        key={v}
                        role="tab"
                        aria-selected={view === v}
                        onClick={() => setView(v)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                          view === v ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <DocButtons text={docText} letter={docTab === "letter"} resume={resume} />
                </div>

                {view === "pdf" && <PdfPreview text={docText} letter={docTab === "letter"} />}
                {view === "edit" && (
                  <>
                    <textarea
                      className={`textarea h-[calc(100vh-17rem)] min-h-[420px] leading-relaxed ${docTab === "resume" ? "font-mono text-[13px]" : "text-sm"}`}
                      value={docText}
                      onChange={(e) => (docTab === "resume" ? setRewrite(e.target.value) : setCoverLetter(e.target.value))}
                      onBlur={() =>
                        updateAnalysis(id, docTab === "resume" ? { rewrite } : { cover_letter: coverLetter }).catch(() => {})
                      }
                      aria-label={docTab === "resume" ? "Tailored resume text" : "Cover letter text"}
                    />
                    <p className="mt-2 text-xs text-slate-400">Changes save when you click away. Your saved resume isn&apos;t changed.</p>
                  </>
                )}
                {view === "compare" && rewrite && <SideBySide original={resume} proposed={rewrite} />}
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

/** Which Master Profile items the tailored resume pulled in. */
function BankUsedStrip({ used }: { used: BankUsed }) {
  const all = [...used.items, ...used.skills];
  return (
    <div className="mb-3 rounded-xl border border-violet-100 bg-violet-50/60 px-3.5 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-violet-800">
        <span className="inline-flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5" /> Added from your Master Profile ({all.length})
        </span>
        <Link href="/settings" className="font-medium text-violet-600 hover:text-violet-900">
          Edit profile
        </Link>
      </div>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {used.items.map((t) => (
          <li key={t} className="rounded-md bg-white px-2 py-0.5 text-xs font-medium text-violet-800 ring-1 ring-violet-200">
            {t}
          </li>
        ))}
        {used.skills.map((t) => (
          <li key={t} className="rounded-md bg-violet-100/70 px-2 py-0.5 text-xs text-violet-700">
            {t}
          </li>
        ))}
      </ul>
    </div>
  );
}

function DocEmpty({ kind, busy, onMake }: { kind: DocTab; busy: boolean; onMake: () => void }) {
  const resume = kind === "resume";
  return (
    <div className="flex min-h-[46vh] flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 px-6 py-10 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
        {resume ? <FileText className="h-6 w-6" /> : <FileSignature className="h-6 w-6" />}
      </span>
      <h3 className="mt-3 font-semibold text-slate-900">{resume ? "Tailor your resume to this job" : "Write a cover letter"}</h3>
      <p className="mt-1 max-w-sm text-sm text-slate-500">
        {resume
          ? "We rewrite your resume in this job's words and bring your best matches forward. Nothing is made up. If you filled in a Master Profile in Settings, the best extra skills and projects are added too."
          : "A short letter for this job, based only on your resume. You can edit it before you download."}
      </p>
      <button className="btn-primary mt-4" disabled={busy} onClick={onMake}>
        {resume ? <Wand2 className="h-4 w-4" /> : <FileSignature className="h-4 w-4" />}
        {resume ? "Tailor my resume" : "Write cover letter"}
      </button>
    </div>
  );
}

function DocButtons({ text, letter, resume }: { text: string; letter: boolean; resume: string }) {
  const toast = useToast();
  const { name } = useProfileName();
  const kind = letter ? "Cover letter" : "Resume";
  const who = name || nameFromResume(resume) || nameFromResume(text);
  const file = cvFileName(who, letter ? "cover_letter" : "cv");
  return (
    <div className="ml-auto flex items-center gap-2">
      <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => navigator.clipboard.writeText(text).then(() => toast("Copied"))}>
        <Copy className="h-3.5 w-3.5" /> Copy
      </button>
      <button
        className="btn-primary px-3 py-1.5 text-xs"
        title={`Saves as ${file}`}
        onClick={() => {
          downloadBlob(letter ? letterToPdf(text, kind) : resumeToPdf(text, kind), file);
          toast(`Downloaded ${file}`);
        }}
      >
        <Download className="h-3.5 w-3.5" /> Download PDF
      </button>
    </div>
  );
}

function PdfPreview({ text, letter }: { text: string; letter: boolean }) {
  const [inline, setInline] = useState<boolean | null>(null);
  useEffect(() => {
    setInline((navigator as Navigator & { pdfViewerEnabled?: boolean }).pdfViewerEnabled !== false);
  }, []);
  const url = useMemo(() => {
    const kind = letter ? "Cover letter" : "Resume";
    return URL.createObjectURL(letter ? letterToPdf(text, kind) : resumeToPdf(text, kind));
  }, [text, letter]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  if (inline === null) return <div className="h-[calc(100vh-15rem)] min-h-[480px] rounded-xl bg-slate-50" />;
  if (inline) {
    return (
      <iframe
        src={`${url}#toolbar=0&navpanes=0&view=FitH`}
        title={letter ? "Cover letter PDF" : "Resume PDF"}
        className="h-[calc(100vh-15rem)] min-h-[480px] w-full rounded-xl border border-slate-100 bg-slate-50"
      />
    );
  }
  // No built-in PDF viewer (most phones): show the same layout as a page.
  return (
    <div className="space-y-3">
      <PagePreview text={text} letter={letter} />
      <a href={url} target="_blank" rel="noopener noreferrer" className="btn-secondary w-full">
        <ExternalLink className="h-4 w-4" /> Open the PDF
      </a>
    </div>
  );
}

/** A paper-like preview that follows the PDF's layout rules. */
function PagePreview({ text, letter }: { text: string; letter: boolean }) {
  const lines = letter ? text.split("\n").map((t) => ({ kind: (t.trim() ? "text" : "blank") as LineKind, text: t })) : classify(plain(text).split("\n"));
  return (
    <div className="max-h-[calc(100vh-15rem)] min-h-[420px] overflow-auto rounded-xl bg-slate-100 p-3 sm:p-5">
      <div className="mx-auto max-w-[640px] bg-white px-6 py-8 font-[Helvetica,Arial,sans-serif] text-[12px] leading-snug text-slate-900 shadow-sm sm:px-10">
        {lines.map((l, i) => {
          switch (l.kind) {
            case "name":
              return <div key={i} className="text-center text-xl font-bold">{l.text}</div>;
            case "contact":
              return <div key={i} className="text-center text-[11px] text-slate-600">{l.text}</div>;
            case "heading":
              return <div key={i} className="mb-1 mt-4 border-b border-slate-300 pb-0.5 text-[12px] font-bold tracking-wide">{l.text}</div>;
            case "role":
              return <div key={i} className="mt-2 font-bold">{l.text}</div>;
            case "bullet":
              return <div key={i} className="relative pl-4 before:absolute before:left-1 before:content-['•']">{l.text}</div>;
            case "blank":
              return <div key={i} className="h-2" />;
            default:
              return <div key={i}>{l.text}</div>;
          }
        })}
      </div>
    </div>
  );
}

function QuickWins({ items }: { items: { requirement: string; suggestion: string; basedOnEvidence: string[] }[] }) {
  if (items.length === 0) return <p className="text-sm text-slate-500">Nothing to add. Your strong matches already show.</p>;
  return (
    <>
      <p className="mb-3 flex items-center gap-1.5 text-xs text-slate-500">
        <Lightbulb className="h-3.5 w-3.5 text-amber-500" /> Things you already have but don&apos;t show well. Tailoring fixes these.
      </p>
      <ul className="space-y-2.5">
        {items.map((s, i) => (
          <li key={i} className="rounded-xl border border-slate-100 bg-slate-50/60 p-3.5 text-sm">
            <div className="font-semibold text-slate-800">{s.requirement}</div>
            <div className="mt-1 text-slate-600">{s.suggestion}</div>
            {s.basedOnEvidence.length > 0 && (
              <div className="mt-2 border-l-2 border-slate-200 pl-2.5 text-xs italic text-slate-500">
                {s.basedOnEvidence.map((e, j) => (
                  <div key={j}>&ldquo;{e}&rdquo;</div>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

function Gaps({ gaps, subjective }: { gaps: { requirement: string; reasoning: string; type: string }[]; subjective: string[] }) {
  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2 text-xs text-slate-500">
          Your resume has no proof of these. A rewrite can&apos;t fix them. Build the skill, or mention related work in a cover letter.
        </p>
        {gaps.length === 0 ? (
          <p className="text-sm text-emerald-700">No real gaps. Nice.</p>
        ) : (
          <ul className="space-y-2">
            {gaps.map((g, i) => (
              <li key={i} className="flex items-start gap-2.5 rounded-xl bg-red-50/60 p-3 text-sm">
                <X className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
                <div className="min-w-0">
                  <div className="font-medium text-slate-800">
                    {g.requirement} {g.type === "must_have" && <TypeBadge type="must_have" />}
                  </div>
                  {g.reasoning && <div className="mt-0.5 text-xs text-slate-500">{g.reasoning}</div>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      {subjective.length > 0 && (
        <div>
          <div className="mb-1 text-xs font-semibold uppercase text-slate-500">Judged at interview, not scored</div>
          <ul className="flex flex-wrap gap-1.5">
            {subjective.map((t, i) => (
              <li key={i} className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                {t}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function AtsSection({ ats }: { ats: AtsResult }) {
  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-500">
        Resume filters look for the job&apos;s key words. {ats.keywordScore}% of them are in your resume. Only add a missing word if it&apos;s true for you.
      </p>
      <div>
        <div className="mb-1.5 text-xs font-semibold uppercase text-slate-500">Missing ({ats.missing.length})</div>
        <ul className="flex flex-wrap gap-1.5">
          {ats.missing.map((k) => (
            <li key={k} className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-2 py-1 text-xs font-medium text-red-700">
              <X className="h-3 w-3" /> {k}
            </li>
          ))}
        </ul>
      </div>
      <div>
        <div className="mb-1.5 text-xs font-semibold uppercase text-slate-500">Found ({ats.matched.length})</div>
        <ul className="flex flex-wrap gap-1.5">
          {ats.matched.map((k) => (
            <li key={k} className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700">
              <Check className="h-3 w-3" /> {k}
            </li>
          ))}
        </ul>
      </div>
      <div>
        <div className="mb-1.5 text-xs font-semibold uppercase text-slate-500">Format checks</div>
        <ul className="grid gap-1.5 text-sm sm:grid-cols-2">
          {ats.checks.map((c) => (
            <li key={c.label} className="flex gap-2">
              <span
                className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                  c.ok ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"
                }`}
              >
                {c.ok ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
              </span>
              <span className={c.ok ? "text-slate-600" : "text-slate-900"}>
                {c.label}
                {!c.ok && <span className="block text-xs text-slate-500">{c.tip}</span>}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function MatchesList({ matches }: { matches: Match[] }) {
  // Must-haves first, then weakest first.
  const order: Record<Verdict, number> = { none: 0, partial: 1, strong: 2 };
  const sorted = [...matches].sort((a, b) => {
    if (a.type !== b.type) return a.type === "must_have" ? -1 : 1;
    return order[a.verdict] - order[b.verdict];
  });
  return (
    <ul className="divide-y divide-slate-100">
      {sorted.map((m, i) => (
        <li key={i} className="py-3 first:pt-0">
          <div className="flex flex-wrap items-center gap-2">
            <VerdictBadge v={m.verdict} />
            <TypeBadge type={m.type} ambiguous={m.ambiguous} />
            <span className="text-sm font-medium text-slate-800">{m.requirement}</span>
          </div>
          {m.reasoning && <div className="mt-1 text-xs text-slate-500">{m.reasoning}</div>}
          {m.evidence.length > 0 && (
            <div className="mt-1.5 border-l-2 border-slate-200 pl-2.5 text-xs italic text-slate-500">
              {m.evidence.map((e, j) => (
                <div key={j}>&ldquo;{e}&rdquo;</div>
              ))}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function SideBySide({ original, proposed }: { original: string; proposed: string }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {[
        ["Original", original, "bg-slate-50 text-slate-700"],
        ["Tailored", proposed, "bg-brand-50 text-slate-800"],
      ].map(([label, text, tone]) => (
        <div key={label} className="min-w-0">
          <div className="mb-1 text-xs font-semibold uppercase text-slate-500">{label}</div>
          <pre className={`h-[calc(100vh-17rem)] min-h-[420px] overflow-auto whitespace-pre-wrap rounded-xl p-4 text-xs leading-relaxed ${tone}`}>{text}</pre>
        </div>
      ))}
    </div>
  );
}

