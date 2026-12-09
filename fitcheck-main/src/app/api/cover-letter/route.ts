import { NextRequest, NextResponse } from "next/server";
import { generateCoverLetter } from "@/lib/generate";
import { getProfile, getAnalysis, parseReport, setCoverLetter } from "@/lib/queries";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(req: NextRequest) {
  try {
    const { analysisId } = await req.json();
    const row = getAnalysis(Number(analysisId));
    if (!row) return NextResponse.json({ error: "Analysis not found" }, { status: 404 });
    const profile = getProfile();
    if (!profile?.resume_text.trim()) {
      return NextResponse.json({ error: "No resume saved." }, { status: 400 });
    }
    const { text, usage } = await generateCoverLetter(
      profile.resume_text,
      row.job_title,
      row.company,
      row.jd_text,
      parseReport(row),
    );
    setCoverLetter(row.id, text);
    return NextResponse.json({ text, usage });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
