# FitCheck — Resume–Job Fit Analyzer

A **single-user** web app that analyzes how well your resume matches a job
description, produces a **defensible, evidence-cited fit score**, and helps you tailor your
materials **honestly** — it never invents skills or experience you don't have.

> **Status:** All three phases complete — Phase 1 (core analysis), Phase 2 (company research),
> Phase 3 (job discovery).

## Quick start

Requires **Node.js 18+** (tested on Node 22).

```bash
git clone https://github.com/3lwaann/Fit.git
cd Fit
npm install
cp .env.example .env.local      # then add your key (see below)
npm run dev                     # open http://localhost:3000
```

**Minimum `.env.local` to run.** The core analyzer only needs a free Google Gemini key:

```ini
# Required — get a free key at https://aistudio.google.com/apikey
GEMINI_API_KEY=your_gemini_key_here

# Optional (default shown)
GEMINI_MODEL=gemini-3.5-flash-lite
```

That's all the core app needs. The **"Research company"** and **"Find jobs"** features each need
their own free key — see [Environment variables](#environment-variables) below. The full list of
keys (with comments) is in [`.env.example`](./.env.example).

> **Note on the Gemini free tier:** an analysis is a single request, but the free tier has a
> per-minute *and* per-day cap. If you hit the daily cap the app says so clearly (it resets at
> midnight US Pacific). For heavier use, switch `GEMINI_MODEL` to a higher-limit model or add billing.

## Deploy to Vercel

1. Push this repo to GitHub.
2. In Vercel, click **Add New → Project** and import the repo. Vercel detects Next.js; keep the defaults.
3. Under **Environment Variables**, add `GEMINI_API_KEY` (plus any optional keys below).
4. Click **Deploy**.

No database is needed. Your resume, persona and analyses are saved in your browser
(`localStorage`), so they stay on the device and browser you use. Clearing site data deletes them.

## Company research (Phase 2)

The **"Research company"** action on an analysis uses a legitimate web-search API (Tavily or Brave —
set `SEARCH_PROVIDER` + the matching key in `.env.local`) to gather public info, then produces a
short **summary**, **talking points**, and **interview questions** — each with a **cited source URL**.
Points that cite a URL not actually returned by the search are dropped in code, so nothing
unverified is presented as fact. Results are saved per analysis and shown when you reopen it.

## Job discovery (Phase 3)

The **"Find jobs"** screen searches the **Adzuna** job board (a legitimate API with a free tier —
keys in `.env.local`) using your persona's target titles, a location, and an optional salary floor.
Listing jobs is free; **analyzing a posting is the only step that spends a Gemini request**, and it
stays opt-in per job — click "Analyze fit" on the ones you care about, then sort by fit. It does
**not** scrape LinkedIn or any site whose ToS prohibits automated access — for those, paste the URL
or text into the Analyze screen.

## What it does (Phase 1)

1. **Profile (CV)** — upload a PDF/DOCX (parsed to editable text) or paste your resume. Saved
   in your browser and reused for every analysis.
2. **Persona** — optional free-text about the roles you want, how you work, target titles, and
   constraints. Used as context only — aspirations are never treated as experience.
3. **Analyze** — paste a job description (or fetch from a URL) and get:
   - **Current fit**, a **realistic ceiling** (the best fit a perfect rewrite could reach), and a
     separate **must-have coverage** metric.
   - A plain-English **apply verdict** ("Strong fit — apply", "Worth a shot", "Stretch — only if
     pivoting", or "A rewrite won't close this") with reasoning — based on *what* is missing, not
     the raw number. It's guidance, never a hard "don't apply".
   - **Actionable suggestions first** — evidence-anchored edits that re-surface things already in
     your resume — followed by a single grouped list of gaps that genuinely **need real new
     experience** (never fabricated).
   - Subjective personality traits ("energetic", "passion for…") are shown in an **"assessed at
     interview"** bucket and excluded from scoring — a CV can't prove them.
   - A collapsible **matches table** where every match cites the exact resume line that supports it.
4. **Tailored rewrite** + **cover letter** — grounded only in your real evidence, shown
   original-vs-proposed. The rewrite **edits in place** (reword/reorder/re-emphasize only) and is
   checked by a guard that **fails and refuses to save** any rewrite that invents a title, employer,
   entry, or date range not in your original, merges separate items into one span, or changes an
   item's section (e.g. promoting a project into an employment "Experience" entry). Nothing
   overwrites your master resume automatically.
5. **Dashboard** — revisit, compare, or dismiss past analyses.

### Consolidation in practice

The extractor consolidates and classifies instead of atomizing. On a typical FMCG field-role JD it
yields ~14 requirements (not 39): an "X, Y, or Z" line stays one requirement, a bullet of related
duties stays one requirement, only explicit hard prerequisites are `must_have`, and personality
traits are excluded from scoring. Verify against your own key:

```bash
npm run check:extract   # runs extraction on a sample JD, prints the count, asserts 8–15
```

## How the score works (and why it's reproducible)

The fit number is **computed in code from an explicit rubric — never asked of the LLM**:

- The LLM (Google Gemini, structured JSON output via `responseSchema`) extracts a **consolidated**
  requirement list (one sentence/bullet = one requirement; "X, Y, or Z" stays a single OR
  requirement) and, separately, judges each one as `strong` / `partial` / `none` **with a cited
  resume quote**.
- **Classification:** `must_have` is reserved for explicit hard prerequisites (required years,
  degrees, named mandatory skills, explicitly-required industry experience). Day-to-day
  responsibilities and nice-to-haves are `preferred` (lighter weight) and judged on
  transferable/adjacent evidence, so a career pivot isn't penalized as if every future duty were a
  prerequisite. Subjective traits are excluded from scoring entirely.
- A match with no citable evidence is forced to `none` (enforced in both prompt and code).
- **Hallucination guardrail:** after matching, every cited quote is checked against the actual
  resume/persona text (exact or close fuzzy match). Quotes that aren't really there are stripped,
  and a match whose evidence was entirely fabricated is forced to `none` — so an invented quote
  can never raise the score.
- Weights: must-have = 3, preferred = 1. Verdict scores: strong = 1.0, partial = 0.5, none = 0.
- `fit = Σ(weight × score) / Σ(weight) × 100`, rounded.
- `must-have coverage = % of must-haves that are strong or partial`, shown separately because a
  high overall score can hide a missing must-have.
- **Realistic ceiling** = the same rubric re-run on a copy where every closeable gap (a `partial` —
  adjacent evidence you have but haven't surfaced) is bumped to `strong`, while genuine no-evidence
  gaps stay at zero. It answers "even if I rewrite, is it worth it?". The **verdict** then keys off
  whether the *uncloseable* must-haves are central to the role — not the raw number.
- The extract + match steps run at **temperature 0** (with thinking disabled on Gemini 2.x) so the same JD gives
  the same score (±a small margin).

Run the unit tests (114 tests across scoring/verdict, evidence + rewrite guards, retry policy,
dedup, research citations, and the jobs normalizer):

```bash
npm test              # everything
npm run test:scoring  # rubric, evidence guardrail, ceiling, verdict
npm run test:rewrite  # rewrite guard: invented title/date/entry, project→experience
npm run test:llm      # retry policy: 503 backoff, 429 RPM-wait vs RPD fail-fast
```

## Environment variables

Set these in `.env.local` (see [`.env.example`](./.env.example) for the annotated version). Only
`GEMINI_API_KEY` is required; the rest enable optional features and can be left blank.

| Variable | Purpose | Default |
| --- | --- | --- |
| `GEMINI_API_KEY` | **Required.** Google Gemini key — free tier at [aistudio.google.com/apikey](https://aistudio.google.com/apikey) | — |
| `GEMINI_MODEL` | Model for analysis | `gemini-3.5-flash-lite` |
| `GEMINI_TEMPERATURE` | Temp for rewrite/cover letter (≤ 0.2; extract+match always 0) | `0` |
| `SEARCH_PROVIDER` | Company research provider: `tavily` or `brave` | `tavily` |
| `TAVILY_API_KEY` / `BRAVE_API_KEY` | Key for the chosen search provider (free tiers) — Phase 2 only | — |
| `ADZUNA_APP_ID` / `ADZUNA_APP_KEY` | Adzuna job-board keys — free at [developer.adzuna.com](https://developer.adzuna.com) — Phase 3 only | — |
| `ADZUNA_COUNTRY` | Adzuna market (`gb`, `us`, `de`, …) | `gb` |

## Data privacy

- Your resume, persona, and analyses are saved in your **browser** (`localStorage`). The server
  stores nothing.
- Your data leaves the browser only when you run an analysis, rewrite, cover letter, or research.
  The server passes it to the Google Gemini API and does not keep it.
- No credentials for third-party sites are stored or transmitted.

## Cost

Runs on the **Gemini free tier — no cost**. An analysis is **one** Gemini request (extraction,
matching, and suggestions in a single combined call); the app shows the token count after each run.
Re-opening a saved analysis does **not** re-call the API; rewrite, cover letter, and company research
are separate on-demand requests; job *listing* uses Adzuna (not Gemini). Free-tier rate limits apply
— a per-minute limit auto-waits and retries, while the per-day cap shows a clear "resets at midnight
Pacific" message.

## Tech stack

Next.js (App Router) + TypeScript · browser `localStorage` · Tailwind CSS ·
`@google/genai` (Gemini, structured JSON via `responseSchema`) · `pdf-parse` / `mammoth` /
`cheerio` for parsing.

## Honesty principles (built in, not optional)

1. **Never fabricate.** Rewrites only re-surface/re-phrase evidence that already exists.
2. **Cite evidence.** No citation ⇒ not a match.
3. **Deterministic scoring** from a rubric, in code.
4. **Inform, don't gatekeep.** It shows your honest standing; you decide whether to apply.
5. **Private.** See above.

## Out of scope (by design)

- No auto-apply / bulk ATS submission (brittle, requires storing credentials, harms your
  candidacy as spam). FitCheck prepares tailored materials; you submit manually.
- No LinkedIn scraping or any ToS-violating data collection.
- No storing/transmitting third-party site credentials.

## License

[MIT](./LICENSE) — free to use, modify, and share.
