import { NextRequest, NextResponse } from "next/server";
import { getPersona, savePersona } from "@/lib/queries";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({ persona: getPersona() });
}

export async function POST(req: NextRequest) {
  const b = await req.json();
  const persona = savePersona({
    roles_wanted: b.roles_wanted ?? "",
    worker_type: b.worker_type ?? "",
    target_titles: b.target_titles ?? "",
    constraints: b.constraints ?? "",
  });
  return NextResponse.json({ persona });
}
