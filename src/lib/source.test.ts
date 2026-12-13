// Tests for finding the job source from a link. Run with:  npx tsx src/lib/source.test.ts
import { canonicalSource, sourceFromUrl } from "./source";

let failed = 0;
let passed = 0;
const eq = (name: string, got: string, want: string) => {
  if (got === want) passed++;
  else {
    failed++;
    console.log(`FAIL ${name}: got "${got}", want "${want}"`);
  }
};

eq("LinkedIn", sourceFromUrl("https://www.linkedin.com/jobs/view/123456789"), "LinkedIn");
eq("LinkedIn country domain", sourceFromUrl("https://ae.linkedin.com/jobs/view/1"), "LinkedIn");
eq("LinkedIn short link", sourceFromUrl("https://lnkd.in/abc"), "LinkedIn");
eq("Indeed", sourceFromUrl("https://bh.indeed.com/viewjob?jk=1"), "Indeed");
eq("Bayt", sourceFromUrl("https://www.bayt.com/en/bahrain/jobs/x"), "Bayt");
eq("Naukrigulf before Naukri", sourceFromUrl("https://www.naukrigulf.com/x"), "Naukrigulf");
eq("Google Jobs", sourceFromUrl("https://www.google.com/search?q=analyst&ibp=htl;jobs"), "Google Jobs");
eq("Google's own careers page", sourceFromUrl("https://www.google.com/about/careers/applications/jobs/results/1"), "Company Careers Website");
eq("company careers page", sourceFromUrl("https://careers.tamara.co/jobs/42"), "Company Careers Website");
eq("company site path", sourceFromUrl("https://www.sc.com/en/careers/job/1"), "Company Careers Website");
eq("Greenhouse is the company's page", sourceFromUrl("https://boards.greenhouse.io/acme/jobs/1"), "Company Careers Website");
eq("Workday is the company's page", sourceFromUrl("https://acme.wd3.myworkdayjobs.com/en-US/careers/job/1"), "Company Careers Website");
eq("not a link", sourceFromUrl("hello"), "");
eq("no dot host", sourceFromUrl("https://localhost/x"), "");
eq("WhatsApp", sourceFromUrl("https://wa.me/97300000000"), "WhatsApp");
eq("old label merged", canonicalSource("Company website"), "Company Careers Website");
eq("careers page merged", canonicalSource("careers page"), "Company Careers Website");
eq("career merged", canonicalSource("Career"), "Company Careers Website");
eq("careers merged", canonicalSource(" Careers "), "Company Careers Website");
eq("careers website merged", canonicalSource("Careers Website"), "Company Careers Website");
eq("company career website merged", canonicalSource("Company career website"), "Company Careers Website");
eq("company's careers merged", canonicalSource("Company's careers page"), "Company Careers Website");
eq("linkedin untouched", canonicalSource("LinkedIn"), "LinkedIn");
eq("email untouched", canonicalSource("Email"), "Email");
eq("linkedin careers merged", canonicalSource("LinkedIn careers"), "LinkedIn");
for (const v of ["Linkedin", "linkedin", "Linked In", "LinkedIn Jobs", "LinkedIn Easy Apply", "linkedin.com", "Via LinkedIn", "LINKEDIN"]) eq(`${v} merged`, canonicalSource(v), "LinkedIn");
eq("indeed variant", canonicalSource("indeed.com"), "Indeed");
eq("referral untouched", canonicalSource("Referral"), "Referral");
eq("other labels kept", canonicalSource(" LinkedIn "), "LinkedIn");

console.log(`${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
