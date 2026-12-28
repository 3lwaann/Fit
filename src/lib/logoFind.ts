import * as cheerio from "cheerio";
import { countryFrom, domainCandidates, nameVariants, siteFromLink, similarName, type Country } from "./logo";

// Find a company logo on the server and return it as a small data URL, so it can
// be saved once and shown forever without looking it up again.
// Order: a logo the job page gave us, the company's own site icon, LinkedIn jobs in the
// job's country, the company's LinkedIn page (checked against the country), the company's
// site in that country (name.com.bh, …), then the same searches without the country.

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
export async function imageAsDataUrl(url: string, minPngWidth = 0, maxBytes = 150_000): Promise<string | null> {
  const res = await get(url);
  if (!res) return null;
  const type = res.headers.get("content-type")?.split(";")[0] ?? "";
  if (!type.startsWith("image/")) return null;
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.length < 100 || buf.length > maxBytes) return null;
  const w = pngWidth(buf);
  if (minPngWidth && w !== null && w < minPngWidth) return null;
  return `data:${type};base64,${Buffer.from(buf).toString("base64")}`;
}

const favicon = (domain: string) => imageAsDataUrl(`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`, 48);

// A name on LinkedIn counts as the same company even with a typo or spacing difference.
const same = similarName;

const mentions = (text: string, country: Country) => text.toLowerCase().includes(country.name.toLowerCase().split(" ")[0]);

/** The logo on a company's LinkedIn page, if the slug is right (and, with a country, the page mentions it). */
async function linkedInCompanyPage(company: string, country: Country | null): Promise<string | null> {
  const slug = company
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (slug.length < 2) return null;
  // "kfh-bahrain" before "kfh": a group's local page is the better match.
  const slugs = country ? [`${slug}-${country.name.toLowerCase().replace(/\s+/g, "-")}`, slug] : [slug];
  for (const sl of slugs) {
    const res = await get(`https://www.linkedin.com/company/${sl}`);
    if (!res) continue;
    const html = await res.text();
    const $ = cheerio.load(html);
    const name = $('meta[property="og:title"]').attr("content") ?? "";
    const img = $('meta[property="og:image"]').attr("content") ?? "";
    if (!/company-logo/.test(img) || !same(name.split("|")[0].replace(new RegExp(country?.name ?? "^$", "i"), ""), company)) continue;
    if (country && !mentions(html, country)) continue;
    const logo = await imageAsDataUrl(img);
    if (logo) return logo;
  }
  return null;
}

/** Search LinkedIn's public job list for the company and take its logo from a match. */
async function linkedInJobSearch(company: string, country: Country | null, exact = true): Promise<string | null> {
  const where = country ? `&location=${encodeURIComponent(country.name)}` : "";
  // Quotes ask for the exact spelling; without them LinkedIn forgives typos.
  const words = exact ? `"${company}"` : company;
  const res = await get(
    `https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=${encodeURIComponent(words)}${where}&start=0`,
  );
  if (!res) return null;
  const $ = cheerio.load(await res.text());
  let url: string | null = null;
  $(".base-search-card, .job-search-card").each((_, el) => {
    if (url) return;
    const name = $(el).find(".base-search-card__subtitle, h4").first().text().trim();
    if (!same(name, company)) return;
    // With a country, the job card must be in it.
    if (country && !mentions($(el).find(".job-search-card__location").text(), country)) return;
    const img = $(el).find("img").first();
    const src = img.attr("data-delayed-url") || img.attr("src") || "";
    if (/^https:\/\/media\.licdn\.com\//.test(src)) url = src;
  });
  return url ? imageAsDataUrl(url) : null;
}

/** A guessed website's icon, only if its home page mentions the country (when we know it). */
async function siteIcon(domain: string, country: Country | null): Promise<string | null> {
  if (country && !country.tlds.some((t) => domain.endsWith(`.${t}`))) {
    const home = await get(`https://${domain}`);
    if (!home || !mentions(await home.text(), country)) return null;
  }
  return favicon(domain);
}

export async function findLogo(company: string, link?: string, hint?: string, location?: string, site?: string): Promise<string | null> {
  // A website the user typed in wins.
  if (site) {
    const own = await favicon(site.replace(/^https?:\/\//, "").replace(/\/.*$/, ""));
    if (own) return own;
  }
  if (hint && /^https:\/\//.test(hint)) {
    const fromHint = await imageAsDataUrl(hint);
    if (fromHint) return fromHint;
  }
  const fromLink = siteFromLink(link);
  if (fromLink) {
    const icon = await favicon(fromLink);
    if (icon) return icon;
  }
  const country = countryFrom(location);
  const names = nameVariants(company);
  const guesses = domainCandidates(company, undefined, location).filter((d) => d !== fromLink);
  const first = <T,>(list: (T | null)[]) => list.find((x) => x) ?? null;

  if (names.length && country) {
    // All searches run together so a slow site doesn't use up the time.
    const found = await Promise.all(
      names.flatMap((n) => [linkedInJobSearch(n, country, true), linkedInJobSearch(n, country, false), linkedInCompanyPage(n, country)]),
    );
    const local = first(found);
    if (local) return local;
    const icons = await Promise.all(guesses.map((d) => siteIcon(d, country)));
    const icon = first(icons);
    if (icon) return icon;
  }
  if (names.length) {
    // Outside the country: a company page with this exact name, then LinkedIn's search (it forgives typos),
    // then name.com as a last guess. A missing logo is worse than a probable one, and "Wrong logo?" fixes mistakes.
    const any = await Promise.all([
      ...names.map((n) => linkedInCompanyPage(n, null)),
      ...names.flatMap((n) => [linkedInJobSearch(n, null, true), linkedInJobSearch(n, null, false)]),
    ]);
    const hit = first(any);
    if (hit) return hit;
  }
  const last = guesses[guesses.length - 1];
  return last ? favicon(last) : null;
}
