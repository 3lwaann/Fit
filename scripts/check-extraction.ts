// Live regression check: run the FULL single-call analysis (extraction + matching
// + suggestions) against a sample FMCG JD + resume, and print the consolidated
// requirement count, classification, and computed scores. Needs a real key.
//   GEMINI_API_KEY in .env.local (or the environment), then:  npm run check:extract
import fs from "node:fs";
import path from "node:path";

// Load .env.local manually (this is a standalone script, not the Next runtime).
function loadEnvLocal() {
  const p = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(p)) return;
  for (const line of fs.readFileSync(p, "utf-8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq === -1) continue;
    const k = t.slice(0, eq).trim();
    const v = t.slice(eq + 1).trim();
    if (!process.env[k]) process.env[k] = v;
  }
}
loadEnvLocal();

// A normal FMCG trade-marketing field JD, shaped like the one this tool struggled with.
const SAMPLE_JD = `Trade Marketing Field Representative

About the role:
- Experience in FMCG, retail marketing, trade marketing, or brand activations is required.
- Manage POS materials, displays, gondolas, sampling activities and promotional setups across stores.
- Coordinate and execute in-store promotions and brand activations.
- Build and maintain strong relationships with store managers and retail partners.
- Prepare reports on store performance, stock levels, and competitor activity.
- Minimum 2 years of experience in a field-based commercial role.
- Bachelor's degree in Marketing, Business or a related field is required.
- Computer literate (Excel, PowerPoint).
- A valid driving license is preferred.

We're looking for someone who is energetic, practical, a creative thinker, works well under pressure, and has a genuine passion for growing brands.`;

// A quantitative/tech candidate pivoting into FMCG field marketing (low-but-honest fit).
const SAMPLE_RESUME = `Alex Carter — Data Analyst
Experience
Data Analyst, FinTech Co (2021–2024)
- Built Python/SQL pipelines and Tableau dashboards for leadership
- Prepared monthly performance and competitor-activity reports
- Coordinated with 3 store-facing partners on a retail analytics rollout
Education
BSc Computer Science
Skills
Python, SQL, Tableau, Excel, PowerPoint`;

async function main() {
  if (!process.env.GEMINI_API_KEY) {
    console.error(
      "GEMINI_API_KEY is not set. Add it to .env.local (or export it) and re-run `npm run check:extract`.",
    );
    process.exit(2);
  }

  const { runAnalysis } = await import("../src/lib/pipeline");
  const { report, usage } = await runAnalysis(SAMPLE_JD, SAMPLE_RESUME, null);
  const reqs = report.requirements;
  const traits = report.subjectiveTraits;

  console.log(`\nExtracted ${reqs.length} scored requirements + ${traits.length} subjective traits (target 8–15 total):\n`);
  reqs.forEach((r, i) => {
    console.log(`  ${String(i + 1).padStart(2)}. [${r.type}] ${r.text}`);
  });
  if (traits.length) console.log(`  subjective (excluded): ${traits.join("; ")}`);

  const must = reqs.filter((r) => r.type === "must_have").length;
  const total = reqs.length + traits.length;
  console.log(
    `\nmust_have (scored): ${must} | preferred: ${reqs.length - must} | subjective (excluded): ${traits.length}`,
  );
  console.log(`\nFit: ${report.score.fit} | Ceiling: ${report.ceiling.fit} | Must-have coverage: ${report.score.mustHaveCoverage}%`);
  console.log(`Verdict: ${report.verdict.headline}`);
  console.log(`ONE Gemini call · tokens: ${usage.totalTokens} (free tier)`);

  const ok = total >= 8 && total <= 15;
  console.log(`\n${ok ? "✓ PASS" : "✗ CHECK"}: total ${total} is ${ok ? "within" : "OUTSIDE"} 8–15.`);
  process.exit(ok ? 0 : 1);
}

main().catch((e) => {
  console.error("Error:", e.message);
  process.exit(1);
});
