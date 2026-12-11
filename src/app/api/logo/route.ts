import { jsonRoute } from "@/lib/api";
import { findLogo } from "@/lib/logoFind";

export const maxDuration = 30;

// Body: { company, link?, hint? }. Returns { logo: data URL or null }.
export const POST = jsonRoute(async (b) => {
  const company = typeof b.company === "string" ? b.company.slice(0, 120) : "";
  const link = typeof b.link === "string" ? b.link : undefined;
  const hint = typeof b.hint === "string" ? b.hint : undefined;
  return { logo: await findLogo(company, link, hint) };
});
