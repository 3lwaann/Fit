import { NextRequest, NextResponse } from "next/server";
import { researchCompany } from "@/lib/research";
import { getAnalysis, saveCompanyResearch, getCompanyResearch } from "@/lib/queries";

export const runtime = "nodejs";
export const maxDuration = 120;

// Fetch previously-saved research for an analysis.
export async function GET(req: NextRequest) {
  const id = Number(req.nextUrl.searchParams.get("analysisId"));
  if (!id) return NextResponse.json({ error: "Missing analysisId" }, { status: 400 });
  return NextResponse.json({ research: getCompanyResearch(id) });
}

// Run (or re-run) company research for an analysis.
export async function POST(req: NextRequest) {
  try {
    const { analysisId } = await req.json();
    const row = getAnalysis(Number(analysisId));
    if (!row) return NextResponse.json({ error: "Analysis not found" }, { status: 404 });

    const { research, usage } = await researchCompany(row.company, row.job_title);
    saveCompanyResearch(row.id, research);
    return NextResponse.json({ research, usage });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
