import { NextRequest, NextResponse } from "next/server";
import { getProfile, saveProfile } from "@/lib/queries";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({ profile: getProfile() });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const resumeText: string = body.resumeText ?? "";
  const fileName: string | null = body.fileName ?? null;
  const profile = saveProfile(resumeText, fileName);
  return NextResponse.json({ profile });
}
