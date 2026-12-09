import { NextRequest, NextResponse } from "next/server";
import { fetchJdFromUrl } from "@/lib/extract";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const { url } = await req.json();
    if (!url || typeof url !== "string") {
      return NextResponse.json({ error: "No URL provided." }, { status: 400 });
    }
    const text = await fetchJdFromUrl(url);
    return NextResponse.json({ text });
  } catch (e) {
    // Surface the message so the UI can prompt the user to paste instead.
    return NextResponse.json({ error: (e as Error).message }, { status: 422 });
  }
}
