// Tests for outreach statuses, follow-ups and the funnel. Run with:  npx tsx src/lib/outreach.test.ts
import { EMPTY_OUTREACH, OUTREACH_STATUSES, cleanProfileUrl, dueState, fromSaved, nameFromProfileUrl, outreachFunnel, outreachKey, setStatus, withSaved, type OutreachInput } from "./outreach";

let failed = 0;
let passed = 0;
function eq(name: string, got: unknown, want: unknown) {
  if (JSON.stringify(got) === JSON.stringify(want)) passed++;
  else {
    failed++;
    console.log(`FAIL ${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
  }
}
const o = (p: Partial<OutreachInput> = {}): OutreachInput => ({ ...EMPTY_OUTREACH, person: "Dana", company: "Acme", date_sent: "2026-12-10", ...p });
const TODAY = "2026-12-15";

eq("statuses", OUTREACH_STATUSES, ["Sent", "Replied", "Call set", "Referred"]);
eq("asking for a job is the default", EMPTY_OUTREACH.goal, "Ask for a job");
eq("older entries move to the shorter lists", [{ status: "No reply", goal: "Ask about a job" }, { status: "To send", goal: "Coffee chat" }].map(fromSaved), [{ status: "Sent", goal: "Ask for a job" }, { status: "To send", goal: "Coffee chat" }]);
eq("a saved choice stays in its list", [withSaved(["a", "b"], "b"), withSaved(["a", "b"], "old")], [["a", "b"], ["a", "b", "old"]]);

// Picking Sent stamps today, but never overwrites what you set.
eq("sent stamps date", setStatus(o({ status: "To send", date_sent: null }), "Sent", TODAY).date_sent, TODAY);
eq("sent plans no follow-up", setStatus(o({ status: "To send", date_sent: null }), "Sent", TODAY).follow_up, undefined);
eq("sent keeps own follow-up", setStatus(o({ status: "To send", date_sent: null, follow_up: "2026-12-18" }), "Sent", TODAY).follow_up, undefined);
eq("sent keeps own date", setStatus(o({ status: "To send" }), "Sent", TODAY).date_sent, undefined);
eq("replied leaves dates", setStatus(o(), "Replied", TODAY), { status: "Replied" });
eq("referred clears follow-up", setStatus(o({ follow_up: "2026-12-20" }), "Referred", TODAY).follow_up, null);

// What needs attention today.
eq("fresh message is fine", dueState(o({ date_sent: "2026-12-14" }), TODAY), "none");
eq("silence alone is never due", dueState(o({ date_sent: "2026-10-01" }), TODAY), "none");
eq("follow-up today", dueState(o({ follow_up: TODAY, date_sent: "2026-12-14" }), TODAY), "today");
eq("follow-up late", dueState(o({ follow_up: "2026-12-12" }), TODAY), "overdue");
eq("follow-up later", dueState(o({ follow_up: "2026-12-20" }), TODAY), "none");
eq("referred never due", dueState(o({ status: "Referred", follow_up: "2026-12-01" }), TODAY), "none");
eq("to send never due", dueState(o({ status: "To send", date_sent: null }), TODAY), "none");
eq("replied with late follow-up", dueState(o({ status: "Replied", follow_up: "2026-12-14" }), TODAY), "overdue");

// Funnel.
const list = [
  o({ status: "To send", date_sent: null }),
  o({ status: "Sent", date_sent: "2026-12-14" }),
  o({ status: "Sent" }),
  o({ status: "Replied", follow_up: TODAY }),
  o({ status: "Call set" }),
  o({ status: "Referred" }),
  o({ status: "Sent" }),
  o({ status: "Sent", date_sent: "2026-12-14" }),
];
const f = outreachFunnel(list, TODAY);
eq("sent counts all but to-send", f.sent, 7);
eq("to send", f.toSend, 1);
eq("reply rate", f.replyRate, 43); // 3 of 7
eq("calls", f.calls, 1);
eq("due", f.due, 1);
eq("empty funnel", outreachFunnel([], TODAY), { sent: 0, toSend: 0, replyRate: 0, calls: 0, due: 0 });

// Helpers.
eq("same person key", outreachKey({ person: "Dana Li", company: "Acme Ltd." }), outreachKey({ person: "dana li", company: "acme ltd" }));
eq("profile url empty", cleanProfileUrl("  "), "");
eq("profile url adds https", cleanProfileUrl("linkedin.com/in/dana"), "https://linkedin.com/in/dana");
eq("profile url keeps https", cleanProfileUrl("https://www.linkedin.com/in/dana/"), "https://www.linkedin.com/in/dana/");
eq("name from link", nameFromProfileUrl("https://www.linkedin.com/in/dana-li-7a3b21/"), "Dana Li");
eq("name from plain slug", nameFromProfileUrl("linkedin.com/in/sara-ali"), "Sara Ali");
eq("name with digits only", nameFromProfileUrl("linkedin.com/in/user12345"), "");
eq("not a profile link", nameFromProfileUrl("https://acme.com/team"), "");

eq("internal links hold no name", [nameFromProfileUrl("https://www.linkedin.com/in/ACoAABcdEfgHijKlmNopQrsTuvWxyzAbCdEfGh"), nameFromProfileUrl("https://www.linkedin.com/in/ACoAAB1cdEfgHij2KlmNopQrs-TuvWxyzAbCd")], ["", ""]);

console.log(`${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
