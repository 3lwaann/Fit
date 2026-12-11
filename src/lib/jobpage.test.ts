// Tests for reading job links. Run with:  npm run test:jobpage
import { htmlToText, linkedInJobId, parseGenericJobPage, parseLinkedIn, sourceFromUrl } from "./jobpage";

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

assert("LinkedIn view URL", linkedInJobId("https://www.linkedin.com/jobs/view/4012345678/") === "4012345678");
assert("LinkedIn slug URL", linkedInJobId("https://ae.linkedin.com/jobs/view/data-analyst-at-acme-4012345678?trk=x") === "4012345678");
assert("LinkedIn search URL", linkedInJobId("https://www.linkedin.com/jobs/search/?currentJobId=4012345678&keywords=a") === "4012345678");
assert("not LinkedIn", linkedInJobId("https://acme.com/jobs/4012345678") === null);
assert("source names", sourceFromUrl("https://boards.greenhouse.io/acme/jobs/1") === "Company website" && sourceFromUrl("https://www.indeed.com/viewjob?jk=1") === "Indeed");

const li = parseLinkedIn(
  `<section class="top-card-layout"><h2 class="top-card-layout__title">Data Analyst</h2>
   <span class="topcard__flavor"><a class="topcard__org-name-link">  Acme Corp </a></span>
   <span class="topcard__flavor topcard__flavor--bullet">Dubai, United Arab Emirates</span></section>
   <div class="show-more-less-html__markup"><p>We need an analyst.</p><ul><li>SQL</li><li>Power BI</li></ul></div>`,
  "https://www.linkedin.com/jobs/view/1/",
);
assert("LinkedIn title", li.title === "Data Analyst", li.title);
assert("LinkedIn company", li.company === "Acme Corp", li.company);
assert("LinkedIn location", li.location === "Dubai, United Arab Emirates", li.location);
assert("LinkedIn description keeps bullets", li.description.includes("- SQL") && li.description.includes("We need an analyst."), li.description);

const generic = parseGenericJobPage(
  `<html><head><script type="application/ld+json">${JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebPage" },
      {
        "@type": "JobPosting",
        title: "Marketing Intern",
        description: "<p>Help the team.</p><ul><li>Social media</li></ul>",
        hiringOrganization: { "@type": "Organization", name: "Globex", sameAs: "https://globex.com" },
        jobLocation: { "@type": "Place", address: { addressLocality: "Riyadh", addressCountry: "SA" } },
      },
    ],
  })}</script></head><body>x</body></html>`,
  "https://jobs.lever.co/globex/1",
);
assert("JSON-LD title and company", generic.title === "Marketing Intern" && generic.company === "Globex");
assert("JSON-LD location", generic.location === "Riyadh, SA", generic.location);
assert("JSON-LD company site", generic.companySite === "https://globex.com");
assert("ATS link is company website", generic.source === "Company website");

const fallback = parseGenericJobPage(
  `<html><head><title>Job</title><meta property="og:title" content="Analyst role"><meta property="og:site_name" content="Initech"></head><body><main>${"Duties. ".repeat(40)}</main></body></html>`,
  "https://initech.com/careers/1",
);
assert("meta fallback", fallback.title === "Analyst role" && fallback.company === "Initech" && fallback.description.length > 200);
assert("htmlToText", htmlToText("<p>A</p><ul><li>B</li></ul>") === "A\n- B", JSON.stringify(htmlToText("<p>A</p><ul><li>B</li></ul>")));

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
