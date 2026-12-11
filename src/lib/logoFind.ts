import * as cheerio from "cheerio";
import { companySlug, guessDomain, siteFromLink } from "./logo";

// Find a company logo on the server and return it as a small data URL, so it can
// be saved once and shown forever without looking it up again.
// Order: a logo the job page gave us, the company's own site icon, the company's
// LinkedIn page, LinkedIn job search, then a guessed website's icon.

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

async function get(url: string): Promise<Response | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, "Accept-Language": "en-US,en;q=0.9" },
      redirect: "follow",
      signal: AbortSignal.timeout(5_000),
    });
    return res.ok ? res : null;
  } catch {
    return null;
  }
}

/** Width of a PNG from its header, or null if it isn't a PNG. */
export function pngWidth(buf: Uint8Array): number | null {
  const sig = [0x89, 0x50, 0x4e, 0x47];
  if (buf.length < 24 || sig.some((b, i) => buf[i] !== b)) return null;
  return (buf[16] << 24) | (buf[17] << 16) | (buf[18] << 8) | buf[19];
}

/** Download an image and return it as a data URL (small images only). */
export async function imageAsDataUrl(url: string, minPngWidth = 0): Promise<string | null> {
  const res = await get(url);
  if (!res) return null;
  const type = res.headers.get("content-type")?.split(";")[0] ?? "";
  if (!type.startsWith("image/")) return null;
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.length < 100 || buf.length > 150_000) return null;
  const w = pngWidth(buf);
  if (minPngWidth && w !== null && w < minPngWidth) return null;
  return `data:${type};base64,${Buffer.from(buf).toString("base64")}`;
}

const favicon = (domain: string) => imageAsDataUrl(`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`, 48);

const same = (a: string, b: string) => {
  const x = companySlug(a);
  const y = companySlug(b);
  return x.length >= 2 && x === y;
};

/** The logo on a company's LinkedIn page, if the slug is right. */
async function linkedInCompanyPage(company: string): Promise<string | null> {
  const slug = company
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (slug.length < 2) return null;
  const res = await get(`https://www.linkedin.com/company/${slug}`);
  if (!res) return null;
  const $ = cheerio.load(await res.text());
  const name = $('meta[property="og:title"]').attr("content") ?? "";
  const img = $('meta[property="og:image"]').attr("content") ?? "";
  if (!/company-logo/.test(img) || !same(name.split("|")[0], company)) return null;
  return imageAsDataUrl(img);
}

/** Search LinkedIn's public job list for the company and take its logo from a match. */
async function linkedInJobSearch(company: string): Promise<string | null> {
  const res = await get(
    `https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=${encodeURIComponent(`"${company}"`)}&start=0`,
  );
  if (!res) return null;
  const $ = cheerio.load(await res.text());
  let url: string | null = null;
  $(".base-search-card, .job-search-card").each((_, el) => {
    if (url) return;
    const name = $(el).find(".base-search-card__subtitle, h4").first().text().trim();
    if (!same(name, company)) return;
    const img = $(el).find("img").first();
    const src = img.attr("data-delayed-url") || img.attr("src") || "";
    if (/^https:\/\/media\.licdn\.com\//.test(src)) url = src;
  });
  return url ? imageAsDataUrl(url) : null;
}

export async function findLogo(company: string, link?: string, hint?: string): Promise<string | null> {
  if (hint && /^https:\/\//.test(hint)) {
    const fromHint = await imageAsDataUrl(hint);
    if (fromHint) return fromHint;
  }
  const site = siteFromLink(link);
  if (site) {
    const icon = await favicon(site);
    if (icon) return icon;
  }
  if (company.trim()) {
    const page = await linkedInCompanyPage(company);
    if (page) return page;
    const search = await linkedInJobSearch(company);
    if (search) return search;
  }
  const guess = guessDomain(company, undefined);
  return guess && guess !== site ? favicon(guess) : null;
}
