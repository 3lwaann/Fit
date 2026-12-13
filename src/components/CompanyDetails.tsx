"use client";

import { Calendar, ExternalLink, Globe, Link2, Mail, MapPin, Pencil, Phone, Plus, UserRound } from "lucide-react";
import { useState } from "react";
import { guessDomain } from "@/lib/logo";
import { clearLogo, setLogoFromSite } from "@/lib/logoCache";
import type { CompanySummary, ContactBit, Job } from "@/lib/tracker";
import { CompanyLogo } from "./CompanyLogo";

const fmt = (d: string | null) =>
  d ? new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "No date";

const RESPONSE_TONE: Record<string, string> = {
  "No response": "bg-slate-100 text-slate-900",
  "Called for interview": "bg-brand-50 text-brand-600",
  Offer: "bg-emerald-50 text-emerald-700",
  Rejected: "bg-red-50 text-red-700",
  "Not interested": "bg-amber-50 text-amber-700",
  Other: "bg-sky-50 text-sky-700",
};

function Contact({ c }: { c: ContactBit }) {
  const Icon = { email: Mail, phone: Phone, link: Link2, text: UserRound }[c.kind];
  const href =
    c.kind === "email" ? `mailto:${c.text}` : c.kind === "phone" ? `tel:${c.text.replace(/[^\d+]/g, "")}` : c.kind === "link" ? (/^https?:/i.test(c.text) ? c.text : `https://${c.text}`) : null;
  const body = (
    <>
      <Icon className="h-3.5 w-3.5 shrink-0 text-slate-500" />
      <span className="truncate">{c.text}</span>
    </>
  );
  return href ? (
    <a href={href} target={c.kind === "link" ? "_blank" : undefined} rel="noopener noreferrer" className="flex min-w-0 items-center gap-2 rounded-lg px-2 py-2 text-sm text-brand-600 hover:bg-brand-50">
      {body}
    </a>
  ) : (
    <div className="flex min-w-0 items-center gap-2 px-2 py-2 text-sm text-slate-900">{body}</div>
  );
}

export function CompanyDetails({ s, onEdit, onAdd }: { s: CompanySummary; onEdit: (j: Job) => void; onAdd: () => void }) {
  const site = guessDomain(s.name, s.jobs.find((j) => j.link)?.link);
  const stats: [string, number, string][] = [
    ["Applied", s.applied, "text-slate-900"],
    ["Interviews", s.interviews, "text-brand-600"],
    ["Offers", s.offers, "text-emerald-700"],
    ["Rejected", s.rejected, "text-red-700"],
  ];
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <CompanyLogo name={s.name} link={s.jobs.find((j) => j.link)?.link} location={s.locations[0]} />
        <div className="min-w-0">
          <div className="truncate text-lg font-display font-bold text-slate-900">{s.name || "Unknown company"}</div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
            {site && (
              <a href={`https://${site}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-brand-700">
                <Globe className="h-3 w-3" /> {site}
              </a>
            )}
            {s.locations.length > 0 && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3" /> {s.locations.join(", ")}
              </span>
            )}
          </div>
        </div>
      </div>

      <LogoFix company={s.name} link={s.jobs.find((j) => j.link)?.link} />

      <div className="grid grid-cols-4 gap-2 text-center">
        {stats.map(([label, n, tone]) => (
          <div key={label} className="rounded-xl bg-slate-50 px-2 py-3">
            <div className={`text-xl font-display font-bold tabular-nums ${tone}`}>{n}</div>
            <div className="text-xs text-slate-500">{label}</div>
          </div>
        ))}
      </div>
      <p className="-mt-2 text-sm text-slate-500">
        You applied to {s.name || "this company"} <b>{s.applied === 1 ? "once" : `${s.applied} times`}</b>
        {s.first && s.last && s.first !== s.last ? `, from ${fmt(s.first)} to ${fmt(s.last)}` : s.last ? `, on ${fmt(s.last)}` : ""}.
        {s.waiting > 0 && ` ${s.waiting} still waiting for a reply.`}
      </p>

      <section>
        <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Contacts</h3>
        {s.contacts.length ? (
          <div className="grid gap-1 sm:grid-cols-2">
            {s.contacts.map((c) => <Contact key={c.text} c={c} />)}
          </div>
        ) : (
          <p className="text-sm text-slate-500">No contacts saved. Add one by editing a role below.</p>
        )}
        {s.sources.length > 0 && <p className="mt-2 text-xs text-slate-500">Found via {s.sources.join(", ")}</p>}
      </section>

      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Roles ({s.jobs.length})</h3>
        <ul className="space-y-2">
          {s.jobs.map((j) => (
            <li key={j.id} className="rounded-xl border border-slate-100 p-3">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 font-semibold text-slate-900">
                    <span className="truncate">{j.job_title || "Untitled role"}</span>
                    {j.link && (
                      <a href={j.link} target="_blank" rel="noopener noreferrer" className="shrink-0 text-slate-500 hover:text-brand-600" aria-label="Open posting">
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3 w-3" /> {j.status === "Applied" ? fmt(j.date_applied) : "Not applied yet"}
                    </span>
                    {j.stage !== "None" && <span>· {j.stage}</span>}
                  </div>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-1 text-xs font-semibold ${RESPONSE_TONE[j.response] ?? "bg-slate-100 text-slate-900"}`}>{j.response}</span>
                <button className="btn-ghost -mr-1 p-2" onClick={() => onEdit(j)} aria-label="Edit role">
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              </div>
              {j.notes.trim() && <p className="mt-2 whitespace-pre-line rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">{j.notes}</p>}
            </li>
          ))}
        </ul>
      </section>

      <button className="btn-secondary w-full" onClick={onAdd}>
        <Plus className="h-3.5 w-3.5" /> Add another role at {s.name || "this company"}
      </button>
    </div>
  );
}

/** "Wrong logo?": type the company's website to use its icon, or go back to the first letter. */
function LogoFix({ company, link }: { company: string; link?: string }) {
  const [open, setOpen] = useState(false);
  const [site, setSite] = useState("");
  const [state, setState] = useState<"" | "busy" | "done" | "none">("");
  if (!company.trim()) return null;
  if (!open)
    return (
      <button className="-mt-3 text-xs text-slate-500 underline-offset-2 hover:text-brand-700 hover:underline" onClick={() => setOpen(true)}>
        Wrong logo?
      </button>
    );
  async function save() {
    if (!site.trim()) return;
    setState("busy");
    const ok = await setLogoFromSite(company, link, site.trim()).catch(() => false);
    setState(ok ? "done" : "none");
  }
  return (
    <div className="-mt-2 rounded-lg border border-slate-200 p-3">
      <label className="text-xs font-semibold text-slate-900" htmlFor="logo-site">
        Company website
      </label>
      <div className="mt-1 flex gap-2">
        <input
          id="logo-site"
          className="input h-9 flex-1 text-sm"
          placeholder="e.g. kfh.com.bh"
          value={site}
          onChange={(e) => setSite(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && save()}
        />
        <button className="btn-primary h-9 px-3 text-sm" disabled={state === "busy" || !site.trim()} onClick={save}>
          {state === "busy" ? "Finding…" : "Use its logo"}
        </button>
      </div>
      <div className="mt-2 flex items-center justify-between text-xs">
        <span className={state === "none" ? "text-red-600" : "text-slate-500"}>
          {state === "done" ? "Logo updated." : state === "none" ? "No logo found on that site." : "We use the icon from this site."}
        </span>
        <button
          className="text-slate-500 hover:text-red-600"
          onClick={() => {
            clearLogo(company, link);
            setState("done");
          }}
        >
          Show the first letter instead
        </button>
      </div>
    </div>
  );
}
