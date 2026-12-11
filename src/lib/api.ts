import { NextRequest, NextResponse } from "next/server";

/** Wrap a JSON route: parse the body, run fn, return its result or { error }. */
export function jsonRoute(fn: (body: any) => Promise<unknown>, errorStatus = 500) {
  return async (req: NextRequest) => {
    try {
      const body = await req.json().catch(() => ({}));
      return NextResponse.json(await fn(body));
    } catch (e) {
      return NextResponse.json({ error: (e as Error).message }, { status: errorStatus });
    }
  };
}

export function requireResume(text: unknown): string {
  if (typeof text !== "string" || !text.trim()) {
    throw new Error("No resume saved. Add your resume on the Profile screen first.");
  }
  return text;
}
