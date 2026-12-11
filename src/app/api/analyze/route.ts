import { runAnalysis } from "@/lib/pipeline";
import { jsonRoute, requireResume } from "@/lib/api";

export const maxDuration = 60;

// Body: { jdText, resumeText }
export const POST = jsonRoute((b) => runAnalysis(b.jdText ?? "", requireResume(b.resumeText)));
