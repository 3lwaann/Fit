import type { JobPosting } from "./types";

// ─── Phase 3: Job discovery via Adzuna ───────────────────────────────────────
// Adzuna is a legitimate job-board API with a free tier. Keys in env:
//   ADZUNA_APP_ID, ADZUNA_APP_KEY, ADZUNA_COUNTRY (default "gb")
// We do NOT scrape LinkedIn or any site whose ToS prohibits automated access —
// for those, paste the URL/text into the Analyze screen manually.

// Adzuna country codes (no Gulf coverage — e.g. Bahrain is NOT supported).
export const SUPPORTED_COUNTRIES = new Set([
  "gb", "us", "at", "au", "be", "br", "ca", "ch", "de", "es", "fr", "in", "it",
  "mx", "nl", "nz", "pl", "sg", "za",
]);

/** The configured market (raw), defaulting to gb. May be unsupported. */
export function configuredCountry(): string {
  return (process.env.ADZUNA_COUNTRY || "gb").toLowerCase();
}

export function isSupportedCountry(c: string): boolean {
  return SUPPORTED_COUNTRIES.has(c);
}

export function assertJobsConfigured(): void {
  if (!process.env.ADZUNA_APP_ID || !process.env.ADZUNA_APP_KEY) {
    throw new Error(
      "Job discovery needs Adzuna API keys. Set ADZUNA_APP_ID and ADZUNA_APP_KEY in .env.local (free at developer.adzuna.com).",
    );
  }
}

interface AdzunaResult {
  id?: string;
  title?: string;
  description?: string;
  redirect_url?: string;
  created?: string;
  salary_min?: number;
  salary_max?: number;
  company?: { display_name?: string };
  location?: { display_name?: string };
}

function fmtSalary(min?: number, max?: number): string | null {
  if (!min && !max) return null;
  const r = (n: number) => Math.round(n).toLocaleString();
  if (min && max && min !== max) return `${r(min)}–${r(max)}`;
  return r(min || max || 0);
}

/** Pure: map an Adzuna API payload to our JobPosting[]. Unit-tested. */
export function normalizeAdzuna(payload: { results?: AdzunaResult[] }): JobPosting[] {
  return (payload.results ?? [])
    .filter((r) => r && (r.redirect_url || r.id))
    .map((r) => ({
      id: String(r.id ?? r.redirect_url),
      title: r.title?.replace(/<\/?[^>]+>/g, "").trim() || "Untitled role",
      company: r.company?.display_name?.trim() || "",
      location: r.location?.display_name?.trim() || "",
      description: (r.description ?? "").replace(/<\/?[^>]+>/g, "").trim(),
      url: r.redirect_url ?? "",
      salary: fmtSalary(r.salary_min, r.salary_max),
      created: r.created ?? null,
    }));
}

export interface JobSearchParams {
  what: string;
  where?: string;
  salaryMin?: number;
  page?: number;
  resultsPerPage?: number;
}

export async function searchJobs(params: JobSearchParams): Promise<JobPosting[]> {
  assertJobsConfigured();
  const country = configuredCountry();
  if (!isSupportedCountry(country)) {
    // Don't silently fall back to a different market — say so plainly.
    throw new Error(
      `Adzuna doesn't cover this region (ADZUNA_COUNTRY="${country}"). Try a supported country (e.g. gb, us, de, in, au) or paste a JD into the Analyze screen manually.`,
    );
  }
  const page = params.page && params.page > 0 ? params.page : 1;

  const url = new URL(`https://api.adzuna.com/v1/api/jobs/${country}/search/${page}`);
  url.searchParams.set("app_id", process.env.ADZUNA_APP_ID!);
  url.searchParams.set("app_key", process.env.ADZUNA_APP_KEY!);
  url.searchParams.set("results_per_page", String(params.resultsPerPage ?? 15));
  url.searchParams.set("content-type", "application/json");
  if (params.what) url.searchParams.set("what", params.what);
  if (params.where) url.searchParams.set("where", params.where);
  if (params.salaryMin) url.searchParams.set("salary_min", String(Math.round(params.salaryMin)));

  let res: Response;
  try {
    res = await fetch(url, { headers: { Accept: "application/json" } });
  } catch (e) {
    throw new Error(`Could not reach Adzuna (${(e as Error).message}).`);
  }
  if (!res.ok) {
    throw new Error(`Adzuna search failed (${res.status}). Check ADZUNA_APP_ID / ADZUNA_APP_KEY / ADZUNA_COUNTRY.`);
  }
  const payload = (await res.json()) as { results?: AdzunaResult[] };
  return normalizeAdzuna(payload);
}
