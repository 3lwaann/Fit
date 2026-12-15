// Tests for logo guesses by country. Run with:  npx tsx src/lib/logo.test.ts
import { cleanName, countryFrom, domainCandidates, logoKey, nameVariants, similarName } from "./logo";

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
eq("key versioned", logoKey("Reso W.L.L."), "v3:reso");
eq("key ignores a note in brackets", logoKey("Savills (Bahrain)"), logoKey("Savills"));

// Typos, spacing and extra words still count as the same company.
eq("typo", similarName("Standard Charted", "Standard Chartered"), true);
eq("typo with suffix", similarName("Standard Charted", "Standard Chartered Bank"), true);
eq("joined words", similarName("HungerStation", "Hunger Station"), true);
eq("same after suffix", similarName("Reso W.L.L.", "Reso"), true);
eq("extra word", similarName("Savills", "Savills Bahrain"), true);
eq("different company", similarName("Tamara", "Tabby"), false);
eq("similar start, other company", similarName("Tamara", "Tamarind Hotels"), false);
eq("short names exact", similarName("KFH", "KPH"), false);
eq("one letter off, short word", similarName("Acme", "Acne"), false);
eq("empty", similarName("", "Acme"), false);

eq("clean brackets", cleanName("Savills (Bahrain)"), "Savills");
eq("clean dash", cleanName("Acme - Dubai"), "Acme");
eq("clean comma", cleanName("Standard Chartered, Bahrain"), "Standard Chartered");
eq("keep hyphen in name", cleanName("Rolls-Royce"), "Rolls-Royce");
eq("variants split camel case", nameVariants("HungerStation"), ["HungerStation", "Hunger Station"]);
eq("variants plain", nameVariants("Binance"), ["Binance"]);
eq("domains use clean name", domainCandidates("Savills (Bahrain)", "", ""), ["savills.com"]);

console.log(`${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
