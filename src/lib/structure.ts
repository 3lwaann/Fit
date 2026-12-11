import { Type, type Schema } from "@google/genai";
import { callStructured } from "./llm";
import { CRED_KINDS, ENTRY_KINDS, SKILL_CATEGORIES, newId, normalizeBank, type MasterProfile } from "./bank";
import { parseSections, type Bucket } from "./rewriteGuard";

// ─── Resume text → profile sections ──────────────────────────────────────────
// The AI copies the resume into the profile fields. Nothing is rewritten or
// added. The section an item sits under in the resume decides its type, and
// code double-checks that so an internship never lands under Projects.

const str = { type: Type.STRING };
const SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    identity: {
      type: Type.OBJECT,
      properties: { headline: str, nationality: str, email: str, phone: str, location: str, linkedin: str, github: str, portfolio: str },
    },
    summary: str,
    entries: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          kind: { type: Type.STRING, enum: [...ENTRY_KINDS] },
          title: str,
          org: str,
          location: str,
          start: str,
          end: str,
          other: str,
          bullets: { type: Type.ARRAY, items: str },
        },
        required: ["kind", "title", "bullets"],
      },
    },
    skills: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: { name: str, category: { type: Type.STRING, enum: [...SKILL_CATEGORIES] }, other: str },
        required: ["name", "category"],
      },
    },
    credentials: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: { kind: { type: Type.STRING, enum: [...CRED_KINDS] }, name: str, issuer: str, date: str, details: str, other: str },
        required: ["kind", "name"],
      },
    },
    languages: str,
    interests: str,
  },
  required: ["identity", "entries", "skills", "credentials"],
};

const SYSTEM = `
You copy a resume into structured fields. Copy, don't write.
- Use the resume's own words. Do not reword, shorten, merge or add anything. Every bullet goes in as written.
- Leave a field empty when the resume doesn't have it.
- The heading an item sits under decides its type:
  - Anything under Experience, Work, Employment, Internships or Career: kind "Work". Internships are "Work".
    Use "Freelance" only when the item itself says freelance or contract.
  - Anything under Projects or Portfolio: kind "Project". "Academic" only for a university or class project.
  - Leadership, activities, clubs, societies: "Extracurricular". Volunteering: "Volunteer".
  - Any other section (Publications, Research, Competitions…): kind "Other", with other = that section's heading.
- title is the role or project name; org is the company, client, club or school.
- Degrees go in credentials as "Degree" (name = degree, issuer = school, details = grade or honours).
  High school, A-Levels, IB and similar are "School" (issuer = school name).
  Certificates are "Certification", short courses "Course", prizes and scholarships "Award".
  Anything else: "Other", with other = what it is.
- Skills: every skill listed, one per item. If the resume groups skills under a heading that fits none of the
  categories, use "Other" with other = that heading. "Languages" means programming languages.
  Spoken languages go in the languages field, not skills.
- summary: the resume's summary or profile paragraph, word for word.
- headline: the title line(s) under the name if there are any (not the summary), joined with " | ".
- nationality: only if the resume states it.
`.trim();

type Raw = {
  identity?: Record<string, string>;
  summary?: string;
  entries?: { kind: string; title: string; org?: string; location?: string; start?: string; end?: string; other?: string; bullets?: string[] }[];
  skills?: { name: string; category: string; other?: string }[];
  credentials?: { kind: string; name: string; issuer?: string; date?: string; details?: string; other?: string }[];
  languages?: string;
  interests?: string;
};

const squash = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** The resume section a title appears under, or null if it can't be told. */
function sectionOf(sections: { bucket: Bucket; body: string }[], ...keys: string[]): Bucket | null {
  for (const key of keys) {
    const k = squash(key);
    if (k.length < 3) continue;
    const hit = sections.find((s) => squash(s.body).includes(k));
    if (hit) return hit.bucket;
  }
  return null;
}

/** Put each entry under the type its resume heading says. */
export function fixKinds(bank: MasterProfile, resumeText: string): MasterProfile {
  const sections = parseSections(resumeText).filter((s) => s.body.trim());
  return {
    ...bank,
    entries: bank.entries.map((e) => {
      const where = sectionOf(sections, e.title, e.org);
      if (where === "experience" && (e.kind === "Project" || e.kind === "Academic")) return { ...e, kind: "Work" };
      if (where === "projects" && (e.kind === "Work" || e.kind === "Freelance")) return { ...e, kind: "Project" };
      return e;
    }),
  };
}

export function rawToBank(raw: Raw, resumeText: string): MasterProfile {
  const bank = normalizeBank({
    identity: raw.identity ?? {},
    summaries: raw.summary?.trim() ? [{ label: "General", text: raw.summary.trim() }] : [],
    skills: (raw.skills ?? []).map((k) => ({ ...k, level: "", years: null })),
    entries: (raw.entries ?? []).map((e) => ({
      id: newId(),
      kind: e.kind,
      title: e.title ?? "",
      org: e.org ?? "",
      location: e.location ?? "",
      start: e.start ?? "",
      end: e.end ?? "",
      bullets: (e.bullets ?? []).map((b) => b.trim().replace(/^[-*•◦]\s*/, "")).filter(Boolean).join("\n"),
      tags: [],
      other: e.other ?? "",
    })),
    credentials: (raw.credentials ?? []).map((c) => ({ id: newId(), ...c })),
    extras: { languages: raw.languages ?? "", interests: raw.interests ?? "", volunteer: "" },
  });
  return fixKinds(bank, resumeText);
}

export async function structureResume(resumeText: string): Promise<MasterProfile> {
  const { data } = await callStructured<Raw>({
    system: SYSTEM,
    user: `Resume:\n"""\n${resumeText.slice(0, 30_000)}\n"""`,
    responseSchema: SCHEMA,
    maxTokens: 8192,
  });
  return rawToBank(data, resumeText);
}
