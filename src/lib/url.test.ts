// Tests for link clean-up. Run with:  npx tsx src/lib/url.test.ts
import { toUrl } from "./url";

let failed = 0;
let passed = 0;
function assert(name: string, cond: boolean, detail?: string) {
  if (cond) passed++;
  else {
    failed++;
    console.log(`FAIL ${name}${detail ? `: ${detail}` : ""}`);
  }
}
const eq = (name: string, got: string | null, want: string | null) => assert(name, got === want, `got ${got}`);

eq("full link kept", toUrl("https://example.com/jobs/1"), "https://example.com/jobs/1");
eq("adds https", toUrl("linkedin.com/jobs/view/123"), "https://linkedin.com/jobs/view/123");
eq("www without scheme", toUrl("www.bayt.com/en/job/1"), "https://www.bayt.com/en/job/1");
eq("trims spaces", toUrl("   https://a.com/x  "), "https://a.com/x");
eq("angle brackets", toUrl("<https://a.com/x>"), "https://a.com/x");
eq("trailing dot", toUrl("https://a.com/x."), "https://a.com/x");
eq("link inside share text", toUrl("Check out this job at Acme: https://acme.com/careers/42 via LinkedIn"), "https://acme.com/careers/42");
eq("bare link inside text", toUrl("see acme.com/careers/42 please"), "https://acme.com/careers/42");
eq("protocol-relative", toUrl("//acme.com/j"), "https://acme.com/j");
eq("http kept", toUrl("http://acme.com"), "http://acme.com/");
eq("plain words rejected", toUrl("data analyst"), null);
eq("empty rejected", toUrl(""), null);
eq("single word rejected", toUrl("localhost"), null);

console.log(`${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
