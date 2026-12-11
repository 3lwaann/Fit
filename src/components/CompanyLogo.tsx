"use client";

import { useState } from "react";

// Free company logos: Google's public favicon service, by the company's website.
// The website comes from the job link (when it's the company's own site) or a
// guess from the name ("Acme Corp" → acme.com). If no real logo comes back,
// we show the company's first letter instead of a generic globe.

const JOB_BOARDS =
  /linkedin|indeed|glassdoor|bayt|naukri|gulftalent|wellfound|angel\.co|greenhouse|lever\.co|workday|workable|smartrecruiters|ashbyhq|bamboohr|recruitee|teamtailor|successfactors|taleo|icims|monster|ziprecruiter|google\.|facebook|forms\./i;

const SUFFIXES =
  /\b(the|inc|incorporated|llc|l\.l\.c|ltd|limited|corp|corporation|co|company|group|holding|holdings|plc|gmbh|ag|sa|llp|fze|fzco|fz-llc|pjsc|psc|wll|bv|pvt|private|international|intl|global)\b\.?/gi;

export function guessDomain(company: string, link?: string): string | null {
  if (link) {
    try {
      const host = new URL(link).hostname.replace(/^(www|careers|jobs|apply|career|join)\./, "");
      if (!JOB_BOARDS.test(host)) return host.split(".").slice(-3).join(".");
    } catch {
      /* not a URL */
    }
  }
  // A name that's already a domain, like "notion.so".
  const asDomain = company.trim().toLowerCase().match(/^[a-z0-9-]+\.[a-z.]{2,}$/);
  if (asDomain) return asDomain[0];
  const slug = company
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(SUFFIXES, "")
    .replace(/[^a-z0-9]/g, "");
  return slug.length >= 2 ? `${slug}.com` : null;
}

// Remember which domains have no logo, so we don't flash them again.
const missing = new Set<string>();

export function CompanyLogo({ name, link, size = 32 }: { name: string; link?: string; size?: number }) {
  const domain = guessDomain(name || "", link);
  const [state, setState] = useState<"loading" | "ok" | "none">(domain && !missing.has(domain) ? "loading" : "none");
  const letter = (name.trim()[0] ?? "?").toUpperCase();
  const box = { width: size, height: size };

  return (
    <span
      className="relative flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100 text-xs font-bold text-slate-600 ring-1 ring-slate-200/70"
      style={box}
    >
      {state !== "ok" && letter}
      {state !== "none" && domain && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          className={`absolute inset-0 m-auto bg-white object-contain p-1 ${state === "ok" ? "" : "invisible"}`}
          style={box}
          onLoad={(e) => {
            // Unknown sites get a tiny default globe: treat that as "no logo".
            if (e.currentTarget.naturalWidth < 32) {
              missing.add(domain);
              setState("none");
            } else setState("ok");
          }}
          onError={() => {
            missing.add(domain);
            setState("none");
          }}
        />
      )}
    </span>
  );
}
