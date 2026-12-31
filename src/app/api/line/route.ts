import { jsonRoute } from "@/lib/api";
import { rewriteLine, type LineHow } from "@/lib/polish";
import { normalizePrefs } from "@/lib/writing";

export const maxDuration = 30;

const str = (v: unknown, max = 200) => (typeof v === "string" ? v.slice(0, max).trim() : "");
const HOWS: LineHow[] = ["shorter", "stronger", "job", "note"];

// Body: LineRequest. A few new versions of one CV line, each checked against the person's own words.
export const POST = jsonRoute(async (b) => {
  const text = str(b.text, 600);
  if (!text) throw new Error("There is no line to rewrite.");
  return rewriteLine({
    text,
    now: str(b.now, 600) || text,
    where: str(b.where),
    jobTitle: str(b.jobTitle),
    answers: str(b.answers) || null,
    asks: (Array.isArray(b.asks) ? b.asks : []).map((a: unknown) => str(a, 300)).filter(Boolean).slice(0, 10),
    how: HOWS.includes(b.how) ? b.how : "stronger",
    note: str(b.note, 300),
    prefs: normalizePrefs(b.prefs),
  });
});
