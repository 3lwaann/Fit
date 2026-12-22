// Action verbs by kind of work, with their forms, so bullets can be put in the right tense without the AI.
// Irregular or doubled forms are written out as base:past:ing. The rest follow the normal rules.

export const VERBS = {
  analyze: "analyze analyse assess audit benchmark calculate compare compile:compiled:compiling diagnose estimate evaluate examine explore forecast:forecast:forecasting identify inspect interpret investigate map:mapped:mapping measure model:modeled:modeling monitor observe project quantify research review sample score segment study survey synthesize:synthesized:synthesizing track trace validate verify visualize test",
  build: "assemble automate build:built:building code configure construct create customize debug:debugged:debugging deploy design develop engineer establish extend implement install integrate launch maintain migrate program:programmed:programming prototype publish refactor restructure set:set:setting structure upgrade",
  report: "chart document draft explain illustrate present produce prepare record report summarize summarise update write:wrote:writing",
  improve: "accelerate adapt adjust boost clean consolidate correct cut:cut:cutting enhance expand improve increase modernize optimize optimise organize organise redesign reduce refine reorganize replace resolve revise save simplify solve sort speed:sped:speeding standardize standardise streamline strengthen transform",
  coordinate: "administer allocate arrange assign book collect coordinate deliver distribute execute facilitate file gather handle host log:logged:logging manage operate order oversee:oversaw:overseeing plan:planned:planning prioritize process procure purchase receive run:ran:running schedule source supervise",
  lead: "chair direct found guide head lead:led:leading mentor mobilize motivate own pioneer recruit spearhead",
  support: "advise answer assist coach contribute counsel educate greet guide help inform liaise onboard recommend respond serve support teach:taught:teaching train tutor welcome",
  sell: "acquire attract close convert exceed generate grow:grew:growing meet:met:meeting negotiate open persuade pitch promote prospect qualify reach retain secure sell:sold:selling upsell:upsold:upselling win:won:winning",
  communicate: "address collaborate communicate consult contact convince edit engage interview moderate participate partner pitch proofread:proofread:proofreading share speak:spoke:speaking translate",
  finance: "approve balance bill bookkeep:bookkept:bookkeeping budget file invoice issue pay:paid:paying post process reconcile settle value",
  comply: "check comply:complied:complying control:controlled:controlling ensure enforce flag:flagged:flagging follow investigate protect safeguard screen submit:submitted:submitting",
  learn: "achieve apply attend complete earn gain learn master pass receive use utilize utilise",
} as const;

export type VerbKind = keyof typeof VERBS;

export interface Verb {
  base: string;
  past: string;
  ing: string;
  kind: VerbKind;
}

const pastOf = (b: string) => (/e$/.test(b) ? `${b}d` : /[^aeiou]y$/.test(b) ? `${b.slice(0, -1)}ied` : `${b}ed`);
const ingOf = (b: string) => (/ee$/.test(b) ? `${b}ing` : /e$/.test(b) ? `${b.slice(0, -1)}ing` : `${b}ing`);

export const VERB_LIST: Verb[] = [];
const byForm = { base: new Map<string, Verb>(), past: new Map<string, Verb>(), ing: new Map<string, Verb>() };
for (const [kind, list] of Object.entries(VERBS) as [VerbKind, string][]) {
  for (const item of list.split(" ")) {
    const [base, past = pastOf(base), ing = ingOf(base)] = item.split(":");
    if (byForm.base.has(base)) continue;
    const v: Verb = { base, past, ing, kind };
    VERB_LIST.push(v);
    byForm.base.set(base, v);
    byForm.past.set(past, v);
    byForm.ing.set(ing, v);
  }
}

export const verbFromIng = (w: string) => byForm.ing.get(w.toLowerCase());
export const verbFromBase = (w: string) => byForm.base.get(w.toLowerCase());
export const verbFromPast = (w: string) => byForm.past.get(w.toLowerCase());
export const anyVerb = (w: string) => verbFromPast(w) ?? verbFromIng(w) ?? verbFromBase(w);

/** Base forms that are just as often nouns ("Report on sales", "Lead generation"), so their tense is left alone. */
export const NOUNY = new Set(
  "audit benchmark book budget chart code contact control design direct document draft estimate file forecast head host interview invoice issue lead log map model order pitch plan post process program project prototype purchase record report research review run sample schedule score screen segment share source structure study support survey test track train update value bill address balance check close cut found guide help install market open partner reach sort speed set".split(" "),
);

/** What kind of work a bullet describes, from its first verb. */
export function workKind(bullet: string): VerbKind | null {
  const first = bullet.trim().split(/\s+/)[0]?.replace(/[^A-Za-z]/g, "") ?? "";
  return anyVerb(first)?.kind ?? null;
}

/** Questions that help the person add a real number. The app never fills one in. */
export const NUMBER_QUESTIONS: Record<VerbKind, string> = {
  analyze: "How much data or how many records? What did it show?",
  build: "How many people used it, or how much time did it save?",
  report: "How many reports, how often, and for whom?",
  improve: "By how much? Time, cost, errors or steps?",
  coordinate: "How many people, orders, events or tasks?",
  lead: "How many people were on the team?",
  support: "How many customers or requests a day or week?",
  sell: "How many clients or leads, or how much in sales?",
  communicate: "How many people or meetings?",
  finance: "How many invoices, accounts or transactions a month?",
  comply: "How many checks, files or cases?",
  learn: "What score, level or number of hours?",
};
