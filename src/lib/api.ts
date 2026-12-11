import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

class HttpError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

/** Only signed-in users may call the AI routes (they spend your Gemini quota). */
export async function requireUser(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new HttpError("Supabase is not set up on the server.", 500);
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) throw new HttpError("Please sign in.", 401);
  const { data, error } = await createClient(url, key).auth.getUser(token);
  if (error || !data.user) throw new HttpError("Your session has expired. Please sign in again.", 401);
  return data.user;
}

/** Wrap a JSON route: check sign-in, parse the body, return fn's result or { error }. */
export function jsonRoute(fn: (body: any) => Promise<unknown>, errorStatus = 500) {
  return async (req: NextRequest) => {
    try {
      await requireUser(req);
      const body = await req.json().catch(() => ({}));
      return NextResponse.json(await fn(body));
    } catch (e) {
      const status = e instanceof HttpError ? e.status : errorStatus;
      return NextResponse.json({ error: (e as Error).message }, { status });
    }
  };
}

export function requireResume(text: unknown): string {
  if (typeof text !== "string" || !text.trim()) {
    throw new Error("No resume saved. Add your resume on the Profile page first.");
  }
  return text;
}
