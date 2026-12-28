// Reads a LinkedIn profile the person copied themselves: name, role, company and link.
// Profiles need a login, so the app never opens them. It only reads what is pasted.

export interface PastedProfile {
  person: string;
  headline: string; // their role
  company: string;
  profile_url: string;
}

const DEGREE = /(?:^|\s*[·•]\s*|\s)(?:1st|2nd|3rd\+?)(?:\s+degree connection)?\s*$/i;
const PRONOUNS = /^\(?\s*(?:she|he|they|ze)\s*\/\s*\p{L}+(?:\s*\/\s*\p{L}+)?\s*\)?$/iu;
const NOISE =
  /^(?:skip to .*|home|my network|jobs|messaging|notifications?|\d+ (?:new )?notifications?.*|me|for business|close jump menu|new feed updates.*|keyboard shortcuts|sales nav.*|learning|try premium.*|premium|search|message|follow(?:ing)?|connect|pending|more|contact info|open to|visit my .*|verified|add verification badge|background image|cover photo|.*profile (?:photo|picture).*|view .*|status is .*|.*mutual connections?.*|[\d,.+]+[km]? (?:connections?|followers?).*|(?:provides|highlights|resources|enhance profile).*|·|•)$/i;
const JOB_TYPE = /\b(?:full-time|part-time|contract|internship|freelance|self-employed|temporary|apprenticeship|seasonal|trainee)\b/i;
const LENGTH = /\b\d+\s*(?:yrs?|mos?|years?|months?)\b/i;
const DATES = /\b(?:19|20)\d{2}\b\s*[-–—]\s*(?:present|now|\p{L}*\.?\s*(?:19|20)\d{2})/iu;
const SCHOOL = /\b(?:university|college|school|institute|academy|polytechnic)\b/i;

const squash = (s: string) => s.replace(/[\u200b-\u200f\u2060\ufeff]/g, "").replace(/\s+/g, " ").trim();

/** "Dana Li, MBA 🌟" gives "Dana Li". */
const cleanName = (s: string) => squash(s.replace(DEGREE, "").replace(/\((?:she|he|they)\/.*?\)/i, "").replace(/,.*$/, "").replace(/[\p{Extended_Pictographic}\ufe0f]/gu, ""));
const isName = (s: string) => /^[\p{L}][\p{L}\p{M}.'’()-]*(?: [\p{L}(][\p{L}\p{M}.'’()-]*){1,5}$/u.test(s) && s.length <= 60;

/** "Talent Partner at Acme | Hiring" gives role and company. The company is empty when the line doesn't say. */
export function splitHeadline(line: string): { role: string; company: string } {
  const parts = line.split(/\s*[|•·]\s*|\s+[-–—]\s+/).map(squash).filter(Boolean);
  for (const p of parts) {
    const m = p.match(/^(.{2,}?)\s*(?:\bat\b|@)\s*(.{2,})$/i);
    if (m) return { role: squash(m[1]).replace(/[,;]$/, ""), company: squash(m[2]).replace(/[,.;]$/, "") };
  }
  return { role: parts[0] ?? "", company: "" };
}

/** The job they have now, from the Experience part of the page. */
function currentJob(lines: string[]): { role: string; company: string } | null {
  const at = lines.findIndex((l) => /^experience$/i.test(l));
  if (at < 0) return null;
  const rest = lines.slice(at + 1, at + 10);
  const end = rest.findIndex((l) => DATES.test(l));
  if (end < 2 || !/present|now/i.test(rest[end])) return null;
  const [a, b] = rest;
  // Several jobs at one company: the company comes first, then the time there, then each role.
  if (LENGTH.test(b) || (JOB_TYPE.test(b) && !/^.+\s·\s/.test(b))) return end > 2 ? { role: JOB_TYPE.test(rest[end - 1]) && end > 3 ? rest[end - 2] : rest[end - 1], company: a } : null;
  return { role: a, company: squash(b.split(" · ")[0]) };
}

/** The profile link among pasted text or links, without tracking or extra pages. */
export function findProfileUrl(text: string): string {
  const m = text.match(/linkedin\.com\/in\/([^/?#\s"'<>]+)/i);
  return m ? `https://www.linkedin.com/in/${m[1]}/` : "";
}

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const wordsOf = (s: string) => plain(s).split(/[^\p{L}]+/u).filter(Boolean);
const slugOf = (url: string) => {
  const raw = url.match(/\/in\/([^/?#\s"'<>]+)/i)?.[1] ?? "";
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
};

/** Whose page it is: only the owner's link leads to parts like "contact info" and "details". */
function pageSlug(html: string): string {
  const count = new Map<string, number>();
  for (const m of Array.from(html.matchAll(/\/in\/([^/?#\s"'<>]+)\/(?:overlay|details|recent-activity)\b/gi))) count.set(m[1], (count.get(m[1]) ?? 0) + 1);
  const best = Array.from(count.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  return slugOf(`/in/${best}`);
}

/** Whether a name fits a link: "Ali M. Ezbayel" fits ali-ezbayel, ali-ezbayel-7a3 and aliezbayel. */
export function fitsSlug(name: string, slug: string): boolean {
  if (/^ACoA[\w-]{20,}$/.test(slug)) return false;
  const n = wordsOf(name);
  const s = plain(slug).split(/[-_.]+/).filter((w) => w && !/\d/.test(w));
  if (!n.length || !s.length) return false;
  if (n.join("") === s.join("")) return true;
  return n.length > 1 && s.length > 1 && (s.every((w) => n.includes(w)) || n.every((w) => s.includes(w)));
}

/** Which line holds the name. A page also lists you and "people you may know", so the clues go from sure to less sure. */
function nameLine(lines: string[], raw: string[], isBadge: (l: string | undefined) => boolean, slug: string): number {
  const names = (l: string) => !isBadge(l) && isName(cleanName(l));
  if (slug) {
    const at = lines.findIndex((l) => !isBadge(l) && l.length < 80 && fitsSlug(cleanName(l), slug));
    if (at >= 0) return at;
  }
  // The name is above "Contact info", or above the first section. Other people come after.
  const contact = lines.findIndex((l) => /\bcontact info$/i.test(l));
  const section = lines.findIndex((l) => /^(?:about|activity|experience|featured|education|highlights)$/i.test(l));
  const end = contact >= 0 ? contact : section >= 0 ? section : lines.length;
  const top = lines.slice(0, end);
  // Next to "2nd" or "She/Her".
  const badge = top.findIndex((l, i) => !isBadge(l) && cleanName(l) && ((DEGREE.test(l) && l.length < 80) || isBadge(top[i + 1])));
  if (badge >= 0) return badge;
  // Written twice: once for the photo, once as the title.
  const twice = top.findIndex((l) => names(l) && raw.filter((o) => cleanName(o) === cleanName(l)).length > 1);
  const at = twice >= 0 ? twice : top.findIndex(names);
  // Ordinary text can start with something like a name, so it also has to look like a profile.
  return at >= 0 && (contact >= 0 || currentJob(lines) || splitHeadline(lines[at + 1] ?? "").company) ? at : -1;
}

/** Reads pasted profile text. Returns null when it doesn't look like a profile.
 *  hintUrl is the link already on the form, which tells whose page to expect. */
export function readProfile(text: string, html = "", hintUrl = ""): PastedProfile | null {
  // A page title, as in search results: "Dana Li - Talent Partner - Acme | LinkedIn"
  const title = squash(text).match(/^(.+?)\s+[-–—]\s+(.+?)(?:\s+[-–—]\s+(.+?))?\s*\|\s*LinkedIn$/i);
  if (title && isName(cleanName(title[1]))) {
    const h = splitHeadline(title[2]);
    return { person: cleanName(title[1]), headline: h.role, company: h.company || (title[3] ?? ""), profile_url: findProfileUrl(html) };
  }

  const raw = text.split(/\r?\n/).map(squash).filter(Boolean);
  const isBadge = (l: string | undefined) => Boolean(l) && (PRONOUNS.test(l!) || squash(l!.replace(DEGREE, "")) === "");
  const lines = raw.filter((l, i) => (/^contact info$/i.test(l) || !NOISE.test(l)) && l !== raw[i - 1]);
  if (lines.length < 2) return null;
  const at = nameLine(lines, raw, isBadge, pageSlug(html) || slugOf(hintUrl));
  if (at < 0) return null;
  const person = cleanName(lines[at]);

  const after = lines.slice(at + 1).filter((l) => !isBadge(l) && cleanName(l) !== person);
  const top = after.slice(0, Math.max(0, after.findIndex((l) => /^(?:about|activity|experience|featured|education)$/i.test(l))) || 6);
  const head = top[0] && !/contact info/i.test(top[0]) ? top[0] : "";
  let { role, company } = currentJob(after) ?? splitHeadline(head);
  if (!company && top[1] && !/contact info/i.test(top[1])) {
    // Under the headline: "Acme · University of Leeds". A place ("Manama, Bahrain") is not a company.
    const first = squash(top[1].split(" · ")[0]);
    if (first.length <= 60 && !SCHOOL.test(first) && !first.includes(",") && (top[1].includes(" · ") || top[2])) company = first;
  }
  if (!role && !company) return null;

  // Copied text carries its links along. Only trust one that belongs to this person.
  const links = Array.from(`${text} ${html}`.matchAll(/linkedin\.com\/in\/[^/?#\s"'<>]+/gi), (m) => m[0]);
  const page = pageSlug(html);
  const own = page ? `linkedin.com/in/${page}` : links.find((l) => plain(l.split("/in/")[1]).includes(plain(person.split(" ")[0])));
  return { person, headline: role, company, profile_url: own ? findProfileUrl(own) : "" };
}
