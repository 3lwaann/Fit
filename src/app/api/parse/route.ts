import { NextRequest, NextResponse } from "next/server";
import { extractResumeText } from "@/lib/extract";
import { requireUser } from "@/lib/api";

// Parse an uploaded resume file to plain text. Does NOT save: the user reviews
// and edits the text, then saves it on the Profile page.
export async function POST(req: NextRequest) {
  try {
    await requireUser(req);
    const form = await req.formData();
    const file = form.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "No file uploaded." }, { status: 400 });
    }
    const text = await extractResumeText(Buffer.from(await file.arrayBuffer()), file.name);
    return NextResponse.json({ text, fileName: file.name });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: (e as { status?: number }).status ?? 400 });
  }
}
