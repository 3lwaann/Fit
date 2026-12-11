import { generateCoverLetter } from "@/lib/generate";
import { jsonRoute, requireResume } from "@/lib/api";

export const maxDuration = 60;

// Body: { resumeText, jobTitle, company, jdText, report }
export const POST = jsonRoute((b) =>
  generateCoverLetter(requireResume(b.resumeText), b.jobTitle ?? "", b.company ?? "", b.jdText ?? "", b.report),
);
