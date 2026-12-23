"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

/** Shown when a page needs a database table that isn't there yet: what to paste, and where. */
export function SetupTable({ title, text, sql, onRetry }: { title: string; text: string; sql: string; onRetry: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="card mx-auto max-w-2xl">
      <div className="kicker mb-2">One-time setup</div>
      <h3>{title}</h3>
      <p className="mt-2 text-sm text-slate-500">{text}</p>
      <ol className="mt-4 list-decimal space-y-1 pl-5 text-sm text-slate-900">
        <li>Open your project at supabase.com, then <b>SQL Editor</b> and <b>New query</b>.</li>
        <li>Paste the code below and click <b>Run</b>.</li>
        <li>Come back here and press <b>Check again</b>.</li>
      </ol>
      <div className="relative mt-4">
        <pre className="max-h-56 overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-700">{sql}</pre>
        <button
          type="button"
          className="btn-secondary absolute right-2 top-2 px-3 py-1 text-xs"
          onClick={() => {
            navigator.clipboard?.writeText(sql).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            });
          }}
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <div className="mt-4 flex justify-end">
        <button className="btn-primary" onClick={onRetry}>Check again</button>
      </div>
    </div>
  );
}
