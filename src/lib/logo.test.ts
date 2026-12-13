// Tests for logo guesses by country. Run with:  npx tsx src/lib/logo.test.ts
import { countryFrom, domainCandidates, logoKey } from "./logo";

let failed = 0;
let passed = 0;
function eq(name: string, got: unknown, want: unknown) {
  if (JSON.stringify(got) === JSON.stringify(want)) passed++;
  else {
    failed++;
    console.log(`FAIL ${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
  }
}

eq("bahrain from city", countryFrom("Seef, Manama")?.name, "Bahrain");
eq("bahrain word", countryFrom("Bahrain")?.name, "Bahrain");
eq("saudi", countryFrom("Riyadh, KSA")?.name, "Saudi Arabia");
eq("unknown", countryFrom("Berlin"), null);
eq("empty", countryFrom(""), null);
eq("bahrain sites first", domainCandidates("KFH", "", "Bahrain"), ["kfh.com.bh", "kfh.bh", "kfh.com"]);
eq("no country", domainCandidates("Reso", "", ""), ["reso.com"]);
eq("own link first", domainCandidates("Reso", "https://careers.reso.bh/jobs/1", "Bahrain"), ["reso.bh", "reso.com.bh", "reso.com"]);
eq("key versioned", logoKey("Reso W.L.L."), "v2:reso");

console.log(`${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
