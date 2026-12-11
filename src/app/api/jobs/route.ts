import { searchJobs } from "@/lib/jobs";
import { jsonRoute } from "@/lib/api";

// Body: { what, where, salaryMin }
export const POST = jsonRoute(async (b) => {
  const what = String(b.what ?? "").trim();
  if (!what) throw new Error("Add a search title (or set target titles in your Persona).");
  const where = String(b.where ?? "").trim() || undefined;
  const salaryMin = b.salaryMin ? Number(b.salaryMin) : undefined;
  return { jobs: await searchJobs({ what, where, salaryMin }) };
});
