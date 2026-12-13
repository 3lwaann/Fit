// Shared helpers for company logos (used on the server and in the browser).

const JOB_BOARDS =
  /linkedin|indeed|glassdoor|bayt|naukri|gulftalent|wellfound|angel\.co|greenhouse|lever\.co|workday|workable|smartrecruiters|ashbyhq|bamboohr|recruitee|teamtailor|successfactors|taleo|icims|oraclecloud|jobvite|breezy|personio|monster|ziprecruiter|google\.|facebook|forms\./i;

const SUFFIXES =
  /\b(the|inc|incorporated|llc|l\.l\.c|ltd|limited|corp|corporation|co|company|group|holding|holdings|plc|gmbh|ag|sa|llp|fze|fzco|fz-llc|pjsc|psc|wll|w\.l\.l|b\.s\.c|bsc|bv|pvt|private|international|intl|global)\b\.?/gi;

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

/** The key a logo is saved under. Same company name → same logo for everyone.
 *  "v2:" started when the country check was added, so older wrong guesses are looked up again. */
export function logoKey(company: string, link?: string): string | null {
  const slug = companySlug(company);
  const base = slug.length >= 2 ? slug : siteFromLink(link);
  return base ? `v2:${base}` : null;
}

export interface Country {
  name: string;
  /** Country web endings, most common first. */
  tlds: string[];
}

const COUNTRIES: [RegExp, Country][] = [
  [/bahrain|manama|muharraq|riffa|seef|sitra|isa town|hamad town|juffair|\bbh\b/i, { name: "Bahrain", tlds: ["com.bh", "bh"] }],
  [/saudi|ksa|riyadh|jeddah|dammam|khobar|dhahran|mecca|makkah|medina|\bsa\b/i, { name: "Saudi Arabia", tlds: ["com.sa", "sa"] }],
  [/emirates|\buae\b|dubai|abu dhabi|sharjah|ajman|ras al khaimah|fujairah/i, { name: "United Arab Emirates", tlds: ["ae", "com.ae"] }],
  [/kuwait/i, { name: "Kuwait", tlds: ["com.kw", "kw"] }],
  [/qatar|doha/i, { name: "Qatar", tlds: ["com.qa", "qa"] }],
  [/oman|muscat/i, { name: "Oman", tlds: ["com.om", "om"] }],
  [/egypt|cairo|alexandria/i, { name: "Egypt", tlds: ["com.eg", "eg"] }],
  [/jordan|amman/i, { name: "Jordan", tlds: ["com.jo", "jo"] }],
  [/united kingdom|\buk\b|london|manchester|england|scotland/i, { name: "United Kingdom", tlds: ["co.uk", "uk"] }],
  [/india|mumbai|delhi|bangalore|bengaluru|hyderabad|chennai|pune/i, { name: "India", tlds: ["in", "co.in"] }],
  [/pakistan|karachi|lahore|islamabad/i, { name: "Pakistan", tlds: ["com.pk", "pk"] }],
];

/** The country a job's location points to, if it is one we know. */
export function countryFrom(location?: string): Country | null {
  if (!location?.trim()) return null;
  return COUNTRIES.find(([re]) => re.test(location))?.[1] ?? null;
}

/** Websites to try for a company's icon: its own link, then country sites, then name.com. */
export function domainCandidates(company: string, link?: string, location?: string): string[] {
  const out: string[] = [];
  const site = siteFromLink(link);
  if (site) out.push(site);
  const asDomain = company.trim().toLowerCase().match(/^[a-z0-9-]+\.[a-z.]{2,}$/);
  if (asDomain) out.push(asDomain[0]);
  const slug = companySlug(company);
  if (slug.length >= 2) {
    for (const t of countryFrom(location)?.tlds ?? []) out.push(`${slug}.${t}`);
    out.push(`${slug}.com`);
  }
  return Array.from(new Set(out));
}
