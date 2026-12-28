// Tests for the web lookup of a person's job. All people are made up, and nothing goes online.
import { findPerson, readReply, sameName } from "./personFind";
import { RATE_LIMIT_MESSAGE, type SearchReply } from "./llm";

let failed = 0;
let passed = 0;
function eq(name: string, got: unknown, want: unknown) {
  if (JSON.stringify(got) === JSON.stringify(want)) passed++;
  else {
    failed++;
    console.log(`FAIL ${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
  }
}
const src = [{ title: "acme.com", uri: "https://acme.com/team" }];
const good = { found: true, name: "Dana Li", role: "Talent Partner", company: "Acme", exact_link: true };
const reply = (d: object | string, sources = src): SearchReply => ({ text: typeof d === "string" ? d : JSON.stringify(d), sources, suggestions: "" });
const brief = (r: SearchReply, name = "Dana Li") => {
  const p = readReply(r, name);
  return p.status === "found" ? [p.role, p.company, p.exact] : p.status;
};

eq("same name", [sameName("Dana Li", "Dana M. Li"), sameName("José Ruiz", "jose ruiz"), sameName("Danali", "Dana Li")], [true, true, true]);
eq("different name", [sameName("Dana Li", "Dana Smith"), sameName("Dana", "Dana Smith"), sameName("Dana Li", "")], [false, false, false]);
eq("good reply", brief(reply(good)), ["Talent Partner", "Acme", true]);
eq("reply in a code block", brief(reply("```json\n" + JSON.stringify(good) + "\n```")), ["Talent Partner", "Acme", true]);
eq("no search behind it is dropped", brief(reply(good, [])), "none");
eq("someone else is dropped", brief(reply({ ...good, name: "Dana Smith" })), "none");
eq("unsure is dropped", brief(reply({ ...good, found: false })), "none");
eq("empty answers are dropped", brief(reply({ ...good, role: "Unknown", company: "N/A" })), "none");
eq("not JSON", brief(reply("I could not find them.")), "none");
eq("name match only is marked", brief(reply({ ...good, exact_link: false })), ["Talent Partner", "Acme", false]);

(async () => {
  let asked = "";
  const ask = async (o: { user: string }) => ((asked = o.user), reply(good));
  eq("link is cleaned and named", [(await findPerson("https://bh.linkedin.com/in/dana-li-7a3?x=1", "", ask)).status, asked.includes("https://www.linkedin.com/in/dana-li-7a3/"), asked.includes("Name: Dana Li")], ["found", true, true]);
  asked = "";
  eq("not a profile never searches", [(await findPerson("https://example.com/x", "Dana Li", ask)).status, asked], ["none", ""]);
  eq("over the limit is off", await findPerson("linkedin.com/in/dana-li", "", async () => { throw new Error(RATE_LIMIT_MESSAGE); }), { status: "off" });
  console.log(`${passed} passed, ${failed} failed`);
  if (failed) process.exit(1);
})();
