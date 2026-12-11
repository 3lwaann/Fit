import { Type, type Schema } from "@google/genai";
import { callStructured } from "./llm";
import { webSearch, assertSearchConfigured, type SearchHit } from "./search";
import type { CompanyResearchResult, CitedPoint, UsageInfo } from "./types";

// ─── Phase 2: Company research ────────────────────────────────────────────────
// Gather public info via a legitimate search API, then have the model summarize
// ONLY from those snippets. Every talking point / question must cite a source URL
// drawn from the search results; anything that cites an unknown URL is dropped in
// code, so we never present an unverified claim as fact.

const RESEARCH_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    summary: {
      type: Type.STRING,
      description:
        "2–4 sentence factual summary of the company based ONLY on the sources. If public info is thin, say so.",
    },
    talkingPoints: {
      type: Type.ARRAY,
      description: "Concrete things the candidate could reference in a cover letter / interview.",
      items: {
        type: Type.OBJECT,
        properties: {
          text: { type: Type.STRING },
          sourceUrl: { type: Type.STRING, description: "The exact source URL (from the provided list) this is based on." },
        },
        required: ["text", "sourceUrl"],
        propertyOrdering: ["text", "sourceUrl"],
      },
    },
    interviewQuestions: {
      type: Type.ARRAY,
      description: "Smart questions the candidate could ask, grounded in the sources.",
      items: {
        type: Type.OBJECT,
        properties: {
          text: { type: Type.STRING },
          sourceUrl: { type: Type.STRING, description: "The exact source URL (from the provided list) this is based on." },
        },
        required: ["text", "sourceUrl"],
        propertyOrdering: ["text", "sourceUrl"],
      },
    },
  },
  required: ["summary", "talkingPoints", "interviewQuestions"],
};

/**
 * Citation guard (anti-fabrication): keep only points that have real text AND
 * cite a sourceUrl that actually came back from the search. Drops any point that
 * cites an invented/unknown URL, so nothing unverified is presented as fact.
 */
export function filterCited(points: CitedPoint[], allowedUrls: Set<string>): CitedPoint[] {
  return (points ?? []).filter(
    (p) => p && typeof p.text === "string" && p.text.trim().length > 0 && allowedUrls.has(p.sourceUrl),
  );
}

function dedupeByUrl(hits: SearchHit[]): SearchHit[] {
  const seen = new Set<string>();
  const out: SearchHit[] = [];
  for (const h of hits) {
    if (seen.has(h.url)) continue;
    seen.add(h.url);
    out.push(h);
  }
  return out;
}

export async function researchCompany(
  company: string,
  jobTitle: string,
): Promise<{ research: CompanyResearchResult; usage: UsageInfo }> {
  if (!company.trim()) {
    throw new Error("No company name on this analysis — add one to research the company.");
  }
  assertSearchConfigured();

  // ONE broad web search (not Gemini) over the company, then ONE grounded Gemini
  // summarization pass below — so a research action costs exactly one Gemini request.
  const query = `${company} company overview, recent news, products and culture${
    jobTitle ? `, ${jobTitle} role` : ""
  }`;
  const hits = dedupeByUrl(await webSearch(query, 8)).slice(0, 10);

  if (hits.length === 0) {
    return {
      research: {
        company,
        summary: `No public information could be found for "${company}" via web search. Try refining the company name.`,
        talkingPoints: [],
        interviewQuestions: [],
        sources: [],
      },
      usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0, model: "" },
    };
  }

  const allowedUrls = new Set(hits.map((h) => h.url));
  const sourcesBlock = hits
    .map((h, i) => `[${i + 1}] ${h.title}\nURL: ${h.url}\n${h.content}`)
    .join("\n\n");

  const { data, usage } = await callStructured<{
    summary: string;
    talkingPoints: CitedPoint[];
    interviewQuestions: CitedPoint[];
  }>({
    system:
      "You brief a job candidate on a company using ONLY the provided public search results.\n\n" +
      "RULES:\n" +
      "- Use ONLY facts present in the sources below. Never invent or assume.\n" +
      "- Do NOT state unverified claims as fact. If the sources are thin or unclear, say so in the summary and return fewer points.\n" +
      "- Every talking point and interview question MUST cite the exact source URL (copied verbatim from the list) it is based on.\n" +
      "- Prefer recent, specific, verifiable facts (products, funding, news, values) over generic filler.",
    user: `Company: ${company}\nRole the candidate is applying for: ${jobTitle || "(unspecified)"}\n\nPublic search results:\n"""\n${sourcesBlock}\n"""\n\nWrite the summary, talking points, and interview questions.`,
    responseSchema: RESEARCH_SCHEMA,
    maxTokens: 4096,
  });

  // Citation guard: drop any point whose sourceUrl isn't one of the real results.
  const talkingPoints = filterCited(data.talkingPoints, allowedUrls);
  const interviewQuestions = filterCited(data.interviewQuestions, allowedUrls);

  // Only list sources actually cited (plus none if summary stands alone).
  const citedUrls = new Set([
    ...talkingPoints.map((p) => p.sourceUrl),
    ...interviewQuestions.map((p) => p.sourceUrl),
  ]);
  const sources = hits
    .filter((h) => citedUrls.has(h.url))
    .map((h) => ({ title: h.title, url: h.url }));

  return {
    research: {
      company,
      summary: data.summary?.trim() || `Limited public information was found for ${company}.`,
      talkingPoints,
      interviewQuestions,
      sources,
    },
    usage,
  };
}
