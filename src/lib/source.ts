// Work out where a job was found from its link. Shared by the server (job page reader)
// and the add-job form, so a pasted link fills in "Found on" straight away.

export const COMPANY_SITE = "Company Careers Website";

/** Applicant-tracking systems that host a company's own careers page. */
export const ATS_HOSTS =
  /greenhouse\.io|lever\.co|myworkdayjobs|workday\.com|workable\.com|smartrecruiters|ashbyhq|bamboohr|recruitee|teamtailor|successfactors|taleo|icims|oraclecloud|jobvite|breezy\.hr|personio|zohorecruit|jazzhr|applytojob|pinpointhq|rippling|dover\.com|gem\.com|eightfold|phenom|avature|csod\.com|ultipro|paylocity|adp\.com|hire\.withgoogle/;

const SOURCES: [RegExp, string][] = [
  [/(^|\.)linkedin\.|(^|\.)lnkd\.in$/, "LinkedIn"],
  [/(^|\.)indeed\./, "Indeed"],
  [/(^|\.)glassdoor\./, "Glassdoor"],
  [/(^|\.)bayt\./, "Bayt"],
  [/(^|\.)naukrigulf\./, "Naukrigulf"],
  [/(^|\.)naukri\./, "Naukri"],
  [/(^|\.)gulftalent\./, "GulfTalent"],
  [/(^|\.)wellfound\.|(^|\.)angel\.co$/, "Wellfound"],
  [/(^|\.)monster\./, "Monster"],
  [/(^|\.)ziprecruiter\./, "ZipRecruiter"],
  [/(^|\.)reed\.co\.uk$/, "Reed"],
  [/(^|\.)totaljobs\./, "Totaljobs"],
  [/(^|\.)dubizzle\./, "Dubizzle"],
  [/(^|\.)akhtaboot\./, "Akhtaboot"],
  [/(^|\.)tanqeeb\./, "Tanqeeb"],
  [/(^|\.)jooble\./, "Jooble"],
  [/(^|\.)careerjet\./, "Careerjet"],
  [/(^|\.)joinhandshake\.|(^|\.)handshake\./, "Handshake"],
  [/(^|\.)hays\./, "Hays"],
  [/(^|\.)michaelpage\.|(^|\.)pagepersonnel\./, "Michael Page"],
  [/(^|\.)roberthalf\./, "Robert Half"],
  [/(^|\.)upwork\./, "Upwork"],
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)(x|twitter)\.com$/, "X (Twitter)"],
  [/(^|\.)facebook\.com$|(^|\.)fb\.com$/, "Facebook"],
  [/(^|\.)t\.me$|(^|\.)telegram\./, "Telegram"],
  [/(^|\.)wa\.me$|(^|\.)whatsapp\./, "WhatsApp"],
  [/(^|\.)mail\.google\.com$|(^|\.)outlook\.(live|office)\.com$/, "Email"],
];

/** Board names as they are typed, letters only, and the label to show. */
const BOARD_NAMES: [string, string][] = [
  ["linkedin", "LinkedIn"],
  ["lnkdin", "LinkedIn"],
  ["indeed", "Indeed"],
  ["glassdoor", "Glassdoor"],
  ["naukrigulf", "Naukrigulf"],
  ["gulftalent", "GulfTalent"],
  ["bayt", "Bayt"],
  ["wellfound", "Wellfound"],
  ["ziprecruiter", "ZipRecruiter"],
  ["handshake", "Handshake"],
  ["googlejobs", "Google Jobs"],
];

/** "LinkedIn", "Indeed", … or "Company Careers Website" for any other job page. Empty when it isn't a link. */
export function sourceFromUrl(url: string): string {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return "";
  }
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  if (!host.includes(".")) return "";
  // Google's job search pages.
  if (/(^|\.)google\.[a-z.]+$/.test(host) && /ibp=htl|udm=8/.test(u.search)) return "Google Jobs";
  for (const [re, name] of SOURCES) if (re.test(host)) return name;
  return COMPANY_SITE;
}

/** Treat older labels like "Company website" or "careers page" as the same source. */
export function canonicalSource(s: string): string {
  const t = (s ?? "").trim();
  // "Career", "Careers", "Careers website", "Company career page", "Website"... are all one source.
  const words = t.toLowerCase().replace(/[^a-z]+/g, " ").trim().split(" ").filter(Boolean);
  const OK = new Set(["company", "companys", "career", "careers", "website", "websites", "web", "site", "page", "portal", "official", "corporate", "the", "s"]);
  const KEY = /^(company|companys|career|careers|website|official|corporate)$/;
  if (words.length && words.every((w) => OK.has(w)) && words.some((w) => KEY.test(w))) return COMPANY_SITE;
  // "Linkedin", "Linked In", "LinkedIn Easy Apply", "linkedin.com"... become "LinkedIn". Same for other boards.
  const flat = words.join("");
  for (const [needle, name] of BOARD_NAMES) if (flat.includes(needle)) return name;
  return t;
}
