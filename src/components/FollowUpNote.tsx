"use client";

import { useState } from "react";
import { Check, Copy, Mail } from "lucide-react";
import { addDays, boardStage } from "@/lib/board";
import { followUpsAvailable, updateJob } from "@/lib/db";
import { contactOf, followUpNote, logFollowUp, mailLink, NOTE_KINDS, type NoteKind } from "@/lib/nextSteps";
import { useProfileName } from "@/lib/profile";
import type { Job, JobInput } from "@/lib/tracker";
import { JOBS_CHANGED, today } from "./JobForm";
import { Modal, Segmented, Spinner, SwapIcon, useToast } from "./ui";

/** A ready follow-up message for one job. "I sent it" writes that in the job's notes and sets the next reminder. */
export function FollowUpNote({ job, onClose, onSent }: { job: Job; onClose: () => void; onSent?: (patch: Partial<JobInput>) => void }) {
  const toast = useToast();
  const { name } = useProfileName();
  const talked = boardStage(job) === "Interviewing";
  const { first, email } = contactOf(job);
  const [kind, setKind] = useState<NoteKind>(talked ? "thanks" : email || !/linkedin/i.test(`${job.source} ${job.contact}`) ? "email" : "linkedin");
  // What was typed, per kind. Switching back keeps it.
  const [own, setOwn] = useState<Partial<Record<NoteKind, string>>>({});
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const note = followUpNote(job, kind, name);
  const body = own[kind] ?? note.body;

  async function sent() {
    setBusy(true);
    const day = today();
    const canRemind = followUpsAvailable();
    const patch: Partial<JobInput> = { notes: logFollowUp(job.notes, day), ...(canRemind ? { follow_up: addDays(day, 7) } : {}) };
    try {
      if (onSent) onSent(patch);
      else {
        await updateJob(job.id, { ...job, ...patch });
        window.dispatchEvent(new Event(JOBS_CHANGED));
      }
      toast(canRemind ? "Saved. You'll see it again in 7 days." : "Saved in the job's notes.");
      onClose();
    } catch (e) {
      toast((e as Error).message, true);
      setBusy(false);
    }
  }

  return (
    <Modal open title={`Write to ${first || job.company || "them"}`} onClose={onClose}>
      <p className="-mt-3 mb-4 truncate text-sm text-slate-500">
        {job.job_title}
        {job.company && first ? `, ${job.company}` : ""}
      </p>
      <Segmented value={kind} options={NOTE_KINDS.filter((k) => k.value !== "thanks" || talked)} onChange={setKind} />
      <textarea className="textarea mt-4 min-h-[240px] text-sm leading-relaxed" aria-label="Message" value={body} onChange={(e) => setOwn({ ...own, [kind]: e.target.value })} />
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          className="btn-secondary flex-1"
          onClick={() =>
            navigator.clipboard.writeText(body).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1600);
            })
          }
        >
          <SwapIcon on={copied} a={<Copy className="h-3.5 w-3.5" />} b={<Check className="h-3.5 w-3.5 text-brand-600" />} />
          {copied ? "Copied" : "Copy"}
        </button>
        {kind !== "linkedin" && (
          <a className="btn-secondary flex-1" href={mailLink(email, note.subject, body)}>
            <Mail className="h-3.5 w-3.5" /> Open in email
          </a>
        )}
      </div>
      <button className="btn-primary mt-2 w-full" disabled={busy} onClick={sent}>
        {busy ? <Spinner /> : <Check className="h-3.5 w-3.5" />} I sent it
      </button>
    </Modal>
  );
}
