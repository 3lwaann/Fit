"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Download, Eye, ScanSearch, Sparkles, UploadCloud, UserRound } from "lucide-react";
import { authHeaders, getBank, getResume, post, saveBank, saveResume, saveResumeFile, type Resume } from "@/lib/db";
import { emptyBank, isBankEmpty, normalizeBank, profileToResume, type MasterProfile } from "@/lib/bank";
import { cvFileName, downloadBlob, nameFromResume, resumeToPdf } from "@/lib/resumePdf";
import { useProfileName } from "@/lib/profile";
import { NameForm } from "@/components/ProfileName";
import { ALL_SECTIONS, ProfileSections, type Section } from "@/components/ProfileEditor";
import { PagePreview } from "@/components/PagePreview";
import { LoadingBlock, Modal, PageHeader, Spinner, useToast } from "@/components/ui";

export default function ProfilePage() {
  const toast = useToast();
  const { name, email } = useProfileName();
  const [bank, setBank] = useState<MasterProfile | null>(null);
  const [saved, setSaved] = useState("");
  const [resume, setResume] = useState<Resume | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [open, setOpen] = useState<Set<Section>>(new Set());
  const [review, setReview] = useState(false);
  const [started, setStarted] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [drag, setDrag] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    Promise.all([getBank(), getResume()])
      .then(([b, r]) => {
        setBank(b);
        setSaved(JSON.stringify(b));
        setResume(r);
        setFileName(r.file_name);
      })
      .catch((e) => {
        toast((e as Error).message, true);
        setBank(emptyBank());
        setResume({ resume_text: "", file_name: null, updated_at: null });
      });
  }, [toast]);

  const dirty = bank !== null && JSON.stringify(bank) !== saved;
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  /** Split resume text into profile sections and open them all for checking. */
  const fillFrom = useCallback(async (text: string) => {
    setBusy("Sorting it into your profile…");
    const filled = normalizeBank(await post<MasterProfile>("/api/structure", { text }));
    // A new file changes the facts, not how you like the AI to write.
    setBank((b) => ({ ...filled, ai: b?.ai ?? filled.ai }));
    setOpen(new Set(ALL_SECTIONS));
    setReview(true);
    setStarted(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  async function upload(file: File | undefined) {
    if (!file) return;
    if (dirty && !confirm("Uploading fills your profile again from this file. Your unsaved changes will be replaced. Continue?")) return;
    setBusy("Reading your file…");
    let text = "";
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/parse", { method: "POST", body: form, headers: await authHeaders() });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Couldn't read that file");
      text = d.text;
      setFileName(d.fileName);
      saveResumeFile(file).catch(() => {});
      await fillFrom(text);
    } catch (err) {
      // The AI couldn't sort it: keep the plain text so job checks still work.
      if (text) {
        const r = await saveResume(text, file.name).catch(() => null);
        if (r) setResume(r);
        toast("Your resume is saved, but we couldn't fill the sections automatically. Try again or fill them in by hand.", true);
        setStarted(true);
      } else {
        toast((err as Error).message, true);
      }
    } finally {
      setBusy(null);
      if (input.current) input.current.value = "";
    }
  }

  async function fillFromSaved() {
    if (!resume?.resume_text.trim()) return;
    try {
      await fillFrom(resume.resume_text);
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    if (!bank) return;
    setSaving(true);
    try {
      const clean = normalizeBank(bank);
      await saveBank(clean);
      // Job checks and tailoring read this text, made from the profile.
      setResume(await saveResume(profileToResume(clean, name), fileName));
      setBank(clean);
      setSaved(JSON.stringify(clean));
      setReview(false);
      toast("Profile saved. Every job check now uses it.");
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setSaving(false);
    }
  }

  // Live CV preview, updated shortly after typing stops.
  const cvText = useMemo(() => (bank ? profileToResume(bank, name) : ""), [bank, name]);
  const [preview, setPreview] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setPreview(cvText), 400);
    return () => clearTimeout(t);
  }, [cvText]);

  if (!bank || !resume) return <LoadingBlock />;
  const set = (patch: Partial<MasterProfile>) => setBank({ ...bank, ...patch });
  const toggle = (s: Section) =>
    setOpen((o) => {
      const n = new Set(o);
      if (n.has(s)) n.delete(s);
      else n.add(s);
      return n;
    });
  const empty = isBankEmpty(bank);
  const hasOldResume = Boolean(resume.resume_text.trim());
  const cvFile = cvFileName(name || nameFromResume(cvText));

  const fileInput = <input ref={input} type="file" accept=".pdf,.docx,.txt,.md" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />;

  const nameCard = (
    <div className="card">
      <div className="mb-4 flex items-center gap-3">
        <span className="icon-chip h-11 w-11 text-sm font-semibold uppercase">
          {(name.trim()
            ? name
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((w) => w[0])
                .join("")
            : email[0]) || "?"}
        </span>
        <div className="min-w-0">
          <div className="truncate font-semibold text-slate-900">{name || "Add your name"}</div>
          <div className="truncate text-xs text-slate-500">{email}</div>
        </div>
      </div>
      <NameForm />
    </div>
  );

  // ── First visit: upload to start ──────────────────────────────────────────
  if (empty && !started && !dirty) {
    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <PageHeader icon={UserRound} eyebrow="Profile" title="Your profile" subtitle="Set it up once. Every job check and tailored CV uses it." />
        {nameCard}
        {hasOldResume && (
          <div className="card flex flex-col gap-3 sm:flex-row sm:items-center">
            <Sparkles className="h-6 w-6 shrink-0 text-brand-600" />
            <p className="flex-1 text-sm text-slate-500">
              You already saved a resume. Turn it into profile sections so the app always knows what is a job and what is a project.
            </p>
            <button className="btn-primary" onClick={fillFromSaved} disabled={busy !== null}>
              {busy ? <Spinner /> : <Sparkles className="h-3.5 w-3.5" />} Fill from my resume
            </button>
          </div>
        )}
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
          disabled={busy !== null}
          className={`flex w-full flex-col items-center rounded-3xl border-2 border-dashed bg-white px-6 py-16 text-center transition ${
            drag ? "border-brand-500 bg-brand-50" : "border-slate-200 hover:border-brand-300 hover:bg-slate-50"
          }`}
        >
          {busy ? <Spinner className="h-9 w-9 text-brand-600" /> : <UploadCloud className="h-10 w-10 animate-float text-brand-600" />}
          <span className="mt-4 text-base font-semibold text-slate-900">{busy ?? "Upload your resume"}</span>
          <span className="mt-1 max-w-sm text-sm text-slate-500">PDF or Word. We fill in your profile from it, then you check each section.</span>
        </button>
        {fileInput}
        <button
          className="w-full text-center text-sm font-semibold text-slate-500 hover:text-slate-900"
          onClick={() => {
            setStarted(true);
            setOpen(new Set<Section>(["identity"]));
          }}
        >
          Or fill it in by hand
        </button>
      </div>
    );
  }

  // ── Profile editor ────────────────────────────────────────────────────────
  return (
    <div className="pb-24">
      <PageHeader icon={UserRound} eyebrow="Profile" title="Your profile" subtitle="Every job check and tailored CV uses this. Keep it complete and correct." />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] lg:items-start lg:gap-6">
        <div className="order-2 min-w-0 space-y-4 lg:order-none lg:space-y-6">
          {review && (
            <div className="flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <AlertTriangle className="mt-1 h-5 w-5 shrink-0 text-amber-500" />
              <div>
                <b>Please check your profile.</b> We filled it in from {fileName || "your resume"}. Look through each section, make sure jobs are under
                Experience and projects under Projects, fix anything wrong, then press Save.
              </div>
            </div>
          )}
          {empty && hasOldResume && !review && (
            <div className="flex flex-col gap-3 rounded-2xl border border-brand-100 bg-brand-50/60 px-4 py-3 text-sm text-slate-900 sm:flex-row sm:items-center">
              <span className="flex-1">Your saved resume isn&apos;t in these sections yet.</span>
              <button className="btn-primary py-2" onClick={fillFromSaved} disabled={busy !== null}>
                {busy ? <Spinner /> : <Sparkles className="h-3.5 w-3.5" />} Fill from my resume
              </button>
            </div>
          )}
          {busy && (
            <div className="flex items-center gap-2 rounded-2xl bg-brand-50 px-4 py-3 text-sm font-semibold text-slate-900">
              <Spinner /> {busy}
            </div>
          )}
          <ProfileSections
            bank={bank}
            set={set}
            open={open}
            toggle={toggle}
            writeSummary={async () => {
              const { summaries, ...rest } = bank;
              const text = profileToResume({ ...rest, summaries: [] }, name);
              if (text.split(/\s+/).length < 25) throw new Error("Add your experience, projects or skills first.");
              return (await post<{ text: string }>("/api/summary", { profileText: text, target: bank.identity.headline, prefs: bank.ai })).text;
            }}
          />
          <div className="flex flex-wrap gap-2 text-xs">
            <button className="font-semibold text-slate-500 hover:text-slate-900" onClick={() => setOpen(new Set(ALL_SECTIONS))}>
              Open all
            </button>
            <span className="text-slate-300">·</span>
            <button className="font-semibold text-slate-500 hover:text-slate-900" onClick={() => setOpen(new Set())}>
              Close all
            </button>
          </div>
        </div>

        <div className="order-1 min-w-0 space-y-4 lg:sticky lg:top-20 lg:order-none">
          {/* Phone: one compact row of actions */}
          <div className="grid grid-cols-4 gap-2 lg:hidden">
            {(
              [
                ["Upload", UploadCloud, () => input.current?.click()],
                ["Preview", Eye, () => setShowPreview(true)],
                ["PDF", Download, () => downloadBlob(resumeToPdf(cvText, "Resume"), cvFile)],
              ] as const
            ).map(([label, Icon, go]) => (
              <button
                key={label}
                onClick={go}
                disabled={busy !== null || (label !== "Upload" && !cvText.trim())}
                className="flex flex-col items-center gap-1 rounded-xl border border-slate-200 bg-white py-2 text-xs font-semibold text-slate-500 active:bg-slate-50 disabled:opacity-50"
              >
                {label === "Upload" && busy ? <Spinner /> : <Icon className="h-3.5 w-3.5" />} {label}
              </button>
            ))}
            <Link href="/analyze" className="flex flex-col items-center gap-1 rounded-xl bg-brand-600 py-2 text-xs font-semibold text-white">
              <ScanSearch className="h-3.5 w-3.5" /> Tailor
            </Link>
          </div>
          {/* Desktop: name, actions and CV preview in one card, split by hairlines. */}
          <div className="card hidden divide-y divide-slate-100 overflow-hidden p-0 sm:p-0 lg:!mt-0 lg:block [&>.card]:rounded-none [&>.card]:border-0 [&>.card]:shadow-none">
            {nameCard}
            <div className="card space-y-2">
              <button className="btn-secondary w-full" onClick={() => input.current?.click()} disabled={busy !== null}>
                {busy ? <Spinner /> : <UploadCloud className="h-3.5 w-3.5" />} Upload a resume to fill it in
              </button>
              {fileInput}
              <div className="grid grid-cols-2 gap-2">
                <button
                  className="btn-secondary"
                  onClick={() => downloadBlob(resumeToPdf(cvText, "Resume"), cvFile)}
                  disabled={!cvText.trim()}
                  title={`Saves as ${cvFile}`}
                >
                  <Download className="h-3.5 w-3.5" /> CV PDF
                </button>
                <Link href="/analyze" className="btn-primary">
                  <ScanSearch className="h-3.5 w-3.5" /> Tailor
                </Link>
              </div>
            </div>
            <div className="card !p-3">
              <div className="eyebrow mb-3 px-3 pt-3">Your CV from this profile</div>
              {preview.trim() ? (
                <PagePreview text={preview} letter={false} />
              ) : (
                <p className="py-12 text-center text-sm text-slate-500">Fill in a section to see your CV here.</p>
              )}
            </div>
          </div>
        </div>
      </div>

      <Modal open={showPreview} title="Your CV" onClose={() => setShowPreview(false)} wide>
        {cvText.trim() ? <PagePreview text={cvText} letter={false} /> : <p className="py-10 text-center text-sm text-slate-500">Fill in a section first.</p>}
      </Modal>

      {dirty && (
        <div className="fixed inset-x-0 bottom-20 z-30 flex justify-center px-4 md:bottom-6">
          <div className="flex animate-fade-up items-center gap-3 rounded-2xl border border-slate-200 bg-white/95 px-4 py-3 shadow-lift backdrop-blur">
            <span className="text-sm text-slate-500">{review ? "Checked everything?" : "Unsaved changes"}</span>
            <button
              className="btn-ghost py-2 text-sm"
              onClick={() => {
                setBank(JSON.parse(saved));
                setReview(false);
              }}
              disabled={saving}
            >
              Discard
            </button>
            <button className="btn-primary py-2" onClick={save} disabled={saving}>
              {saving && <Spinner />} Save profile
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
