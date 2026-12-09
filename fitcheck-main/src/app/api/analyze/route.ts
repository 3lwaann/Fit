import { NextRequest, NextResponse } from "next/server";
import { runAnalysis } from "@/lib/pipeline";
import { getProfile, getPersona, saveAnalysis } from "@/lib/queries";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    const jdText: string = b.jdText ?? "";
    const jobTitle: string = b.jobTitle ?? "";
    const company: string = b.company ?? "";
    const sourceUrl: string | null = b.sourceUrl ?? null;

    const profile = getProfile();
    if (!profile || !profile.resume_text.trim()) {
      return NextResponse.json(
        { error: "No resume saved. Add your resume on the Profile screen first." },
        { status: 400 },
      );
    }

    const { report, usage } = await runAnalysis(jdText, profile.resume_text, getPersona());

    const { id, updated } = saveAnalysis({
      jobTitle,
      company,
      jdText,
      sourceUrl,
      requirements: report.requirements,
      report,
    });

    return NextResponse.json({ id, report, usage, updated });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
