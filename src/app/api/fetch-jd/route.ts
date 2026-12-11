import { fetchJobPosting } from "@/lib/jobpage";
import { imageAsDataUrl } from "@/lib/logoFind";
import { jsonRoute } from "@/lib/api";

// Body: { url }. Returns the job's title, company, location, source and text,
// plus the company logo as a data URL when the page has one.
// On failure the UI asks the user to add the job by hand.
export const POST = jsonRoute(async (b) => {
  if (!b.url || typeof b.url !== "string") throw new Error("No link provided.");
  const job = await fetchJobPosting(b.url);
  const logoData = job.logo ? await imageAsDataUrl(job.logo).catch(() => null) : null;
  return { ...job, text: job.description, logoData };
}, 422);
