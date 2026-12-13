"use client";

import { useEffect, useState } from "react";
import { Check, FileDown, UserRound } from "lucide-react";
import { saveProfileName, useProfileName } from "@/lib/profile";
import { cvFileName } from "@/lib/resumePdf";
import { Spinner, useToast } from "./ui";

/** Edit your name. It names your downloaded CV: "Ali Nadeer" → ali_nadeer_cv.pdf. */
export function NameForm({ onSaved, autoFocus = false }: { onSaved?: () => void; autoFocus?: boolean }) {
  const { name, ready } = useProfileName();
  const toast = useToast();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (ready) setValue(name);
  }, [ready, name]);

  const dirty = value.trim() !== name;
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!value.trim()) return;
    setBusy(true);
    try {
      await saveProfileName(value);
      toast("Name saved");
      onSaved?.();
    } catch (err) {
      toast((err as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save}>
      <label className="label" htmlFor="profile-name">
        Your full name
      </label>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <UserRound className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            id="profile-name"
            className="input pl-9"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Ali Nadeer"
            autoComplete="name"
            autoFocus={autoFocus}
            maxLength={60}
          />
        </div>
        <button className="btn-primary" disabled={busy || !dirty || !value.trim()}>
          {busy ? <Spinner /> : <Check className="h-3.5 w-3.5" />} Save
        </button>
      </div>
      <p className="mt-2 flex items-center gap-2 text-xs text-slate-500">
        <FileDown className="h-3.5 w-3.5" /> Your CV downloads as
        <code className="rounded bg-slate-100 px-2 py-1 font-semibold text-slate-900">{cvFileName(value || "your name")}</code>
      </p>
    </form>
  );
}
