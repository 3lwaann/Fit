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

/** Edit distance between two short strings. */
function editDistance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/** Do two company names point to the same company? Forgives a typo ("Standard Charted"),
 *  spacing ("Hunger Station") and a trailing word ("Savills Bahrain"). Short names must match exactly. */
export function similarName(a: string, b: string): boolean {
  const x = companySlug(cleanName(a));
  const y = companySlug(cleanName(b));
  if (x.length < 2 || y.length < 2) return false;
  if (x === y) return true;
  const [s, l] = x.length <= y.length ? [x, y] : [y, x];
  if (s.length >= 6 && l.startsWith(s)) return true;
  if (s.length >= 12) {
    // Long names may carry a typo and an extra word ("Standard Charted" / "Standard Chartered Bank").
    for (let n = s.length - 1; n <= s.length + 2; n++) if (editDistance(s, l.slice(0, n)) <= 2) return true;
  }
  return editDistance(x, y) <= Math.min(2, Math.floor(l.length / 6));
}

/** The name without notes: "Savills (Bahrain)" → "Savills", "Acme - Dubai" → "Acme", "Acme, Inc" → "Acme". */
export function cleanName(company: string): string {
  return company
    .replace(/[([{][^)\]}]*[)\]}]/g, " ")
    .replace(/\s*[,|]\s.*$|\s[-–]\s.*$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Spellings worth searching: as typed, then with camelCase split ("HungerStation" → "Hunger Station"). */
export function nameVariants(company: string): string[] {
  const base = cleanName(company);
  const split = base.replace(/([a-z])([A-Z])/g, "$1 $2");
  return Array.from(new Set([base, split].filter((n) => companySlug(n).length >= 2)));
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
 *  "v3:" started when typo-tolerant search was added, so companies that had no logo are looked up again. */
export function logoKey(company: string, link?: string): string | null {
  const slug = companySlug(cleanName(company));
  const base = slug.length >= 2 ? slug : siteFromLink(link);
  return base ? `v3:${base}` : null;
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
  const slug = companySlug(cleanName(company));
  if (slug.length >= 2) {
    for (const t of countryFrom(location)?.tlds ?? []) out.push(`${slug}.${t}`);
    out.push(`${slug}.com`);
  }
  return Array.from(new Set(out));
}
