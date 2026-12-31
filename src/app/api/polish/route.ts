import { jsonRoute, requireResume } from "@/lib/api";
import { polish } from "@/lib/polish";
import { normalizePrefs } from "@/lib/writing";

export const maxDuration = 60;

const texts = (v: unknown, max: number) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, max).map((x) => x.slice(0, 300)) : []);
const str = (v: unknown, max = 200) => (typeof v === "string" ? v.slice(0, max) : "");

// Body: PolishRequest. Better wording for lines the browser has already chosen, checked one by one.
export const POST = jsonRoute((b) =>
  polish({
    resumeText: requireResume(b.resumeText),
    jobTitle: str(b.jobTitle),
    company: str(b.company),
    asks: texts(b.asks, 14),
    have: texts(b.have, 20),
    missing: texts(b.missing, 20),
    summary: str(b.summary, 1200),
    prefs: normalizePrefs(b.prefs),
    lines: (Array.isArray(b.lines) ? b.lines : [])
      .slice(0, 26)
      .map((l: any) => ({ id: str(l?.id, 40), text: str(l?.text, 600), where: str(l?.where, 200), answers: str(l?.answers, 200) || null }))
      .filter((l: { id: string; text: string }) => l.id && l.text),
  }),
);
