"use client";

import { useEffect, useState } from "react";
import { authHeaders, getResume, saveResume } from "@/lib/db";

export default function ProfilePage() {
  const [resumeText, setResumeText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [status, setStatus] = useState<string>("");
  const [parsing, setParsing] = useState(false);

  useEffect(() => {
    getResume()
      .then((r) => {
        setResumeText(r.resume_text);
        setFileName(r.file_name);
        setUpdatedAt(r.updated_at);
      })
      .catch((e) => setStatus("Error: " + e.message));
  }, []);

  async function onUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setParsing(true);
    setStatus("Parsing file…");
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/parse", { method: "POST", body: form, headers: await authHeaders() });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Parse failed");
      setResumeText(d.text);
      setFileName(d.fileName);
      setStatus("Parsed. Review and edit the text, then Save.");
    } catch (err) {
      setStatus("Error: " + (err as Error).message);
    } finally {
      setParsing(false);
      e.target.value = "";
    }
  }

  async function save() {
    setStatus("Saving…");
    try {
      setUpdatedAt((await saveResume(resumeText, fileName)).updated_at);
      setStatus("Saved. This resume is used for every analysis until you change it.");
    } catch (e) {
      setStatus("Error: " + (e as Error).message);
    }
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Resume</h1>
        <p className="text-sm text-slate-500">
          Upload a PDF/DOCX (parsed to editable text) or paste your resume. Saved to your account and
          used for every analysis.
        </p>
      </header>

      <div className="card space-y-3">
        <div className="flex items-center gap-3">
          <label className="btn-secondary cursor-pointer">
            {parsing ? "Parsing…" : "Upload PDF / DOCX / TXT"}
            <input
              type="file"
              accept=".pdf,.docx,.txt,.md"
              className="hidden"
              onChange={onUpload}
              disabled={parsing}
            />
          </label>
          {fileName && <span className="text-sm text-slate-500">Source: {fileName}</span>}
        </div>

        <div>
          <label className="label">Resume text (editable)</label>
          <textarea
            className="textarea h-96"
            value={resumeText}
            onChange={(e) => setResumeText(e.target.value)}
            placeholder="Paste or edit your resume here…"
          />
          <div className="mt-1 text-xs text-slate-400">{resumeText.length} characters</div>
        </div>

        <div className="flex items-center gap-3">
          <button className="btn-primary" onClick={save} disabled={parsing}>
            Save resume
          </button>
          {updatedAt && (
            <span className="text-xs text-slate-400">
              Last updated {new Date(updatedAt).toLocaleString()}
            </span>
          )}
        </div>
        {status && <p className="text-sm text-slate-600">{status}</p>}
      </div>
    </div>
  );
}
