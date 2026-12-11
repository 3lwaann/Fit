import * as cheerio from "cheerio";

// ─── Read a job posting from a link ─────────────────────────────────────────
// LinkedIn: the public "guest" job page (no login needed).
// Greenhouse, Lever, Ashby, SmartRecruiters, Workable, Workday: their public JSON APIs.
// Indeed, Bayt, company career pages and the rest: the JobPosting data most job
// sites embed for Google, then the block of text that looks like a description.
// Best effort: some sites block servers. The UI then offers to add the job by hand.

export interface JobPosting {
  title: string;
  company: string;
  location: string;
  description: string;
  source: string;
  link: string;
  /** The company's own website, when the page says it (used for the logo). */
  companySite: string;
  /** A logo image URL from the page, when there is one. */
  logo?: string;
}

const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml",
  "Accept-Language": "en-US,en;q=0.9",
};

const ATS_HOSTS =
  /greenhouse\.io|lever\.co|myworkdayjobs|workable\.com|smartrecruiters|ashbyhq|bamboohr|recruitee|teamtailor|successfactors|taleo|icims|oraclecloud|jobvite|breezy\.hr|personio/;

const SOURCES: [RegExp, string][] = [
  [/linkedin\./, "LinkedIn"],
  [/indeed\./, "Indeed"],
  [/glassdoor\./, "Glassdoor"],
  [/bayt\./, "Bayt"],
  [/naukrigulf\./, "Naukrigulf"],
  [/gulftalent\./, "GulfTalent"],
  [/wellfound\.|angel\.co/, "Wellfound"],
  [ATS_HOSTS, "Company website"],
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
    url.match(/linkedin\.[a-z.]+\/.*[?&](?:currentJobId|jobId)=(\d{6,})/i) ||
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
  $("script, style, noscript").remove();
  $("br").replaceWith("\n");
  $("li").each((_, el) => {
    $(el).prepend("- ").append("\n");
  });
  $("p, div, h1, h2, h3, h4, h5, h6, ul, ol, section").each((_, el) => {
    $(el).append("\n");
  });
  return clean($("#x").text());
}

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** Parse LinkedIn's guest job page. */
export function parseLinkedIn(html: string, link: string): JobPosting {
  const $ = cheerio.load(html);
  const text = (sel: string) => clean($(sel).first().text());
  const descHtml = $(".show-more-less-html__markup, .description__text").first().html() ?? "";
  const img = $("img.artdeco-entity-image, .top-card-layout__card img").first();
  return {
    title: text(".top-card-layout__title, .topcard__title, h1, h2"),
    company: text(".topcard__org-name-link, .topcard__flavor a, .top-card-layout__second-subline a"),
    location: text(".topcard__flavor--bullet, .top-card-layout__second-subline .topcard__flavor:nth-child(2)"),
    description: htmlToText(descHtml),
    source: "LinkedIn",
    link,
    companySite: "",
    logo: img.attr("data-delayed-url") || img.attr("src") || undefined,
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

/** "careers.acme.com" → "Acme". Empty for job boards and hiring systems. */
export function companyFromHost(link: string): string {
  try {
    const host = new URL(link).hostname.toLowerCase();
    if (sourceFromUrl(link) !== "Company website" || ATS_HOSTS.test(host)) return "";
    const parts = host.replace(/^(www|careers|jobs|apply|career|join|hire)\./, "").split(".");
    // acme.co.uk → acme; acme.com → acme
    const i = parts.length > 2 && parts[parts.length - 2].length <= 3 ? parts.length - 3 : parts.length - 2;
    return cap(parts[Math.max(0, i)] ?? "");
  } catch {
    return "";
  }
}

const DESCRIPTION_SELECTORS = [
  "#jobDescriptionText", // Indeed
  ".jobsearch-JobComponent-description",
  '[data-automation-id="jobPostingDescription"]', // Workday
  '[class*="job-description" i]',
  '[class*="jobdescription" i]',
  '[id*="job-description" i]',
  '[id*="jobdescription" i]',
  '[class*="job-details" i]',
  '[class*="description" i]',
];

/** Parse any job page: JSON-LD JobPosting first, then meta tags and the main text. */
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
    const logo = typeof org.logo === "string" ? org.logo : str((org.logo as Json)?.url);
    return {
      title: str(j.title),
      company: str(org.name) || meta("og:site_name") || companyFromHost(link),
      location: locationOf(j),
      description: htmlToText(str(j.description)),
      source,
      link,
      companySite: str(org.sameAs) || str(org.url),
      logo: logo || undefined,
    };
  }

  // No structured data: pick the block that looks most like a job description.
  const title =
    clean($("h1").first().text()) || meta("og:title") || clean($("title").text()).split(/ [|–-] /)[0];
  $("script, style, nav, header, footer, noscript, svg, iframe, form, button").remove();
  let description = "";
  for (const sel of DESCRIPTION_SELECTORS) {
    const t = htmlToText($(sel).first().html() ?? "");
    if (t.length > 300) {
      description = t;
      break;
    }
  }
  if (!description) {
    for (const sel of ["main", "article", '[role="main"]', "body"]) {
      const t = htmlToText($(sel).first().html() ?? "");
      if (t.length > description.length) description = t;
    }
  }
  return {
    title,
    company: meta("og:site_name") || companyFromHost(link),
    location: "",
    description: description.slice(0, 20_000),
    source,
    link,
    companySite: "",
  };
}

// ─── Hiring systems with public JSON APIs ───────────────────────────────────
// Many company career pages run on these. Their pages are often empty until
// JavaScript runs, so we read their public APIs instead.

interface ApiRoute {
  api: string;
  parse: (data: Json) => Partial<JobPosting>;
}

function decodeEntities(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

export function apiRouteFor(link: string): ApiRoute | null {
  let u: URL;
  try {
    u = new URL(link);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase();
  const path = u.pathname.split("/").filter(Boolean);

  // Greenhouse: boards.greenhouse.io/acme/jobs/123 or job-boards.greenhouse.io/acme/jobs/123
  if (/greenhouse\.io$/.test(host) && path.length >= 3 && path[1] === "jobs") {
    return {
      api: `https://boards-api.greenhouse.io/v1/boards/${path[0]}/jobs/${path[2]}`,
      parse: (d) => ({
        title: str(d.title),
        company: str(d.company_name) || cap(path[0]),
        location: str((d.location as Json)?.name),
        description: htmlToText(decodeEntities(str(d.content))),
      }),
    };
  }
  // Lever: jobs.lever.co/acme/uuid
  if (host === "jobs.lever.co" && path.length >= 2) {
    return {
      api: `https://api.lever.co/v0/postings/${path[0]}/${path[1]}`,
      parse: (d) => {
        const lists = Array.isArray(d.lists)
          ? (d.lists as Json[]).map((l) => `${str(l.text)}\n${htmlToText(str(l.content))}`).join("\n\n")
          : "";
        return {
          title: str(d.text),
          company: cap(path[0]),
          location: str((d.categories as Json)?.location),
          description: [str(d.descriptionPlain) || htmlToText(str(d.description)), lists, str(d.additionalPlain)]
            .filter(Boolean)
            .join("\n\n"),
        };
      },
    };
  }
  // Ashby: jobs.ashbyhq.com/acme/uuid
  if (host === "jobs.ashbyhq.com" && path.length >= 2) {
    return {
      api: `https://api.ashbyhq.com/posting-api/job-board/${path[0]}`,
      parse: (d) => {
        const job = ((d.jobs as Json[]) ?? []).find((j) => str(j.id) === path[1]) ?? {};
        return {
          title: str(job.title),
          company: cap(path[0]),
          location: str(job.location),
          description: str(job.descriptionPlain) || htmlToText(str(job.descriptionHtml)),
        };
      },
    };
  }
  // SmartRecruiters: jobs.smartrecruiters.com/Acme/744000123-data-analyst
  if (/smartrecruiters\.com$/.test(host) && path.length >= 2) {
    const id = path[1].match(/^\d+/)?.[0];
    if (id)
      return {
        api: `https://api.smartrecruiters.com/v1/companies/${path[0]}/postings/${id}`,
        parse: (d) => {
          const sections = ((d.jobAd as Json)?.sections ?? {}) as Record<string, Json>;
          const loc = (d.location ?? {}) as Json;
          return {
            title: str(d.name),
            company: str((d.company as Json)?.name) || path[0],
            location: [str(loc.city), str(loc.country).toUpperCase()].filter(Boolean).join(", "),
            description: Object.values(sections)
              .map((s) => `${str(s.title)}\n${htmlToText(str(s.text))}`)
              .join("\n\n"),
          };
        },
      };
  }
  // Workable: apply.workable.com/acme/j/ABC123
  if (host === "apply.workable.com" && path.length >= 3 && path[1] === "j") {
    return {
      api: `https://apply.workable.com/api/v2/accounts/${path[0]}/jobs/${path[2]}`,
      parse: (d) => {
        const loc = (d.location ?? {}) as Json;
        return {
          title: str(d.title),
          company: cap(path[0]),
          location: [str(loc.city), str(loc.country)].filter(Boolean).join(", "),
          description: [d.description, d.requirements, d.benefits]
            .map((h) => htmlToText(str(h)))
            .filter(Boolean)
            .join("\n\n"),
        };
      },
    };
  }
  // Workday: acme.wd3.myworkdayjobs.com/en-US/Careers/job/Dubai/Data-Analyst_R123
  if (/myworkdayjobs\.com$/.test(host)) {
    const tenant = host.split(".")[0];
    const jobAt = path.indexOf("job");
    const site = path.filter((p) => !/^[a-z]{2}-[A-Za-z]{2}$/.test(p))[0];
    if (jobAt > 0 && site && site !== "job") {
      return {
        api: `https://${host}/wday/cxs/${tenant}/${site}/${path.slice(jobAt).join("/")}`,
        parse: (d) => {
          const info = (d.jobPostingInfo ?? {}) as Json;
          return {
            title: str(info.title),
            company: str((d.hiringOrganization as Json)?.name) || cap(tenant),
            location: str(info.location),
            description: htmlToText(str(info.jobDescription)),
          };
        },
      };
    }
  }
  return null;
}

/** Indeed links come in many shapes; the job id ("jk") opens the plain job page. */
export function normalizeIndeed(href: string): string {
  try {
    const u = new URL(href);
    if (!/indeed\./.test(u.hostname)) return href;
    const jk = u.searchParams.get("jk") || u.searchParams.get("vjk");
    return jk ? `https://${u.hostname}/viewjob?jk=${jk}` : href;
  } catch {
    return href;
  }
}

function get(url: string, json = false): Promise<Response> {
  return fetch(url, {
    headers: json ? { ...BROWSER_HEADERS, Accept: "application/json" } : BROWSER_HEADERS,
    redirect: "follow",
    signal: AbortSignal.timeout(12_000),
  });
}

function check(job: JobPosting): JobPosting {
  if (!job.title && job.description.length < 200) {
    throw new Error("Couldn't find a job on that page. It may need a login. Add the job by hand instead.");
  }
  return job;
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
  if (liId) {
    const link = `https://www.linkedin.com/jobs/view/${liId}/`;
    const res = await get(`https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/${liId}`).catch(() => null);
    if (!res?.ok) throw new Error("LinkedIn didn't answer. Try again, or add the job by hand.");
    return check(parseLinkedIn(await res.text(), link));
  }

  const link = normalizeIndeed(parsed.href);
  const source = sourceFromUrl(link);
  const route = apiRouteFor(link);
  if (route) {
    const res = await get(route.api, true).catch(() => null);
    if (res?.ok) {
      const p = route.parse((await res.json()) as Json);
      if (p.title || (p.description ?? "").length > 200) {
        return check({ title: "", company: "", location: "", description: "", companySite: "", ...p, source, link });
      }
    }
    // Otherwise read the page itself.
  }

  let res: Response;
  try {
    res = await get(link);
  } catch {
    throw new Error("Couldn't open that link. Add the job by hand instead.");
  }
  if (!res.ok) {
    const blocked = [401, 403, 429, 999].includes(res.status);
    const who = source === "Company website" ? "That site" : source;
    throw new Error(
      blocked
        ? `${who} blocks automatic reading. Add the job by hand instead.`
        : `That page didn't open (status ${res.status}). Add the job by hand instead.`,
    );
  }
  return check(parseGenericJobPage(await res.text(), res.url || link));
}
