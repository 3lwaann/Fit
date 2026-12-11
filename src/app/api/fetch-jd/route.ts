import { fetchJdFromUrl } from "@/lib/extract";
import { jsonRoute } from "@/lib/api";

// Body: { url }. On failure the UI asks the user to paste the text instead.
export const POST = jsonRoute(async (b) => {
  if (!b.url || typeof b.url !== "string") throw new Error("No URL provided.");
  return { text: await fetchJdFromUrl(b.url) };
}, 422);
