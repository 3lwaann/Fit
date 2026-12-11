// ─── Web search provider (Tavily or Brave) ───────────────────────────────────
// Legitimate search APIs only. Provider + key come from env. Free tiers are fine.
//   SEARCH_PROVIDER = "tavily" | "brave"
//   TAVILY_API_KEY / BRAVE_API_KEY

export interface SearchHit {
  title: string;
  url: string;
  /** Snippet / description returned by the provider. */
  content: string;
}

function provider(): "tavily" | "brave" {
  const p = (process.env.SEARCH_PROVIDER || "tavily").toLowerCase();
  return p === "brave" ? "brave" : "tavily";
}

/** Throws a clean, actionable error when search isn't configured. */
export function assertSearchConfigured(): void {
  const p = provider();
  if (p === "tavily" && !process.env.TAVILY_API_KEY) {
    throw new Error(
      "Company research needs a web-search key. Set SEARCH_PROVIDER=tavily and TAVILY_API_KEY in .env.local (free tier at tavily.com).",
    );
  }
  if (p === "brave" && !process.env.BRAVE_API_KEY) {
    throw new Error(
      "Company research needs a web-search key. Set SEARCH_PROVIDER=brave and BRAVE_API_KEY in .env.local (free tier at brave.com/search/api).",
    );
  }
}

export async function webSearch(query: string, maxResults = 5): Promise<SearchHit[]> {
  return provider() === "brave" ? braveSearch(query, maxResults) : tavilySearch(query, maxResults);
}

async function tavilySearch(query: string, maxResults: number): Promise<SearchHit[]> {
  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: process.env.TAVILY_API_KEY,
      query,
      search_depth: "basic",
      max_results: maxResults,
      include_answer: false,
    }),
  });
  if (!res.ok) {
    throw new Error(`Tavily search failed (${res.status}). Check SEARCH_PROVIDER / TAVILY_API_KEY.`);
  }
  const data = (await res.json()) as { results?: { title?: string; url?: string; content?: string }[] };
  return (data.results ?? [])
    .filter((r) => r.url)
    .map((r) => ({ title: r.title ?? r.url ?? "", url: r.url!, content: r.content ?? "" }));
}

async function braveSearch(query: string, maxResults: number): Promise<SearchHit[]> {
  const url = new URL("https://api.search.brave.com/res/v1/web/search");
  url.searchParams.set("q", query);
  url.searchParams.set("count", String(maxResults));
  const res = await fetch(url, {
    headers: {
      Accept: "application/json",
      "X-Subscription-Token": process.env.BRAVE_API_KEY ?? "",
    },
  });
  if (!res.ok) {
    throw new Error(`Brave search failed (${res.status}). Check SEARCH_PROVIDER / BRAVE_API_KEY.`);
  }
  const data = (await res.json()) as {
    web?: { results?: { title?: string; url?: string; description?: string }[] };
  };
  return (data.web?.results ?? [])
    .filter((r) => r.url)
    .map((r) => ({ title: r.title ?? r.url ?? "", url: r.url!, content: r.description ?? "" }));
}
