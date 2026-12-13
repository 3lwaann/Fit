import { jsonRoute } from "@/lib/api";
import { findLogo } from "@/lib/logoFind";

export const maxDuration = 30;

// Body: { company, link?, hint?, location?, site? }. Returns { logo: data URL or null }.
export const POST = jsonRoute(async (b) => {
  const company = typeof b.company === "string" ? b.company.slice(0, 120) : "";
  const link = typeof b.link === "string" ? b.link : undefined;
  const hint = typeof b.hint === "string" ? b.hint : undefined;
  const location = typeof b.location === "string" ? b.location.slice(0, 120) : undefined;
  const site = typeof b.site === "string" && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(b.site.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "")) ? b.site.trim() : undefined;
  return { logo: await findLogo(company, link, hint, location, site) };
});
