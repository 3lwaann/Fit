import { generateSummary } from "@/lib/generate";
import { jsonRoute, requireResume } from "@/lib/api";

export const maxDuration = 30;

// Body: { profileText, target? } → { text } a summary from the profile only.
export const POST = jsonRoute((b) => generateSummary(requireResume(b.profileText), typeof b.target === "string" ? b.target : ""));
