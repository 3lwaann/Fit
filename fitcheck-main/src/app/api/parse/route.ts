import { NextRequest, NextResponse } from "next/server";
import { extractResumeText } from "@/lib/extract";

export const runtime = "nodejs";

// Parse an uploaded resume file to plain text. Does NOT save — the client
// reviews/edits the text and then POSTs to /api/profile.
export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "No file uploaded." }, { status: 400 });
    }
    const buffer = Buffer.from(await file.arrayBuffer());
    const text = await extractResumeText(buffer, file.name);
    return NextResponse.json({ text, fileName: file.name });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
