import { generateCoverLetter } from "@/lib/generate";
import { jsonRoute, requireResume } from "@/lib/api";
import { normalizeBank } from "@/lib/bank";
import { normalizePrefs } from "@/lib/writing";

export const maxDuration = 60;

// Body: { resumeText, jobTitle, company, jdText, report, bank? } (bank = optional Master Profile)
export const POST = jsonRoute((b) =>
  generateCoverLetter(requireResume(b.resumeText), b.jobTitle ?? "", b.company ?? "", b.jdText ?? "", b.report, b.bank ? normalizeBank(b.bank) : null, normalizePrefs(b.prefs)),
);
