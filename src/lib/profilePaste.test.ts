// Tests for reading a copied LinkedIn profile. All people are made up.
import { findProfileUrl, fitsSlug, readProfile, splitHeadline } from "./profilePaste";

let failed = 0;
let passed = 0;
function eq(name: string, got: unknown, want: unknown) {
  if (JSON.stringify(got) === JSON.stringify(want)) passed++;
  else {
    failed++;
    console.log(`FAIL ${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
  }
}
const brief = (t: string, h = "") => {
  const p = readProfile(t, h);
  return p && [p.person, p.headline, p.company];
};

const TOP = `Dana Li
Dana Li
 She/Her
· 2nd
Talent Partner at Acme Bank | Hiring in fintech
Acme Bank
Acme Bank
University of Leeds
Manama, Bahrain · Contact info
500+ connections
Message
Follow`;
eq("top of the profile", brief(TOP), ["Dana Li", "Talent Partner", "Acme Bank"]);
eq("whole page, with the menu on top", brief(`Skip to main content
Home
My Network
Jobs
Messaging
3
3 new notifications
Notifications
Me
For Business
${TOP}
About
I like people.
Experience
Senior Talent Partner
Senior Talent Partner
Acme Bank · Full-time
Acme Bank · Full-time
Jan 2024 - Present · 3 yrs
Manama, Bahrain
Education
University of Leeds`), ["Dana Li", "Senior Talent Partner", "Acme Bank"]);
eq("several roles at one company", brief(`Omar Khan
· 1st
Building teams
Doha, Qatar · Contact info
Experience
Globex
Full-time · 5 yrs 2 mos
Head of People
Mar 2023 - Present · 3 yrs`), ["Omar Khan", "Head of People", "Globex"]);
eq("an old job is not the current one", brief(`Omar Khan
· 1st
Career break
Doha, Qatar · Contact info
Experience
Recruiter
Globex · Full-time
Mar 2020 - Mar 2023 · 3 yrs`), ["Omar Khan", "Career break", ""]);
eq("company under the headline", brief("Sara Ali\n· 3rd+\nHR Specialist\nInitech · Bahrain Polytechnic\nManama, Bahrain · Contact info"), ["Sara Ali", "HR Specialist", "Initech"]);
eq("a school or a place is not a company", brief("Sara Ali\n· 3rd+\nHR Specialist\nBahrain Polytechnic\nManama, Bahrain · Contact info"), ["Sara Ali", "HR Specialist", ""]);
eq("one-word and Arabic names", [brief("Madonna\n· 2nd\nSinger at Pop Co\nLondon"), brief("سارة علي\n· 2nd\nHR Manager @ Gulf Co\nManama")], [["Madonna", "Singer", "Pop Co"], ["سارة علي", "HR Manager", "Gulf Co"]]);
eq("letters after the name go", brief("Dana Li, MBA, CIPD 🌟 · 2nd\nRecruiter at Acme")![0], "Dana Li");
eq("page title", brief("Dana Li - Talent Partner - Acme Bank | LinkedIn"), ["Dana Li", "Talent Partner", "Acme Bank"]);
eq("own link comes along, not someone else's", readProfile(TOP, '<a href="https://www.linkedin.com/in/omar-khan/">x</a><a href="https://www.linkedin.com/in/dana-li-7a3/overlay/photo">x</a>')!.profile_url, "https://www.linkedin.com/in/dana-li-7a3/");
eq("only someone else's link is ignored", readProfile(TOP, '<a href="https://www.linkedin.com/in/omar-khan/">x</a>')!.profile_url, "");
eq("not a profile", [brief("https://www.linkedin.com/in/dana-li/"), brief("Hello"), brief("")], [null, null, null]);
eq("ordinary text is left alone", [brief("just some\nrandom words 12"), brief("Hi Dana\nThanks for connecting\nHope you are well")], [null, null]);
eq("name and headline alone", brief("Sara Ali\nHR Specialist at Initech"), ["Sara Ali", "HR Specialist", "Initech"]);
// A page without "2nd" by the name, your own name on top, and other people in the sidebar.
const BUSY = `Test User
Home
My Network
Ali Ezbayel
Ali Ezbayel
Product Manager at Globex
Globex
Riyadh, Saudi Arabia
Contact info
500+ connections
Message
Experience
Senior Product Manager
Globex · Full-time
Jan 2024 - Present · 3 yrs
More profiles for you
Omar Khan
· 3rd+
Business Analyst at Initech
Connect`;
eq("sidebar people are not the profile", brief(BUSY), ["Ali Ezbayel", "Senior Product Manager", "Globex"]);
eq("the link on the form points to the name", readProfile(BUSY.replace("Ali Ezbayel\n", ""), "", "https://www.linkedin.com/in/ali-ezbayel/")!.person, "Ali Ezbayel");
const own = readProfile(BUSY, '<a href="https://www.linkedin.com/in/omar-khan/">x</a><a href="/in/ali-ezbayel/overlay/contact-info/">x</a>', "https://www.linkedin.com/in/omar-khan/")!;
eq("the page's own link beats an old one on the form", [own.person, own.profile_url], ["Ali Ezbayel", "https://www.linkedin.com/in/ali-ezbayel/"]);
eq("names and links", [fitsSlug("Ali M. Ezbayel", "ali-ezbayel-7a3"), fitsSlug("Ali Ezbayel", "aliezbayel"), fitsSlug("Ahmad Ali", "ali-ezbayel"), fitsSlug("Ali", "ali-ezbayel")], [true, true, false, false]);
eq("link is cleaned", findProfileUrl("https://bh.linkedin.com/in/dana-li?utm_source=share"), "https://www.linkedin.com/in/dana-li/");
eq("headlines", ["Recruiter @Acme", "Data Analyst | SQL", "Head of Talent, MENA at Acme, Inc.", "Creating great teams"].map((h) => Object.values(splitHeadline(h))), [["Recruiter", "Acme"], ["Data Analyst", ""], ["Head of Talent, MENA", "Acme, Inc"], ["Creating great teams", ""]]);

console.log(`${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
