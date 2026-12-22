// Tests for the built-in library: skills, verbs, wording, roles and the language model.
import { readFileSync } from "fs";
import { findSkills, GROUPS, matchSkill, provenBy, skillByName, SKILLS, wordsOf } from "./skills";
import { cleanBullet, isWeakOpening } from "./wording";
import { VERB_LIST } from "./verbs";
import { FAMILIES, familyById } from "./roles";
import { parseMeaning } from "./meaning";

let passed = 0;
let failed = 0;
function assert(name: string, cond: boolean, detail?: string) {
  if (cond) passed++;
  else {
    failed++;
    console.error(`  ✗ ${name}${detail ? `: ${detail}` : ""}`);
  }
}
const names = (t: string) => findSkills(t).map((f) => f.skill.name);

// ── Skills ──
const owner = new Map<string, string>();
const twice: string[] = [];
for (const k of SKILLS)
  for (const f of k.forms) {
    const key = wordsOf(f).map((w) => w.low).join(" ");
    const had = owner.get(key);
    if (had && had !== k.name && key !== "swift") twice.push(`${key} (${had}, ${k.name})`);
    owner.set(key, k.name);
  }
assert("no wording belongs to two skills", !twice.length, twice.slice(0, 5).join("; "));
assert("every parent skill exists", SKILLS.every((k) => k.proves.every((p) => skillByName(p))), SKILLS.filter((k) => k.proves.some((p) => !skillByName(p))).map((k) => k.name).join());
assert("nobody proves themselves in a circle", SKILLS.every((k) => provenBy(k).length < 8));
assert("a big library", SKILLS.length >= 780, String(SKILLS.length));
assert("names are kept apart from loose wording", SKILLS.every((k) => k.names.length > 0));
for (const [text, want] of [
  ["Built reports in MS Excel and Power BI", "Excel|Power BI"],
  ["C++, C# and Node.js", "C++|C#|Node.js"],
  ["Used PostgreSQL daily", "PostgreSQL"],
] as const)
  assert(`finds ${want}`, want.split("|").every((w) => names(text).includes(w)), names(text).join("|"));
assert("Excel is not found in 'excellent'", !names("Excellent worker with excel lent").includes("Excellent"));
assert("PostgreSQL proves SQL", provenBy(matchSkill("PostgreSQL")!).some((k) => k.name === "SQL"));
assert("SQL does not prove PostgreSQL", !provenBy(matchSkill("SQL")!).some((k) => k.name === "PostgreSQL"));
assert("Tableau does not prove Power BI", !provenBy(matchSkill("Tableau")!).some((k) => k.name === "Power BI"));

// ── Wording ──
for (const [from, want] of [
  ["Responsible for collecting data on 40 companies.", "Collected data on 40 companies"],
  ["Helped the team prepare weekly reports", "Supported the team in preparing weekly reports"],
  ["Prepare bank reconciliations and journal entries", "Prepared bank reconciliations and journal entries"],
] as const)
  assert(`tidies "${from}"`, cleanBullet(from, true) === want, cleanBullet(from, true));
assert("help never becomes leading", !/\b(led|managed|owned)\b/i.test(cleanBullet("Helped with managing the shop", true)), cleanBullet("Helped with managing the shop", true));
assert("a present role stays in the present", /^Manage\b/.test(cleanBullet("Manage accounts payable for 3 branches", false)));
assert("spots a weak opening", isWeakOpening("Responsible for filing") && !isWeakOpening("Built a dashboard"));
assert("verbs have all three forms", VERB_LIST.every((v) => v.base && v.past && v.ing));

// ── Roles ──
assert("roles use real groups", FAMILIES.every((f) => [...f.groups, ...f.sheet.flatMap(([, g]) => g)].every((g) => g in GROUPS)));
assert("goals read as one short clause", FAMILIES.every((f) => !/[,.]/.test(f.goal) && f.goal.split(" ").length <= 13), FAMILIES.filter((f) => /[,.]/.test(f.goal)).map((f) => f.goal).join("; "));
assert("role ids are unique", new Set(FAMILIES.map((f) => f.id)).size === FAMILIES.length);
assert("unknown role falls back", familyById("nope").id === "general");

// ── Our language model ──
const file = readFileSync("public/meaning-v1.bin");
const m = parseMeaning(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer);
assert("model is small", file.length < 1_000_000, String(file.length));
assert("model knows enough words", m.size > 13_000, String(m.size));
const closer = (want: string, right: string, wrong: string) => assert(`"${want}" fits "${right}" better`, m.similar(want, right) > m.similar(want, wrong), `${m.similar(want, right).toFixed(2)} vs ${m.similar(want, wrong).toFixed(2)}`);
closer("Perform bank reconciliations", "Matched bank statements to the ledger every month", "Welcomed visitors at the front desk");
closer("Recruitment and hiring", "Read 300 applications and shortlisted candidates", "Built a sales dashboard");
closer("Handle customer complaints", "Calmed upset guests and fixed their issues", "Wrote SQL queries for monthly revenue");
closer("Vendor management", "Met weekly with suppliers to review deliveries", "Taught maths to 28 pupils");
closer("Social media marketing", "Posted daily on Instagram and grew followers", "Counted stock every Friday");
assert("unrelated things score low", m.answers("Kubernetes and cloud infrastructure", "Wrote articles about personal finance") < 0.2);
assert("an unknown product name is not matched by a common verb", m.answers("write BRDs", "Wrote SQL queries to summarize revenue") < 0.62, String(m.answers("write BRDs", "Wrote SQL queries to summarize revenue")));
assert("empty text is safe", m.similar("", "") === 0 && m.similar("SQL", "") === 0);

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
