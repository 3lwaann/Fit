// The writing rules and the checks behind them. Run with:  npx tsx src/lib/writing.test.ts
import { readFileSync } from "fs";
import { letterProblems } from "./letter";
import { checkLine } from "./lineGuard";
import { withMandate } from "./mandate";
import { normalizeBank } from "./bank";
import { checkPolish, goodVersions, type PolishRequest } from "./polish";
import { lineStyleProblem, normalizePrefs, prefsKey, prefsNote, rateLine, RULEBOOK, styleProblems } from "./writing";

let passed = 0;
let failed = 0;
const assert = (name: string, ok: boolean, got: unknown = "") => (ok ? passed++ : (failed++, console.error("FAIL:", name, got)));

// ── Every writing step gets the rulebook ──
for (const part of ["cv", "lines", "summary", "cover"] as const) assert(`rulebook in ${part}`, withMandate(part, "X").includes(RULEBOOK));
assert("the analysis only judges", !withMandate("analysis", "X").includes(RULEBOOK));
assert("the person's style reaches every prompt", (readFileSync("src/lib/generate.ts", "utf8").match(/prefsNote\(prefs\)/g) ?? []).length === 3);

// ── Style checks ──
assert("empty words are caught", styleProblems("Passionate analyst who leveraged SQL", "analyst SQL").length === 1);
assert("the person's own words are fine", styleProblems("Kept robust records", "Kept robust records").length === 0);
const p = normalizePrefs({ tone: "confident", avoid: "stakeholders, keen", rules: "Use British spelling." });
assert("words to avoid are enforced", styleProblems("Met stakeholders weekly", "Met stakeholders weekly", p).length === 1);
assert("only whole words count", styleProblems("Keenan Bank reports", "Keenan Bank reports", p).length === 0);
assert("weak openings are caught", lineStyleProblem("Responsible for filing", "Filing") !== null && lineStyleProblem("Filed invoices", "Did filing of invoices") === null);
assert("bad settings fall back", normalizePrefs({ tone: "loud", avoid: 3 }).tone === "plain" && normalizePrefs(null).avoid === "");
assert("rules are in the note", /British/.test(prefsNote(p)) && /can't add facts/.test(prefsNote(p)) && /stakeholders, keen/.test(prefsNote(p)));
assert("a change of rules is noticed", prefsKey(p) !== prefsKey({ ...p, rules: "" }));
assert("rules are kept with the profile", normalizeBank({ ai: p }).ai.avoid === p.avoid && normalizeBank({}).ai.tone === "plain");

// ── The best true version is used ──
const src = { text: "Helped the team make a dashboard in Tableau about sales in 4 regions", where: "Intern | Acme | 2023" };
const v = goodVersions(["Led a Tableau dashboard on sales in 4 regions", "Supported the team in building a Tableau dashboard on sales in 4 regions", "Supported the team with a sales dashboard in Tableau for 4 regions."], src);
assert("inflated version is dropped, true ones stay", v.good.length === 2 && v.good.every((g) => /^Supported/.test(g) && !/\.$/.test(g)), JSON.stringify(v));
assert("nothing usable gives a reason", goodVersions(["Led a Tableau dashboard on sales in 4 regions"], src).bad?.why.startsWith("bigger role") === true);
assert("the job's words early win", rateLine("Built sales dashboards in Tableau", { answers: "dashboards" }) > rateLine("Built things in Tableau for the regional office including some dashboards", { answers: "dashboards" }));
assert("the same opening again costs", rateLine("Built reports", { used: ["built", "built"] }) < rateLine("Built reports", {}));

// ── A detail the person adds ──
assert("a number they typed is allowed", checkLine("Trained new staff on the till", "Trained 6 new staff on the till", "", "6 people").ok);
assert("a number nobody typed is not", !checkLine("Trained new staff on the till", "Trained 6 new staff on the till").ok);
assert("a tool they typed is allowed", checkLine("Made weekly reports", "Produced weekly reports in Excel", "", "I used Excel").ok, checkLine("Made weekly reports", "Produced weekly reports in Excel", "", "I used Excel").why);

// ── One line, two versions ──
const CV = "JO DOE\nData Analyst\njo@example.com\n\nEXPERIENCE\nIntern | Acme | 2023\n- Checked invoices in SAP";
const req: PolishRequest = { resumeText: CV, jobTitle: "Accountant", company: "Globex", asks: [], have: ["SAP"], missing: ["Oracle"], summary: "", lines: [{ id: "b1", text: "Checked invoices in SAP", where: "Intern | Acme" }], prefs: p };
const c = checkPolish(req, { bullets: [{ id: "b1", options: ["Checked invoices in Oracle", "Verified invoices in SAP", "Reviewed invoices in SAP"] }] });
assert("a bad first version doesn't cost the line", /SAP/.test(c.bullets.b1 ?? "") && c.alts.b1?.length === 1 && c.failed.length === 0, JSON.stringify(c));
const f = checkPolish(req, { bullets: [{ id: "b1", options: ["Managed invoices in Oracle"] }] });
assert("a failed line comes with its reason", f.failed.length === 1 && Boolean(f.failed[0].why), JSON.stringify(f));

// ── Cover letters ──
const facts = "JO DOE\nData Analyst\nIntern | Acme | 2023\n- Checked 40 invoices a week in SAP\n- Built a Power BI dashboard for a class project";
const L = { facts, jobTitle: "Buyer", company: "Globex", jdText: "You manage 12 suppliers in Oracle.", missing: ["oracle"], prefs: null };
const pad = " In that work I learned to read a document slowly, to ask when a line looked wrong, and to write down what I changed so the next person could follow it.".repeat(4);
const good = `Dear Hiring Team,\n\nThe Buyer role at Globex starts with careful supplier paperwork, and that is what I did at Acme. I checked 40 invoices a week in SAP.${pad}\n\nI have not used Oracle yet, and I would like to learn it on your 12 suppliers.\n\nKind regards,\nJo Doe`;
assert("a true letter passes", letterProblems(good, L).length === 0, letterProblems(good, L));
const has = (t: string, re: RegExp) => letterProblems(good.replace("I checked 40 invoices", `${t} I checked 40 invoices`), L).some((x) => re.test(x));
assert("made-up number", has("I saved 25 hours.", /25/));
assert("made-up years", has("I bring three years of experience.", /Years/));
assert("a claimed gap", has("I use Oracle daily.", /oracle/i));
assert("claims the job", has("As a Buyer, I compare offers.", /applying for/));
assert("naming the job is fine", !has("I would bring this to the Buyer role.", /applying for/));
assert("stock phrase", has("I am writing to apply for this.", /Stock/));
assert("placeholder", has("I admire [Company].", /Placeholder/));
assert("words to avoid count here too", letterProblems(good, { ...L, prefs: normalizePrefs({ avoid: "paperwork" }) }).length === 1);

console.log(`writing: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
