import { fetchJobPosting } from "@/lib/jobpage";
import { jsonRoute } from "@/lib/api";

// Body: { url }. Returns the job's title, company, location, source and text.
// On failure the UI asks the user to paste the details instead.
export const POST = jsonRoute(async (b) => {
  if (!b.url || typeof b.url !== "string") throw new Error("No link provided.");
  const job = await fetchJobPosting(b.url);
  return { ...job, text: job.description };
}, 422);
