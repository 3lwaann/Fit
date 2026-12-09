import { NextRequest, NextResponse } from "next/server";
import { searchJobs } from "@/lib/jobs";
import { getPersona } from "@/lib/queries";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const b = await req.json().catch(() => ({}));
    const persona = getPersona();

    // Fall back to the persona's target titles / constraints when fields are blank.
    const what: string = (b.what ?? "").trim() || (persona?.target_titles ?? "").trim();
    const where: string = (b.where ?? "").trim() || extractLocation(persona?.constraints ?? "");
    const salaryMin: number | undefined = b.salaryMin ? Number(b.salaryMin) : undefined;

    if (!what) {
      return NextResponse.json(
        { error: "Add a search title (or set target titles in your Persona)." },
        { status: 400 },
      );
    }

    const jobs = await searchJobs({ what, where: where || undefined, salaryMin });
    return NextResponse.json({ jobs, query: { what, where, salaryMin } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

// Best-effort: pull a likely location word from free-text constraints. Not critical —
// the user can always type a location explicitly.
function extractLocation(constraints: string): string {
  const m = constraints.match(/(?:in|location[:\s]+)\s*([A-Za-z][A-Za-z\s,.-]{1,40})/i);
  return m ? m[1].trim().replace(/[.,]$/, "") : "";
}
