import { callText, mergeUsage } from "./llm";
import { letterProblems } from "./letter";
import { prefsNote, styleProblems, type AiPrefs } from "./writing";
import { borrowedTerms, dropUnknownSkills, summaryText, unchangedShare, unknownSkills, validateRewrite, type RewriteViolation } from "./rewriteGuard";
import type { AnalysisReport, UsageInfo } from "./types";
import { claimableTitles, fixIdentity, identityProblems, unbackedRoleWords } from "./identity";
import { noEmDash, withMandate } from "./mandate";
import { orderForJob } from "./tailorOrder";
import { extractKeywords } from "./ats";
import { bankToPrompt, detectBankUsed, isBankEmpty, type BankUsed, type MasterProfile } from "./bank";

const BANK_RULES = `
MASTER PROFILE (extra material from the same candidate, written by them):
- It is a second source of TRUE facts about the candidate, on top of the resume.
- Pick only what helps for THIS job: at most 15 to 20 of its skills, and only the 1 to 3 roles or projects that match best.
- Weave them in naturally: a matching project goes under Projects (or the closest existing section), a work role under
  Experience in date order, skills into the Skills section, a credential under Education or Certifications.
- You may use a summary version from it as the starting point for the SUMMARY.
- Ignore everything in it that doesn't help for this job. The final resume must still fit on about one page
  (roughly 450 to 750 words). Cut weak, unrelated bullets to make room.
`.trim();

const words = (t: string) => (t.trim() ? t.trim().split(/\s+/).length : 0);

// ─── Tailored rewrite + cover letter ─────────────────────────────────────────
// Both are grounded ONLY in the candidate's existing resume evidence.

const GROUNDING = `
STRICT DATA RULES (break one and the resume is rejected):
- Use ONLY what is in the candidate's profile: their roles, projects, skills, tools, schools, dates and results.
- NEVER add a skill, tool, method, domain, soft skill, number, result, title or employer that the profile does not state.
  This includes soft skills: list one only if the profile lists it.
- Do not stretch a fact. "Made weekly reports" can become "Produced weekly reports for managers", not
  "Led stakeholder reporting strategy". If you are unsure a claim is in the profile, leave it out.
- The job description tells you what to bring forward and which words to use. It is NOT a source of facts.
- If the candidate lacks something the job wants, leave it out. Never close a gap with words.
`.trim();

// Resume rules from a career-coaching guide (personal branding and ATS resumes).
const SUMMARY_RULES = `
PROFILE SUMMARY (the personal brand statement):
- One paragraph, 3 sentences, at most 5 lines (about 50 to 75 words). Third person without pronouns:
  start with the title, e.g. "Data analyst who…", never "I" or "He/She".
- Follow PRESENT + PAST + FUTURE:
  1. Present: who the candidate is, using a title they can truly claim (from their roles, degree, training or
     projects), pointed at this job. "A data analyst who turns transaction data into clear business reports."
     NEVER open with the title of the job being applied for unless the candidate has held that exact job.
     Applying to be a "Buyer" does not make someone a buyer.
  2. Past: what they bring: background and the tools they really used, the ones this job asks for first.
     "With a background in financial operations and hands-on SQL, Power BI and Python from 4 projects."
  3. Future: what they want to do, tied to this job's work, naming 2 or 3 real strengths. This is the only
     place the target role may be named, as a goal ("…to a buyer role at the company").
     "Keen to bring dashboarding and data cleaning skills to help [the company's area] make faster decisions."
- Concrete and specific. No "fresh graduate", "entry-level", "aspiring", or empty filler stacked together.
- Every skill and domain named must be in the profile.
Good examples (style only, not facts to copy):
- "Data analyst who turns card transaction data into clear monthly reports. Background in Business Informatics, with
  SQL, Power BI and Excel used across 4 projects and one bank internship. Looking to bring reporting and data
  cleaning to a lending team."
- "Marketing graduate who ran social media for 2 student events and wrote weekly newsletters. Works in Canva, Meta
  Business Suite and Excel. Wants to grow into campaign planning at a retail brand."
`.trim();

const TAILOR_RULES = `
YOUR JOB: tailor the resume to this opening so it passes applicant tracking systems and gets the candidate to the
next stage, using only what the profile already has. Customize these five things:
1. TITLES: under the name, up to 3 titles separated by " | ", closest to this job first. Use only titles the
   candidate can claim from their roles, degree, bootcamp or projects. Never put the target job's title there
   unless the candidate has held that exact job.
2. PROFILE SUMMARY: write a new one for this job (rules below).
3. HIGHLIGHTED SKILLS: only skills from the profile. Group them into short categories that fit this job
   (e.g. "Data Analytics: SQL | Python | Excel"), job-relevant ones first, using the job's spelling of the same
   skill ("MS Excel" → "Excel"). Include "Soft Skills" only with soft skills the profile lists, and "Languages"
   with spoken languages. No self-ratings, no stars, no skill the profile lacks.
4. EXPERIENCE AND PROJECT ORDER: reverse chronological inside each section. Keep the 2 or 3 projects that best fit
   this job and drop weak, unrelated items so it fits about one page (450 to 750 words). A job stays under
   EXPERIENCE and a project under PROJECTS. Never turn a project into a job or merge roles.
5. RELEVANT CERTIFICATES: keep the ones that fit this job; drop unrelated ones only if space is short.

BULLETS (experience, projects, activities):
- Start each with a strong action verb (Developed, Analyzed, Built, Presented, Streamlined, Organized, Led…).
  Never start with "Responsible for", "Helped", "Assisted", "Tasked with", "Tried" or "Learned".
- Past tense for past roles, present tense for a current role.
- Task + Action + Result: what was done, how, and the result, but only results and numbers the profile states.
- Put the bullets that matter most for this job first. Use the job's wording only when it means exactly the same
  thing as the profile's bullet. Keep every tool, number and result already there.

${SUMMARY_RULES}
`.trim();

const ATS_FORMAT = `
FORMAT (plain text, turned into a one-column ATS-friendly PDF as-is):
Line 1: full name. Line 2: up to 3 titles separated by " | ".
Line 3: contact details on one line: nationality | phone | email | LinkedIn | portfolio (only what the profile has).
Then these sections, each heading on its own line in UPPERCASE, skipping any the profile has nothing for:
SUMMARY, HIGHLIGHTED SKILLS, EXPERIENCE, PROJECTS, EDUCATION, CERTIFICATIONS, LEADERSHIP AND ACTIVITIES,
VOLUNTEERING, AWARDS, plus any other section the profile has (keep its heading).
- Role lines: "Job Title | Company | Location | Dates". Projects: "Project Name | Tools or Org | Dates".
- Education: "Degree or Program | Institute | Date", no description lines.
- Bullets start with "- ". One achievement per bullet.
- Skills: one category per line, "Category: Item | Item | Item".
- No markdown (no **, #, tables), no columns, no emojis, no icons.
`.trim();

/** What the job asks for and the resume lines that prove it, for the writer to bring forward. */
function matchBrief(report: AnalysisReport): string {
  const order = { must_have: 0, preferred: 1 } as Record<string, number>;
  return report.matches
    .filter((m) => m.verdict !== "none" && m.evidence.length > 0)
    .sort((a, b) => (order[a.type] ?? 1) - (order[b.type] ?? 1))
    .map((m) => `- Job wants "${m.requirement}"${m.type === "must_have" ? " (must-have)" : ""} → resume shows: ${m.evidence.map((e) => `"${e}"`).join("; ")}`)
    .join("\n");
}

function quickWins(report: AnalysisReport): string {
  return report.suggestions
    .filter((s) => !s.requiresNewExperience)
    .map((s) => `- ${s.requirement}: ${s.suggestion}`)
    .join("\n");
}

function keywordBrief(report: AnalysisReport): string {
  if (!report.ats?.matched.length) return "";
  return `Job keywords the profile really has (use these exact words where they fit): ${report.ats.matched.join(", ")}`;
}

const nothingMissing = (report: AnalysisReport) =>
  report.gaps
    .filter((g) => g.kind === "real")
    .map((g) => g.requirement)
    .join(", ");

export async function generateRewrite(
  resumeText: string,
  jobTitle: string,
  company: string,
  jdText: string,
  report: AnalysisReport,
  bank?: MasterProfile | null,
  prefs?: AiPrefs | null,
): Promise<{
  text: string;
  usage: UsageInfo;
  violations: RewriteViolation[];
  valid: boolean;
  bankUsed: BankUsed | null;
}> {
  const bankText = bank && !isBankEmpty(bank) ? bankToPrompt(bank) : "";
  const system = withMandate("cv", `You are an expert career coach and resume writer. You tailor resumes to job openings, strictly from the candidate's own data.\n\n${GROUNDING}\n\n${TAILOR_RULES}${
    bankText ? `\n\n${BANK_RULES}` : ""
  }\n\n${ATS_FORMAT}`);
  // Facts the rewrite may use: the resume, plus the Master Profile when there is one.
  const facts = bankText ? `${resumeText}\n\n${bankText}` : resumeText;
  const maxWords = bankText ? Math.max(800, Math.round(words(resumeText) * 1.3)) : Infinity;
  const used = (text: string) => {
    if (!bank || !bankText) return null;
    const u = detectBankUsed(resumeText, bank, text);
    return u.skills.length || u.items.length ? u : null;
  };
  const gaps = nothingMissing(report);
  const titles = claimableTitles(resumeText);
  const notThem = unbackedRoleWords(jobTitle, facts);
  const baseUser = [
    `Target role: ${jobTitle || "(unspecified)"} at ${company || "(unspecified)"}`,
    `Job description:\n"""\n${jdText}\n"""`,
    `How you match (bring these forward, in the job's words):\n${matchBrief(report) || "(see resume)"}`,
    quickWins(report) && `Edits to make:\n${quickWins(report)}`,
    keywordBrief(report),
    gaps && `The candidate does NOT have these. Do not mention them: ${gaps}`,
    titles.length &&
      `Titles the candidate can claim (open the summary with one, and use only these on the titles line): ${titles.slice(0, 6).join("; ")}`,
    notThem.length &&
      `IMPORTANT: "${jobTitle}" is the job they are applying for. They have NEVER been a ${notThem.join("/")}. Do not call them one anywhere. Name "${jobTitle}" only in the last summary sentence, as the goal.`,
    report.ats?.missing.length && `Job words the profile does NOT have. Do not use them: ${report.ats.missing.join(", ")}`,
    `Current resume (${bankText ? "the base to tailor" : "the only source of facts"}):\n"""\n${resumeText}\n"""`,
    bankText &&
      `Master Profile (optional extra facts; pick only the most relevant):\n"""\n${bankText}\n"""`,
    prefsNote(prefs),
    `Return the full tailored resume as plain text, following the format. Write a new summary for this job.`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const jobOnly = report.ats?.missing ?? [];
  // Skills the profile doesn't back are removed in code, whatever the model wrote.
  const clean = (t: string) => dropUnknownSkills(facts, t);
  // Last safety net: a false job title is taken out of the titles line and summary.
  // Then, with no AI, the job's words decide the order of bullets and skills.
  const jobTerms = [...(report.ats?.matched ?? []), ...extractKeywords(jdText, 30)].filter((k) => !jobOnly.includes(k));
  const safe = (t: string) => orderForJob(noEmDash(fixIdentity(facts, resumeText, t, jobTitle)), jobTerms);
  const problemsOf = (t: string) => {
    const check = validateRewrite(facts, t);
    const borrowed = borrowedTerms(facts, t, jobOnly);
    const issues = tailorProblems(resumeText, t);
    const identity = identityProblems(facts, t, jobTitle, titles);
    issues.push(...styleProblems(t, `${facts} ${jobTitle} ${company}`, prefs).map((p) => `Remove these (${p}).`));
    if (words(t) > maxWords) issues.push(`It is ${words(t)} words. Keep it to one page: under ${maxWords} words.`);
    const violations = [
      ...check.violations,
      ...borrowed.map((b) => ({ kind: "invented_entry" as const, detail: `"${b}" is from the job, not the profile. Remove it.` })),
      ...identity.map((d) => ({ kind: "invented_entry" as const, detail: d })),
    ];
    return { violations, issues };
  };

  const first = await callText({ system, user: baseUser, maxTokens: 6000, temperature: 0.3 });
  const firstText = clean(first.data);
  const p1 = problemsOf(firstText);
  if (p1.violations.length === 0 && p1.issues.length === 0) {
    return { text: safe(firstText), usage: first.usage, violations: [], valid: true, bankUsed: used(firstText) };
  }

  // One corrective retry: feed the problems back so the model fixes them.
  const removed = unknownSkills(facts, first.data);
  const problems = [
    ...p1.violations.map((v) => v.detail),
    ...p1.issues,
    ...(removed.length ? [`These skills are not in the profile and must not appear: ${removed.join(", ")}`] : []),
  ];
  const fixUser = `${baseUser}\n\nYour previous attempt had these problems:\n${problems
    .map((p) => `- ${p}`)
    .join("\n")}\n\nWrite it again. Fix every problem above. Use only what the profile says.`;
  const second = await callText({ system, user: fixUser, maxTokens: 6000, temperature: 0.3 });
  const secondText = clean(second.data);
  const p2 = problemsOf(secondText);
  const usage = mergeUsage([first.usage, second.usage]);
  // Prefer an attempt with no fact problems; when both are clean, the one that changed more.
  if (p1.violations.length === 0 && p2.violations.length === 0 && unchangedShare(resumeText, firstText) < unchangedShare(resumeText, secondText))
    return { text: safe(firstText), usage, violations: [], valid: true, bankUsed: used(firstText) };
  if (p2.violations.length === 0) return { text: safe(secondText), usage, violations: [], valid: true, bankUsed: used(secondText) };
  if (p1.violations.length === 0) return { text: safe(firstText), usage, violations: [], valid: true, bankUsed: used(firstText) };
  // Both had problems. If the only problem was a false title, the safety net fixes it.
  const fixed = safe(secondText);
  const left = problemsOf(fixed).violations;
  if (left.length === 0) return { text: fixed, usage, violations: [], valid: true, bankUsed: used(fixed) };
  return { text: fixed, usage, violations: left, valid: false, bankUsed: null };
}

/** Ways the rewrite isn't tailored enough (empty when it's fine). */
export function tailorProblems(original: string, proposed: string): string[] {
  const out: string[] = [];
  const summary = summaryProblem(original, proposed);
  if (summary) out.push(summary);
  const same = unchangedShare(original, proposed);
  if (same > 0.85) {
    out.push(`${Math.round(same * 100)}% of the lines were copied unchanged. Reorder and reword the bullets for this job (action verb first), without adding facts.`);
  }
  return out;
}

/** Why the summary isn't tailored, or null if it is. */
export function summaryProblem(original: string, proposed: string): string | null {
  const before = summaryText(original);
  const after = summaryText(proposed);
  if (!after) return "The resume has no SUMMARY section. Add one right after the contact line, written for this job.";
  if (before && before === after) return "The SUMMARY was copied unchanged. Rewrite it for this job.";
  return null;
}

const LETTER_RULES = `
COVER LETTER (200 to 300 words, 4 short paragraphs, plain text):
1. Open with the job and the one true thing about the candidate that fits it best. Never "I am writing to apply" or
   "I am excited to".
2. The strongest proof: one project or role from the resume, what they did, with which tools, and its number if it has one.
   Say which need of the job it answers.
3. A second, different proof for another need of the job. If an important need is missing from the resume, either leave it
   out or say in one plain sentence what they would learn. Never apologise.
4. Close in 1 or 2 sentences: what they would like to do there and that they are glad to talk.
- First person, active voice, natural English. Sentences of different lengths.
- Never say what the company values, does or is known for unless the job description says it.
- Do not retell the resume line by line and do not list skills in a row.
- Start with "Dear Hiring Team," unless the job description names a person. End with "Kind regards," and the candidate's name.
- No placeholders such as [Company], no address block, no date, no subject line.
- Never say the candidate is, or has worked as, the role they are applying for unless the resume shows that exact job.
`.trim();

/** Writes the letter, checks it, and gives the model one chance to fix what the check found. */
export async function generateCoverLetter(
  resumeText: string,
  jobTitle: string,
  company: string,
  jdText: string,
  report: AnalysisReport,
  bank?: MasterProfile | null,
  prefs?: AiPrefs | null,
): Promise<{ text: string; usage: UsageInfo; problems: string[] }> {
  const bankText = bank && !isBankEmpty(bank) ? bankToPrompt(bank, 8000) : "";
  const extra = bankText
    ? `\n\nMaster Profile (more true facts from the candidate; use at most one or two items that fit this job best):\n"""\n${bankText}\n"""`
    : "";
  const system = withMandate("cover", `You write a short, honest cover letter grounded only in the candidate's real resume${bankText ? " and Master Profile" : ""}.\n\n${GROUNDING}\n\n${LETTER_RULES}`);
  const user = `Role: ${jobTitle || "(unspecified)"} at ${company || "(unspecified)"}${
    report.ats?.missing.length ? `\n\nJob words the candidate does NOT have (do not claim them): ${report.ats.missing.join(", ")}` : ""
  }\n\nJob description:\n"""\n${jdText}\n"""\n\nHow the candidate matches the job:\n"""\n${matchBrief(report) || "(see full resume)"}\n"""\n\nResume (source of truth):\n"""\n${resumeText}\n"""${extra}\n\n${prefsNote(prefs)}\n\nWrite the cover letter as plain text.`;

  const facts = `${resumeText}\n${bankText}`;
  const check = (t: string) => letterProblems(t, { facts, jobTitle, company, jdText, missing: report.ats?.missing ?? [], prefs });
  const started = Date.now();
  const first = await callText({ system, user, maxTokens: 2000, temperature: 0.3, think: true });
  const text = noEmDash(first.data);
  const problems = check(text);
  if (!problems.length || Date.now() - started > 25_000) return { text, usage: first.usage, problems };
  try {
    const second = await callText({
      system,
      user: `${user}\n\nYour last version:\n"""\n${text}\n"""\n\nA check found these problems:\n${problems.map((p) => `- ${p}`).join("\n")}\n\nWrite the full letter again with every one fixed. Change nothing else.`,
      maxTokens: 2000,
      temperature: 0.3,
      quick: true,
    });
    const again = noEmDash(second.data);
    const left = check(again);
    const usage = mergeUsage([first.usage, second.usage]);
    return again && left.length < problems.length ? { text: again, usage, problems: left } : { text, usage, problems };
  } catch {
    // The first letter is still there, with what to look at.
    return { text, usage: first.usage, problems };
  }
}

/** A profile summary written from the profile alone, with the Present + Past + Future formula. */
export async function generateSummary(profileText: string, target: string, prefs?: AiPrefs | null): Promise<{ text: string; usage: UsageInfo }> {
  const { data, usage } = await callText({
    system: withMandate("summary", `You write the profile summary (personal brand statement) at the top of a resume.\n\n${GROUNDING}\n\n${SUMMARY_RULES}\n\nReturn only the summary paragraph as plain text. No heading, no quotes.`),
    user: `${target.trim() ? `Roles the candidate is aiming for: ${target.trim()}\n\n` : ""}Candidate profile (the only source of facts):\n"""\n${profileText.slice(0, 20_000)}\n"""\n\n${prefsNote(prefs)}`,
    maxTokens: 600,
    temperature: 0.3,
  });
  return { text: noEmDash(data).replace(/^["'\s]+|["'\s]+$/g, "").replace(/^(summary|profile)\s*:?\s*/i, ""), usage };
}
