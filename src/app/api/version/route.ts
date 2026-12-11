import { NextResponse } from "next/server";
import { MODEL, SMART_MODEL } from "@/lib/llm";

export const dynamic = "force-dynamic";

// Shows which model and commit the live site runs. Handy for checking a deploy.
export function GET() {
  return NextResponse.json({
    model: MODEL,
    smartModel: SMART_MODEL,
    modelFromEnv: Boolean(process.env.GEMINI_MODEL),
    commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local",
    branch: process.env.VERCEL_GIT_COMMIT_REF ?? "local",
    repo: process.env.VERCEL_GIT_REPO_OWNER ? `${process.env.VERCEL_GIT_REPO_OWNER}/${process.env.VERCEL_GIT_REPO_SLUG}` : "local",
  });
}
