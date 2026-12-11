"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, FileText, UploadCloud } from "lucide-react";
import { authHeaders, getResume, saveResume } from "@/lib/db";
import { LoadingBlock, PageHeader, Spinner, useToast } from "@/components/ui";

export default function ProfilePage() {
  const toast = useToast();
  const [loaded, setLoaded] = useState(false);
  const [resumeText, setResumeText] = useState("");
  const [saved, setSaved] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);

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
      setResumeText(d.text);
      setFileName(d.fileName);
      toast("File read. Check the text, then save.");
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

  if (!loaded) return <LoadingBlock />;
  const words = resumeText.trim() ? resumeText.trim().split(/\s+/).length : 0;
  const dirty = resumeText !== saved;

  return (
    <div>
      <PageHeader title="Your resume" subtitle="Saved to your account and used for every job check." />

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <div className="space-y-6">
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
            className={`flex w-full flex-col items-center rounded-2xl border-2 border-dashed bg-white px-6 py-10 text-center transition ${
              drag ? "border-brand-500 bg-brand-50" : "border-slate-200 hover:border-brand-300 hover:bg-slate-50"
            }`}
          >
            {parsing ? <Spinner className="h-8 w-8 text-brand-600" /> : <UploadCloud className="h-9 w-9 text-brand-600" />}
            <span className="mt-3 text-sm font-semibold text-slate-900">{parsing ? "Reading your file…" : "Upload your resume"}</span>
            <span className="mt-1 text-xs text-slate-500">Drop a PDF, Word or text file, or click</span>
          </button>
          <input ref={input} type="file" accept=".pdf,.docx,.txt,.md" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />

          <div className="card space-y-3 text-sm">
            <div className="flex items-center gap-2.5">
              <FileText className="h-4 w-4 text-slate-400" />
              <span className="truncate text-slate-700">{fileName || "Pasted text"}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className={`h-4 w-4 ${saved.trim() ? "text-emerald-500" : "text-slate-300"}`} />
              <span className="text-slate-700">
                {saved.trim() && updatedAt ? `Saved ${new Date(updatedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}` : "Not saved yet"}
              </span>
            </div>
            <p className="border-t border-slate-100 pt-3 text-xs leading-relaxed text-slate-500">
              Tip: most good resumes are 400 to 800 words, with clear Experience, Education and Skills headings.
            </p>
          </div>
        </div>

        <div className="card">
          <div className="mb-2 flex items-baseline justify-between">
            <label className="label mb-0" htmlFor="resume">Resume text</label>
            <span className={`text-xs tabular-nums ${words && (words < 300 || words > 1000) ? "text-amber-600" : "text-slate-400"}`}>{words} words</span>
          </div>
          <textarea
            id="resume"
            className="textarea h-[480px] font-mono text-[13px] leading-relaxed"
            value={resumeText}
            onChange={(e) => setResumeText(e.target.value)}
            placeholder="Upload a file, or paste your resume here…"
          />
          <div className="mt-4 flex items-center justify-end gap-3">
            {dirty && <span className="text-xs text-amber-600">Unsaved changes</span>}
            <button className="btn-primary" onClick={save} disabled={saving || parsing || !dirty}>
              {saving && <Spinner />} Save resume
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
