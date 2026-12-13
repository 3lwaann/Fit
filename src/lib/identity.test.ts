// Tests for keeping the target job title out of the candidate's identity. Run with:  npx tsx src/lib/identity.test.ts
import { claimableTitles, fixIdentity, identityProblems, unbackedRoleWords } from "./identity";

let failed = 0;
let passed = 0;
function assert(name: string, cond: boolean, detail?: string) {
  if (cond) passed++;
  else {
    failed++;
    console.log(`FAIL ${name}${detail ? `: ${detail}` : ""}`);
  }
}

const resume = `Sara Ali
Business Research and Data Analysis | Business Development Analyst
Manama, Bahrain | sara@example.com

SUMMARY
Business Development Analyst who turns market research into reports.

EXPERIENCE
Business Development Analyst | Acme | Manama | 2024 - Present
- Built market research reports for 5 projects

EDUCATION
BSc Banking and Finance | University of Bahrain | 2023
`;

const tailored = `Sara Ali
Project Buyer Trainee | Business Development Analyst
Manama, Bahrain | sara@example.com

SUMMARY
Project Buyer Trainee who applies market research and financial analysis to support purchasing. With a background in Banking and Finance and hands-on Excel. Keen to help project teams make timely purchasing decisions as a Project Buyer Trainee.

EXPERIENCE
Business Development Analyst | Acme | Manama | 2024 - Present
- Built market research reports for 5 projects
`;

assert("buyer is not backed", unbackedRoleWords("Project Buyer Trainee", resume).join() === "buyer", unbackedRoleWords("Project Buyer Trainee", resume).join());
assert("a held title is fine", unbackedRoleWords("Business Development Analyst", resume).length === 0);
const titles = claimableTitles(resume);
assert("titles come from the resume", titles.includes("Business Development Analyst") && titles.includes("BSc Banking and Finance"), titles.join(" / "));
const probs = identityProblems(resume, tailored, "Project Buyer Trainee", titles);
assert("both problems found", probs.length === 2, probs.join(" || "));
const fixed = fixIdentity(resume, resume, tailored, "Project Buyer Trainee");
assert("titles line fixed", fixed.split("\n")[1] === "Business Development Analyst", fixed.split("\n")[1]);
assert("summary opens with a real title", /SUMMARY\nBusiness Development Analyst who applies market research/.test(fixed), fixed);
assert("goal sentence kept", /as a Project Buyer Trainee\./.test(fixed));
assert("fixed version passes", identityProblems(resume, fixed, "Project Buyer Trainee", titles).length === 0, identityProblems(resume, fixed, "Project Buyer Trainee", titles).join(" || "));
const honest = tailored.replace("Project Buyer Trainee | ", "").replace("Project Buyer Trainee who", "Business Development Analyst who");
assert("an honest one passes", identityProblems(resume, honest, "Project Buyer Trainee", titles).length === 0);

console.log(`${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
