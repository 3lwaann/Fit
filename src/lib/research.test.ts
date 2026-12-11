// Tests for the company-research citation guard. Run with:  npm run test:research
import { filterCited } from "./research";
import type { CitedPoint } from "./types";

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

const allowed = new Set(["https://a.com/x", "https://b.com/y"]);
const p = (text: string, sourceUrl: string): CitedPoint => ({ text, sourceUrl });

{
  const kept = filterCited([p("Real point", "https://a.com/x")], allowed);
  assert("keeps a point citing a real source", kept.length === 1);
}
{
  const kept = filterCited([p("Hallucinated cite", "https://evil.example/made-up")], allowed);
  assert("drops a point citing an unknown URL", kept.length === 0);
}
{
  const kept = filterCited([p("   ", "https://a.com/x")], allowed);
  assert("drops a point with empty text", kept.length === 0);
}
{
  const mixed = filterCited(
    [p("good", "https://b.com/y"), p("bad", "https://nope.com"), p("", "https://a.com/x")],
    allowed,
  );
  assert("keeps only valid points from a mixed list", mixed.length === 1 && mixed[0].text === "good");
}
{
  assert("handles null/undefined input", filterCited(undefined as unknown as CitedPoint[], allowed).length === 0);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
