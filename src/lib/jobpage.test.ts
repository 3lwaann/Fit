// Tests for reading job links. Run with:  npm run test:jobpage
import { apiRouteFor, companyFromHost, htmlToText, linkedInJobId, normalizeIndeed, parseGenericJobPage, parseLinkedIn, sourceFromUrl } from "./jobpage";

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
assert("source names", sourceFromUrl("https://boards.greenhouse.io/acme/jobs/1") === "Company Careers Website" && sourceFromUrl("https://www.indeed.com/viewjob?jk=1") === "Indeed");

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
assert("ATS link is company website", generic.source === "Company Careers Website");

const fallback = parseGenericJobPage(
  `<html><head><title>Job</title><meta property="og:title" content="Analyst role"><meta property="og:site_name" content="Initech"></head><body><main>${"Duties. ".repeat(40)}</main></body></html>`,
  "https://initech.com/careers/1",
);
assert("meta fallback", fallback.title === "Analyst role" && fallback.company === "Initech" && fallback.description.length > 200);
assert("htmlToText", htmlToText("<p>A</p><ul><li>B</li></ul>") === "A\n- B", JSON.stringify(htmlToText("<p>A</p><ul><li>B</li></ul>")));

// Any site: hiring systems with JSON APIs
assert("Greenhouse API", apiRouteFor("https://job-boards.greenhouse.io/acme/jobs/4567")?.api === "https://boards-api.greenhouse.io/v1/boards/acme/jobs/4567");
assert("Lever API", apiRouteFor("https://jobs.lever.co/acme/abc-123")?.api === "https://api.lever.co/v0/postings/acme/abc-123");
assert("SmartRecruiters API", apiRouteFor("https://jobs.smartrecruiters.com/Acme/744000012345-data-analyst")?.api === "https://api.smartrecruiters.com/v1/companies/Acme/postings/744000012345");
assert("Workday API", apiRouteFor("https://acme.wd3.myworkdayjobs.com/en-US/Careers/job/Dubai/Data-Analyst_R123")?.api === "https://acme.wd3.myworkdayjobs.com/wday/cxs/acme/Careers/job/Dubai/Data-Analyst_R123");
assert("Workable API", apiRouteFor("https://apply.workable.com/acme/j/ABC123/")?.api === "https://apply.workable.com/api/v2/accounts/acme/jobs/ABC123");
assert("plain site has no API", apiRouteFor("https://acme.com/careers/1") === null);
const gh = apiRouteFor("https://boards.greenhouse.io/acme/jobs/1")!.parse({ title: "Analyst", company_name: "Acme", location: { name: "Dubai" }, content: "&lt;p&gt;Do things&lt;/p&gt;" });
assert("Greenhouse parse", gh.title === "Analyst" && gh.location === "Dubai" && gh.description === "Do things", JSON.stringify(gh));
assert("Indeed link cleaned", normalizeIndeed("https://ae.indeed.com/jobs?q=data&vjk=abc123") === "https://ae.indeed.com/viewjob?jk=abc123");
assert("company from host", companyFromHost("https://careers.initech.com/jobs/1") === "Initech" && companyFromHost("https://www.indeed.com/viewjob?jk=1") === "");
const indeed = parseGenericJobPage(
  `<html><head><title>Data Analyst - Dubai - Indeed.com</title></head><body><nav>Menu</nav><h1>Data Analyst</h1><div class="sidebar">Similar jobs</div><div id="jobDescriptionText"><p>${"Analyse sales data. ".repeat(20)}</p><ul><li>SQL</li></ul></div></body></html>`,
  "https://ae.indeed.com/viewjob?jk=1",
);
assert("Indeed page text", indeed.title === "Data Analyst" && indeed.description.includes("- SQL") && !indeed.description.includes("Menu"), indeed.title);

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
