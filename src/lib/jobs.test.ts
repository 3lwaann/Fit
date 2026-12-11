// Tests for the Adzuna result normalizer. Run with:  npm run test:jobs
import { normalizeAdzuna, configuredCountry, isSupportedCountry } from "./jobs";

let passed = 0;
let failed = 0;
function assert(name: string, cond: boolean, detail?: string) {
  if (cond) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

const payload = {
  results: [
    {
      id: "123",
      title: "Senior <b>Data</b> Analyst",
      description: "Work with <strong>SQL</strong> and Python.",
      redirect_url: "https://adzuna/job/123",
      created: "2026-01-01T00:00:00Z",
      salary_min: 50000,
      salary_max: 60000,
      company: { display_name: "Acme Corp" },
      location: { display_name: "London, UK" },
    },
    { redirect_url: "https://adzuna/job/no-id", title: "Analyst" }, // no id → use url
    { title: "junk with no url or id" }, // dropped
  ],
};

{
  const jobs = normalizeAdzuna(payload);
  assert("drops entries without id/url", jobs.length === 2);
  assert("strips HTML from title", jobs[0].title === "Senior Data Analyst", jobs[0].title);
  assert("strips HTML from description", jobs[0].description === "Work with SQL and Python.");
  assert("formats salary range", jobs[0].salary === "50,000–60,000", jobs[0].salary ?? "null");
  assert("maps company + location", jobs[0].company === "Acme Corp" && jobs[0].location === "London, UK");
  assert("falls back to url for id", jobs[1].id === "https://adzuna/job/no-id");
  assert("missing salary → null", jobs[1].salary === null);
}

{
  assert("empty payload → []", normalizeAdzuna({}).length === 0);
}

{
  const single = normalizeAdzuna({ results: [{ id: "1", redirect_url: "u", salary_min: 40000 }] });
  assert("single salary value (no range)", single[0].salary === "40,000", single[0].salary ?? "null");
}

{
  // Unsupported markets are detected (no silent fallback).
  assert("Bahrain (bh) is unsupported", !isSupportedCountry("bh"));
  assert("unknown code (zz) is unsupported", !isSupportedCountry("zz"));
  assert("us is supported", isSupportedCountry("us"));
  assert("gb is supported", isSupportedCountry("gb"));

  const prev = process.env.ADZUNA_COUNTRY;
  process.env.ADZUNA_COUNTRY = "US";
  assert("configuredCountry lowercases the env value", configuredCountry() === "us");
  delete process.env.ADZUNA_COUNTRY;
  assert("configuredCountry defaults to gb", configuredCountry() === "gb");
  if (prev !== undefined) process.env.ADZUNA_COUNTRY = prev;
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
