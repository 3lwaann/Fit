// Shared helpers for company logos (used on the server and in the browser).

const JOB_BOARDS =
  /linkedin|indeed|glassdoor|bayt|naukri|gulftalent|wellfound|angel\.co|greenhouse|lever\.co|workday|workable|smartrecruiters|ashbyhq|bamboohr|recruitee|teamtailor|successfactors|taleo|icims|oraclecloud|jobvite|breezy|personio|monster|ziprecruiter|google\.|facebook|forms\./i;

const SUFFIXES =
  /\b(the|inc|incorporated|llc|l\.l\.c|ltd|limited|corp|corporation|co|company|group|holding|holdings|plc|gmbh|ag|sa|llp|fze|fzco|fz-llc|pjsc|psc|wll|bv|pvt|private|international|intl|global)\b\.?/gi;

/** The company's own website from a job link, if the link is on it. */
export function siteFromLink(link?: string): string | null {
  if (!link) return null;
  try {
    const host = new URL(link).hostname.replace(/^(www|careers|jobs|apply|career|join)\./, "");
    return JOB_BOARDS.test(host) ? null : host.split(".").slice(-3).join(".");
  } catch {
    return null;
  }
}

/** "Acme Corp LLC" → "acme". Used as the cache key and for guesses. */
export function companySlug(company: string): string {
  return company
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(SUFFIXES, "")
    .replace(/[^a-z0-9]/g, "");
}

/** Best guess at the company's website: the job link, a name that is a domain, or name.com. */
export function guessDomain(company: string, link?: string): string | null {
  const site = siteFromLink(link);
  if (site) return site;
  const asDomain = company.trim().toLowerCase().match(/^[a-z0-9-]+\.[a-z.]{2,}$/);
  if (asDomain) return asDomain[0];
  const slug = companySlug(company);
  return slug.length >= 2 ? `${slug}.com` : null;
}

/** The key a logo is saved under. Same company name → same logo for everyone. */
export function logoKey(company: string, link?: string): string | null {
  const slug = companySlug(company);
  if (slug.length >= 2) return slug;
  return siteFromLink(link);
}
