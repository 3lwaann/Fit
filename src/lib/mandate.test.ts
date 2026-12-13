// Tests that the operating mandate leads every AI prompt. Run with:  npx tsx src/lib/mandate.test.ts
import { MANDATE, noEmDash, withMandate } from "./mandate";
import { readFileSync } from "fs";

let failed = 0;
let passed = 0;
function check(name: string, ok: boolean) {
  if (ok) passed++;
  else {
    failed++;
    console.error("FAIL:", name);
  }
}

check("mandate starts the prompt", withMandate("cv", "TASK").startsWith(MANDATE));
check("task follows the mandate", withMandate("analysis", "TASK").endsWith("TASK"));
check("mandate keeps key rules", /Zero Fabrication/.test(MANDATE) && /\[GAP\]/.test(MANDATE) && /PRE-OUTPUT SELF-CHECK/.test(MANDATE));
for (const [file, n] of [["src/lib/generate.ts", 3], ["src/lib/pipeline.ts", 1]] as const) {
  const count = (readFileSync(file, "utf8").match(/withMandate\("/g) || []).length;
  check(`${file} uses the mandate ${n} times`, count === n);
}
check("em dash becomes comma", noEmDash("Led the team — and shipped") === "Led the team, and shipped");
check("date range keeps hyphen", noEmDash("2021 — Present") === "2021 - Present");
check("no em dash left", !noEmDash("a—b — c").includes("—"));

console.log(`mandate: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
