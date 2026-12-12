import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { describeDevice, sessionIdFromToken } from "@/lib/device";

// Records one sign-in: which device, browser and rough place it came from.
// The place comes from Vercel's own request headers (city and country only).
export async function POST(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!url || !key || !token) return NextResponse.json({ error: "Please sign in." }, { status: 401 });

  // Acts as the signed-in user, so the table's own-rows rule applies.
  const db = createClient(url, key, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } });
  const { data: who, error: authErr } = await db.auth.getUser(token);
  if (authErr || !who.user) return NextResponse.json({ error: "Your session has expired." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const ua = req.headers.get("user-agent") ?? "";
  const h = (k: string) => {
    const v = req.headers.get(k);
    try {
      return v ? decodeURIComponent(v) : null;
    } catch {
      return v;
    }
  };
  const { error } = await db.from("login_events").insert({
    user_id: who.user.id,
    session_id: sessionIdFromToken(token),
    device_id: typeof body.device_id === "string" ? body.device_id.slice(0, 64) : null,
    device: describeDevice(ua),
    user_agent: ua.slice(0, 400),
    ip: (h("x-forwarded-for") ?? h("x-real-ip") ?? "").split(",")[0].trim() || null,
    city: h("x-vercel-ip-city"),
    country: h("x-vercel-ip-country"),
  });
  // A missing table just means the new SQL hasn't been run yet: not worth an error for the user.
  return NextResponse.json({ ok: !error, setup: error ? "missing" : "ok" });
}
