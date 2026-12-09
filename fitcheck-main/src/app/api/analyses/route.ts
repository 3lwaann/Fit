import { NextResponse } from "next/server";
import { listAnalyses } from "@/lib/queries";

export const runtime = "nodejs";

export async function GET() {
  const rows = listAnalyses().map((r) => ({
    id: r.id,
    job_title: r.job_title,
    company: r.company,
    fit_score: r.fit_score,
    must_have_coverage: r.must_have_coverage,
    status: r.status,
    created_at: r.created_at,
  }));
  return NextResponse.json({ analyses: rows });
}
