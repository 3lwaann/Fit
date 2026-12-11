import * as cheerio from "cheerio";

// ─── Read a job posting from a link ─────────────────────────────────────────
// LinkedIn: uses the public "guest" job page (no login needed).
// Other sites: reads the standard JobPosting data most job sites embed for Google,
// then falls back to the page title and main text.
// Best effort: some sites block servers. The UI then asks the user to paste the text.

export interface JobPosting {
  title: string;
  company: string;
  location: string;
  description: string;
  source: string;
  link: string;
  /** The company's own website, when the page says it (used for the logo). */
  companySite: string;
}

const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml",
  "Accept-Language": "en-US,en;q=0.9",
};

const SOURCES: [RegExp, string][] = [
  [/linkedin\./, "LinkedIn"],
  [/indeed\./, "Indeed"],
  [/glassdoor\./, "Glassdoor"],
  [/bayt\./, "Bayt"],
  [/naukrigulf\./, "Naukrigulf"],
  [/gulftalent\./, "GulfTalent"],
  [/wellfound\.|angel\.co/, "Wellfound"],
  [/greenhouse\.io|lever\.co|myworkdayjobs|workable\.com|smartrecruiters|ashbyhq|bamboohr|recruitee|teamtailor|successfactors|taleo|icims/, "Company website"],
];

export function sourceFromUrl(url: string): string {
  let host = "";
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
  for (const [re, name] of SOURCES) if (re.test(host)) return name;
  return "Company website";
}

/** The LinkedIn job id from any of its URL shapes, or null. */
export function linkedInJobId(url: string): string | null {
  const m =
    url.match(/linkedin\.[a-z.]+\/jobs\/view\/(?:[^/?#]*-)?(\d{6,})/i) ||
    url.match(/[?&](?:currentJobId|jobId)=(\d{6,})/i) ||
    url.match(/linkedin\.[a-z.]+\/jobs-guest\/jobs\/api\/jobPosting\/(\d{6,})/i);
  return m ? m[1] : null;
}

const clean = (t: string) =>
  t
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();

/** HTML fragment → readable text, keeping line breaks for lists and paragraphs. */
export function htmlToText(html: string): string {
  const $ = cheerio.load(`<div id="x">${html}</div>`);
  $("br").replaceWith("\n");
  $("li").each((_, el) => {
    $(el).prepend("- ").append("\n");
  });
  $("p, div, h1, h2, h3, h4, ul, ol").each((_, el) => {
    $(el).append("\n");
  });
  return clean($("#x").text());
}

/** Parse LinkedIn's guest job page. */
export function parseLinkedIn(html: string, link: string): JobPosting {
  const $ = cheerio.load(html);
  const text = (sel: string) => clean($(sel).first().text());
  const descHtml = $(".show-more-less-html__markup, .description__text").first().html() ?? "";
  return {
    title: text(".top-card-layout__title, .topcard__title, h1, h2"),
    company: text(".topcard__org-name-link, .topcard__flavor a, .top-card-layout__second-subline a"),
    location: text(".topcard__flavor--bullet, .top-card-layout__second-subline .topcard__flavor:nth-child(2)"),
    description: htmlToText(descHtml),
    source: "LinkedIn",
    link,
    companySite: "",
  };
}

type Json = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

function findJobPosting(node: unknown): Json | null {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const n of node) {
      const hit = findJobPosting(n);
      if (hit) return hit;
    }
    return null;
  }
  const o = node as Json;
  const type = o["@type"];
  if (type === "JobPosting" || (Array.isArray(type) && type.includes("JobPosting"))) return o;
  return findJobPosting(o["@graph"]);
}

function locationOf(job: Json): string {
  const locs = Array.isArray(job.jobLocation) ? job.jobLocation : job.jobLocation ? [job.jobLocation] : [];
  const parts = locs.map((l) => {
    const a = ((l as Json)?.address ?? {}) as Json;
    if (typeof a === "string") return a;
    return [str(a.addressLocality), str(a.addressRegion), str((a.addressCountry as Json)?.name ?? a.addressCountry)]
      .filter(Boolean)
      .filter((v, i, arr) => arr.indexOf(v) === i)
      .join(", ");
  });
  const remote = str(job.jobLocationType) === "TELECOMMUTE" ? "Remote" : "";
  return parts.filter(Boolean)[0] || remote;
}

/** Parse any job page: JSON-LD JobPosting first, then meta tags and main text. */
export function parseGenericJobPage(html: string, link: string): JobPosting {
  const $ = cheerio.load(html);
  let job: Json | null = null;
  $('script[type="application/ld+json"]').each((_, el) => {
    if (job) return;
    try {
      job = findJobPosting(JSON.parse($(el).contents().text()));
    } catch {
      /* ignore broken JSON */
    }
  });

  const meta = (name: string) => str($(`meta[property="${name}"], meta[name="${name}"]`).attr("content"));
  const source = sourceFromUrl(link);

  if (job) {
    const j = job as Json;
    const org = (j.hiringOrganization ?? {}) as Json;
    return {
      title: str(j.title),
      company: str(org.name),
      location: locationOf(j),
      description: htmlToText(str(j.description)),
      source,
      link,
      companySite: str(org.sameAs) || str(org.url),
    };
  }

  $("script, style, nav, header, footer, noscript, svg, iframe, form").remove();
  let description = "";
  for (const sel of ["main", "article", '[role="main"]', "body"]) {
    const t = clean($(sel).text());
    if (t.length > description.length) description = t;
  }
  return {
    title: meta("og:title") || clean($("h1").first().text()) || clean($("title").text()),
    company: meta("og:site_name"),
    location: "",
    description,
    source,
    link,
    companySite: "",
  };
}

export async function fetchJobPosting(url: string): Promise<JobPosting> {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    throw new Error("That doesn't look like a link.");
  }
  if (!/^https?:$/.test(parsed.protocol)) throw new Error("Use an http or https link.");

  const liId = linkedInJobId(parsed.href);
  const target = liId ? `https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/${liId}` : parsed.href;
  const link = liId ? `https://www.linkedin.com/jobs/view/${liId}/` : parsed.href;

  let res: Response;
  try {
    res = await fetch(target, { headers: BROWSER_HEADERS, redirect: "follow", signal: AbortSignal.timeout(12_000) });
  } catch {
    throw new Error("Couldn't open that link. Paste the job details instead.");
  }
  if (!res.ok) throw new Error(`That site said no (status ${res.status}). Paste the job details instead.`);
  const html = await res.text();
  const job = liId ? parseLinkedIn(html, link) : parseGenericJobPage(html, link);
  if (!job.title && job.description.length < 200) {
    throw new Error("Couldn't read the job from that page. It may need a login. Paste the job details instead.");
  }
  return job;
}
