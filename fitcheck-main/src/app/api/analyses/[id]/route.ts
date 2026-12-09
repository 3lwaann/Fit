import { NextRequest, NextResponse } from "next/server";
import { getAnalysis, setAnalysisStatus, deleteAnalysis } from "@/lib/queries";

export const runtime = "nodejs";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const row = getAnalysis(Number(params.id));
  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ analysis: row });
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const { status } = await req.json();
  if (status !== "saved" && status !== "dismissed") {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }
  setAnalysisStatus(Number(params.id), status);
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  deleteAnalysis(Number(params.id));
  return NextResponse.json({ ok: true });
}
