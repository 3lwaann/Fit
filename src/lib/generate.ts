import { callText, mergeUsage } from "./llm";
import { summaryText, unchangedShare, validateRewrite, type RewriteViolation } from "./rewriteGuard";
import type { AnalysisReport, UsageInfo } from "./types";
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
CRITICAL — non-negotiable honesty rules:
- Use ONLY facts, skills, employers, dates, and accomplishments present in the candidate's resume.
- You may re-order, re-emphasize, re-phrase, and mirror the job's keyword phrasing WHERE THE CANDIDATE LEGITIMATELY QUALIFIES.
- NEVER add a skill, tool, metric, employer, or experience the resume does not contain.
- Do NOT close real gaps by inventing experience. If the candidate lacks something, simply omit it — do not fabricate.
`.trim();

const TAILOR_RULES = `
YOUR JOB: rewrite the WHOLE resume so it is the strongest possible match for this specific opening.
The goal is to pass applicant tracking systems, show as a strong match on LinkedIn, and get the candidate
to the next stage. Do it by using what the candidate already has (their profile) and saying it
in the job's words. Change the wording everywhere. A resume that comes back mostly unchanged is a failure.

0. LENGTH: the input may be the candidate's full profile and run longer than one page. Keep the roles, projects,
   skills and credentials that fit this job best and leave the weakest, least related ones out, so the result fits
   about one page (roughly 450 to 750 words). Keep every section heading's meaning: a role stays under EXPERIENCE,
   a project stays under PROJECTS.
1. SUMMARY: always rewrite it for this job (add a "SUMMARY" section after the contact line if there is none).
   2 to 3 sentences. Open with the candidate's real title or field aimed at the target role, then the 3 or 4 things
   this job wants most that the candidate truly has, in the job's own words.
2. EVERY BULLET in experience, projects, volunteering and activities: rewrite it.
   - Use the job's vocabulary for the same work. If the job says "stakeholder reporting" and the resume says
     "made weekly reports for managers", write it the job's way, as long as it means the same thing.
   - Start with a strong action verb. Lead with the outcome. Keep every number, tool and result that is already there.
   - Inside each role, put the bullets most relevant to this job first.
   - Bring forward the evidence listed under "How you match" below. Make it easy to spot.
3. SKILLS: put the job-relevant skills first and use the job's names for them (e.g. "MS Excel" → "Microsoft Excel").
   You may add SOFT skills the job asks for (communication, teamwork, stakeholder management, problem solving)
   only when the resume shows them in action. Never add a technical skill, tool, language, certification or degree
   that isn't in the resume.
4. KEEP THE FACTS: same roles, employers, schools, projects and dates, each in its original section.
   Never invent a job title, employer, date, metric, tool or achievement. Never turn a project into a job.
   Never merge separate roles. Leave out nothing important; you may shorten bullets that don't help for this job.
`.trim();

const ATS_FORMAT = `
FORMAT FOR APPLICANT TRACKING SYSTEMS (the text is turned into a PDF as-is):
- Line 1: the candidate's name only. Line 2: contact details on one line, separated by " | ".
- Each section heading on its own line in UPPERCASE.
- Role lines as "Job Title | Company | Location | Dates" (only parts the source has).
- Bullets start with "- ". One achievement per bullet.
- Skills as short comma-separated lines.
- Plain text only: no markdown (no **, #, or tables), no columns, no emojis, no special symbols.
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
  if (!report.ats) return "";
  return [
    `Job keywords already backed by the resume (use these exact words): ${report.ats.matched.join(", ") || "none"}`,
    `Job keywords not in the resume (use one ONLY if the resume clearly shows it, e.g. a soft skill shown in a bullet; never add technical ones): ${report.ats.missing.join(", ") || "none"}`,
  ].join("\n");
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
): Promise<{
  text: string;
  usage: UsageInfo;
  violations: RewriteViolation[];
  valid: boolean;
  bankUsed: BankUsed | null;
}> {
  const bankText = bank && !isBankEmpty(bank) ? bankToPrompt(bank) : "";
  const system = `You are an expert resume writer who tailors resumes to job openings, honestly.\n\n${GROUNDING}\n\n${TAILOR_RULES}${
    bankText ? `\n\n${BANK_RULES}` : ""
  }\n\n${ATS_FORMAT}`;
  // Facts the rewrite may use: the resume, plus the Master Profile when there is one.
  const facts = bankText ? `${resumeText}\n\n${bankText}` : resumeText;
  const maxWords = bankText ? Math.max(800, Math.round(words(resumeText) * 1.3)) : Infinity;
  const used = (text: string) => {
    if (!bank || !bankText) return null;
    const u = detectBankUsed(resumeText, bank, text);
    return u.skills.length || u.items.length ? u : null;
  };
  const gaps = nothingMissing(report);
  const baseUser = [
    `Target role: ${jobTitle || "(unspecified)"} at ${company || "(unspecified)"}`,
    `Job description:\n"""\n${jdText}\n"""`,
    `How you match (bring these forward, in the job's words):\n${matchBrief(report) || "(see resume)"}`,
    quickWins(report) && `Edits to make:\n${quickWins(report)}`,
    keywordBrief(report),
    gaps && `The candidate does NOT have these. Do not claim them: ${gaps}`,
    `Current resume (${bankText ? "the base to tailor" : "the only source of facts"}):\n"""\n${resumeText}\n"""`,
    bankText &&
      `Master Profile (optional extra facts; pick only the most relevant):\n"""\n${bankText}\n"""`,
    `Return the full tailored resume as plain text. Rewrite the summary and every bullet for this job.`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const first = await callText({ system, user: baseUser, maxTokens: 6000, temperature: 0.5 });
  let check = validateRewrite(facts, first.data);
  const issues = tailorProblems(resumeText, first.data);
  if (words(first.data) > maxWords) issues.push(`It is ${words(first.data)} words. Keep it to one page: under ${maxWords} words.`);
  if (check.ok && issues.length === 0) {
    return { text: first.data, usage: first.usage, violations: [], valid: true, bankUsed: used(first.data) };
  }

  // One corrective retry: feed the problems back so the model fixes them.
  const problems = [...check.violations.map((v) => v.detail), ...issues];
  const fixUser = `${baseUser}\n\nYour previous attempt had these problems:\n${problems
    .map((p) => `- ${p}`)
    .join("\n")}\n\nWrite it again. Fix every problem above. Keep the facts, change the wording.`;
  const second = await callText({ system, user: fixUser, maxTokens: 6000, temperature: 0.5 });
  check = validateRewrite(facts, second.data);
  const usage = mergeUsage([first.usage, second.usage]);
  // If the retry broke a fact rule but the first try didn't, keep the first try.
  if (!check.ok && validateRewrite(facts, first.data).ok) {
    return { text: first.data, usage, violations: [], valid: true, bankUsed: used(first.data) };
  }
  return { text: second.data, usage, violations: check.violations, valid: check.ok, bankUsed: check.ok ? used(second.data) : null };
}

/** Ways the rewrite isn't tailored enough (empty when it's fine). */
export function tailorProblems(original: string, proposed: string): string[] {
  const out: string[] = [];
  const summary = summaryProblem(original, proposed);
  if (summary) out.push(summary);
  const same = unchangedShare(original, proposed);
  if (same > 0.4) {
    out.push(
      `${Math.round(same * 100)}% of the resume's lines were copied word for word. Rewrite every bullet in the job's language.`,
    );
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

export async function generateCoverLetter(
  resumeText: string,
  jobTitle: string,
  company: string,
  jdText: string,
  report: AnalysisReport,
  bank?: MasterProfile | null,
): Promise<{ text: string; usage: UsageInfo }> {
  const bankText = bank && !isBankEmpty(bank) ? bankToPrompt(bank, 8000) : "";
  const extra = bankText
    ? `\n\nMaster Profile (more true facts from the candidate; use at most one or two items that fit this job best):\n"""\n${bankText}\n"""`
    : "";
  const { data, usage } = await callText({
    system: `You write a concise, honest cover letter grounded only in the candidate's real resume${bankText ? " and Master Profile" : ""}.\n\n${GROUNDING}\n\nThe letter should connect the candidate's genuine strengths to the role's needs, acknowledge fit honestly, and avoid generic filler. ~250-350 words.`,
    user: `Role: ${jobTitle || "(unspecified)"} at ${company || "(unspecified)"}\n\nJob description:\n"""\n${jdText}\n"""\n\nHow the candidate matches the job:\n"""\n${matchBrief(report) || "(see full resume)"}\n"""\n\nResume (source of truth):\n"""\n${resumeText}\n"""${extra}\n\nWrite the cover letter as plain text.`,
    maxTokens: 2000,
    temperature: 0.5,
  });
  return { text: data, usage };
}
