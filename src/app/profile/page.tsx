"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Download, FileText, PencilLine, ScanSearch, UploadCloud, UserRound } from "lucide-react";
import { authHeaders, getResume, resumeFileUrl, saveResume, saveResumeFile } from "@/lib/db";
import { cvFileName, downloadBlob, nameFromResume, resumeToPdf } from "@/lib/resumePdf";
import { useProfileName } from "@/lib/profile";
import { NameForm } from "@/components/ProfileName";
import { LoadingBlock, PageHeader, PdfFrame, Segmented, Spinner, useToast } from "@/components/ui";

type View = "pdf" | "text";

export default function ProfilePage() {
  const toast = useToast();
  const [loaded, setLoaded] = useState(false);
  const [resumeText, setResumeText] = useState("");
  const [saved, setSaved] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [view, setView] = useState<View>("pdf");
  const [source, setSource] = useState<"file" | "text">("file");
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { name, email } = useProfileName();

  useEffect(() => {
    getResume()
      .then((r) => {
        setResumeText(r.resume_text);
        setSaved(r.resume_text);
        setFileName(r.file_name);
        setUpdatedAt(r.updated_at);
      })
      .catch((e) => toast(e.message, true))
      .finally(() => setLoaded(true));
    resumeFileUrl().then(setFileUrl);
  }, [toast]);

  async function upload(file: File | undefined) {
    if (!file) return;
    setParsing(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/parse", { method: "POST", body: form, headers: await authHeaders() });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Couldn't read that file");
      // Save straight away: uploading a new resume is a clear intent.
      const r = await saveResume(d.text, d.fileName);
      setResumeText(d.text);
      setSaved(d.text);
      setFileName(d.fileName);
      setUpdatedAt(r.updated_at);
      const kept = await saveResumeFile(file).catch(() => false);
      setFileUrl(kept ? await resumeFileUrl() : null);
      setSource(kept ? "file" : "text");
      setView("pdf");
      toast("Resume saved");
    } catch (err) {
      toast((err as Error).message, true);
    } finally {
      setParsing(false);
      if (input.current) input.current.value = "";
    }
  }

  async function save() {
    setSaving(true);
    try {
      setUpdatedAt((await saveResume(resumeText, fileName)).updated_at);
      setSaved(resumeText);
      toast("Resume saved");
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setSaving(false);
    }
  }

  // A clean PDF made from the saved text (used when there's no original PDF, and for download).
  const textPdfUrl = useMemo(() => (saved.trim() ? URL.createObjectURL(resumeToPdf(saved, "Resume")) : null), [saved]);
  useEffect(() => () => {
    if (textPdfUrl) URL.revokeObjectURL(textPdfUrl);
  }, [textPdfUrl]);

  if (!loaded) return <LoadingBlock />;
  const words = resumeText.trim() ? resumeText.trim().split(/\s+/).length : 0;
  const dirty = resumeText !== saved;
  const hasResume = Boolean(saved.trim());
  const pdfUrl = source === "file" && fileUrl ? fileUrl : textPdfUrl;

  const uploader = (big: boolean) => (
    <>
      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          upload(e.dataTransfer.files[0]);
        }}
        disabled={parsing}
        className={
          big
            ? `flex w-full flex-col items-center rounded-3xl border-2 border-dashed bg-white px-6 py-16 text-center transition ${
                drag ? "border-indigo-500 bg-indigo-50" : "border-slate-200 hover:border-indigo-300 hover:bg-slate-50"
              }`
            : "btn-secondary"
        }
      >
        {parsing ? (
          <Spinner className={big ? "h-9 w-9 text-indigo-600" : "h-4 w-4"} />
        ) : (
          <UploadCloud className={big ? "h-10 w-10 animate-float text-indigo-600" : "h-4 w-4"} />
        )}
        {big ? (
          <>
            <span className="mt-4 text-base font-semibold text-slate-900">{parsing ? "Reading your file…" : "Upload your resume"}</span>
            <span className="mt-1 text-sm text-slate-500">Drop a PDF or Word file here, or click to choose</span>
          </>
        ) : parsing ? (
          "Reading…"
        ) : (
          "Upload new"
        )}
      </button>
      <input ref={input} type="file" accept=".pdf,.docx,.txt,.md" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
    </>
  );

  const nameCard = (
    <div className="card">
      <div className="mb-4 flex items-center gap-3">
        <span className="icon-chip h-11 w-11 text-sm font-bold uppercase">
          {(name.trim() ? name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("") : email[0]) || "?"}
        </span>
        <div className="min-w-0">
          <div className="truncate font-semibold text-slate-900">{name || "Add your name"}</div>
          <div className="truncate text-xs text-slate-500">{email}</div>
        </div>
      </div>
      <NameForm />
    </div>
  );

  if (!hasResume && !dirty) {
    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <PageHeader icon={UserRound} title="Your profile" subtitle="Add your name and resume once. Every job check uses them." />
        {nameCard}
        {uploader(true)}
        <button className="w-full text-center text-sm font-medium text-slate-500 hover:text-slate-800" onClick={() => { setResumeText(" "); setView("text"); }}>
          Or paste it as text
        </button>
      </div>
    );
  }

  const cvFile = cvFileName(name || nameFromResume(saved));

  return (
    <div>
      <PageHeader icon={UserRound} title="Your profile" subtitle="Your name and resume. Every job check uses them." />

      <div className="grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start">
        <div className="space-y-5 lg:sticky lg:top-20">
          {nameCard}

          <div className="card">
            <h2 className="font-semibold text-slate-900">Your resume</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">File</dt>
                <dd className="flex min-w-0 items-center gap-1.5 font-medium text-slate-800">
                  <FileText className="h-4 w-4 shrink-0 text-slate-400" />
                  <span className="truncate">{fileName || "Pasted text"}</span>
                </dd>
              </div>
              {updatedAt && hasResume && (
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-slate-500">Saved</dt>
                  <dd className="flex items-center gap-1.5 font-medium text-slate-800">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    {new Date(updatedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
                  </dd>
                </div>
              )}
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Length</dt>
                <dd className={`font-medium ${words && (words < 300 || words > 1000) ? "text-amber-600" : "text-slate-800"}`}>{words} words</dd>
              </div>
            </dl>
            <div className="mt-4 grid gap-2">
              {uploader(false)}
              <button className="btn-secondary" onClick={() => downloadBlob(resumeToPdf(saved, "Resume"), cvFile)} disabled={!hasResume} title={`Saves as ${cvFile}`}>
                <Download className="h-4 w-4" /> Download ATS PDF
              </button>
              <Link href="/analyze" className="btn-primary">
                <ScanSearch className="h-4 w-4" /> Analyze & Tailor a job
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-3 text-xs leading-relaxed text-slate-500">
            <b className="text-slate-700">Tip:</b> strong resumes are 400 to 800 words, with Summary, Experience, Education and Skills headings, and numbers in your bullets.
          </div>
        </div>

        <div className="card p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3">
            <Segmented
              value={view}
              onChange={setView}
              options={[
                { value: "pdf", label: "Preview" },
                { value: "text", label: "Edit text" },
              ]}
            />
            {view === "pdf" && fileUrl && (
              <div className="flex flex-wrap items-center gap-1.5 text-sm">
                {(
                  [
                    ["file", "Your file"],
                    ["text", "Clean ATS version"],
                  ] as const
                ).map(([v, l]) => (
                  <button
                    key={v}
                    onClick={() => setSource(v)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition ${source === v ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}
                  >
                    {l}
                  </button>
                ))}
              </div>
            )}
            {view === "text" && (
              <div className="flex items-center gap-3">
                {dirty && <span className="text-xs text-amber-600">Unsaved changes</span>}
                <button className="btn-primary py-1.5" onClick={save} disabled={saving || parsing || !dirty}>
                  {saving && <Spinner />} Save
                </button>
              </div>
            )}
          </div>
          <div className="p-4">
            {view === "pdf" ? (
              <>
                {pdfUrl ? (
                  <PdfFrame key={pdfUrl} src={pdfUrl} title="Resume PDF" className="h-[78vh]" />
                ) : (
                  <p className="py-16 text-center text-sm text-slate-500">Save your resume text to see it here.</p>
                )}
                {!fileUrl && hasResume && (
                  <p className="mt-2 px-1 text-xs text-slate-400">A clean, ATS-friendly PDF made from your resume text. Upload a PDF to see your original file too.</p>
                )}
              </>
            ) : (
              <>
                <label className="label flex items-center gap-1.5" htmlFor="resume">
                  <PencilLine className="h-4 w-4 text-slate-400" /> Resume text (this is what the job check reads)
                </label>
                <textarea
                  id="resume"
                  className="textarea h-[70vh] font-mono text-[13px] leading-relaxed"
                  value={resumeText}
                  onChange={(e) => setResumeText(e.target.value)}
                  placeholder="Paste your resume here…"
                />
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
