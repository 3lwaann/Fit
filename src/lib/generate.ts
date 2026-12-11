import { callText, mergeUsage } from "./llm";
import { validateRewrite, type RewriteViolation } from "./rewriteGuard";
import type { AnalysisReport, UsageInfo } from "./types";

// ─── Tailored rewrite + cover letter ─────────────────────────────────────────
// Both are grounded ONLY in the candidate's existing resume evidence.

const GROUNDING = `
CRITICAL — non-negotiable honesty rules:
- Use ONLY facts, skills, employers, dates, and accomplishments present in the candidate's resume.
- You may re-order, re-emphasize, re-phrase, and mirror the job's keyword phrasing WHERE THE CANDIDATE LEGITIMATELY QUALIFIES.
- NEVER add a skill, tool, metric, employer, or experience the resume does not contain.
- Do NOT close real gaps by inventing experience. If the candidate lacks something, simply omit it — do not fabricate.
`.trim();

const REWRITE_STRUCTURE_RULES = `
EDIT IN PLACE — do not restructure the resume:
- You may reword, reorder, and re-emphasize EXISTING bullets, and surface skills already present.
- Keep every item in its original section. NEVER change an item's category. Anything listed as a PROJECT must stay a project — never promote it into a job/employment "Experience" entry.
- NEVER invent or assign job titles, employers, or date ranges that aren't literally in the source.
- NEVER merge separate projects or roles into one continuous role or one date span.
- Keep the same section headings the original uses. Output plain text in the same overall structure as the source.
`.trim();

const ATS_FORMAT = `
FORMAT FOR APPLICANT TRACKING SYSTEMS (the text is turned into a PDF as-is):
- Line 1: the candidate's name only. Line 2: contact details on one line, separated by " | ".
- Each section heading on its own line in UPPERCASE (same wording as the original headings).
- Role lines as "Job Title | Company | Location | Dates" (only parts the source has).
- Bullets start with "- ". One achievement per bullet, starting with a strong verb.
- Skills as short comma-separated lines.
- Plain text only: no markdown (no **, #, or tables), no columns, no emojis, no special symbols.
`.trim();

function strongEvidence(report: AnalysisReport): string {
  const lines = report.matches
    .filter((m) => m.verdict !== "none")
    .flatMap((m) => m.evidence);
  return Array.from(new Set(lines)).join("\n");
}

export async function generateRewrite(
  resumeText: string,
  jobTitle: string,
  company: string,
  jdText: string,
  report: AnalysisReport,
): Promise<{ text: string; usage: UsageInfo; violations: RewriteViolation[]; valid: boolean }> {
  const system = `You tailor an existing resume for a specific role, honestly.\n\n${GROUNDING}\n\n${REWRITE_STRUCTURE_RULES}\n\n${ATS_FORMAT}\n\nProduce a revised resume that better surfaces the candidate's genuine fit. Where you mirror JD phrasing, it must be backed by the candidate's real evidence.`;
  const baseUser = `Target role: ${jobTitle || "(unspecified)"} at ${company || "(unspecified)"}\n\nJob description:\n"""\n${jdText}\n"""\n\nEvidence the candidate genuinely has (do not exceed this):\n"""\n${strongEvidence(report) || "(see full resume)"}\n"""\n\nCurrent resume (the source of truth — do not add anything not here, do not restructure):\n"""\n${resumeText}\n"""\n\nReturn the tailored resume as plain text, keeping the same sections and every item in its original category.`;

  const first = await callText({ system, user: baseUser, maxTokens: 6000, smart: true });
  let check = validateRewrite(resumeText, first.data);
  if (check.ok) {
    return { text: first.data, usage: first.usage, violations: [], valid: true };
  }

  // One corrective retry: feed the violations back so the model fixes them.
  const fixUser = `${baseUser}\n\nYour previous attempt violated the in-place rules:\n${check.violations
    .map((v) => `- ${v.detail}`)
    .join("\n")}\n\nProduce a corrected version that keeps every item in its original section, invents no titles/employers/dates, and merges nothing.`;
  const second = await callText({ system, user: fixUser, maxTokens: 6000, smart: true });
  check = validateRewrite(resumeText, second.data);
  const usage = mergeUsage([first.usage, second.usage]);
  return { text: second.data, usage, violations: check.violations, valid: check.ok };
}

export async function generateCoverLetter(
  resumeText: string,
  jobTitle: string,
  company: string,
  jdText: string,
  report: AnalysisReport,
): Promise<{ text: string; usage: UsageInfo }> {
  const { data, usage } = await callText({
    system: `You write a concise, honest cover letter grounded only in the candidate's real resume.\n\n${GROUNDING}\n\nThe letter should connect the candidate's genuine strengths to the role's needs, acknowledge fit honestly, and avoid generic filler. ~250-350 words.`,
    user: `Role: ${jobTitle || "(unspecified)"} at ${company || "(unspecified)"}\n\nJob description:\n"""\n${jdText}\n"""\n\nCandidate's strongest evidenced matches:\n"""\n${strongEvidence(report) || "(see full resume)"}\n"""\n\nResume (source of truth):\n"""\n${resumeText}\n"""\n\nWrite the cover letter as plain text.`,
    maxTokens: 2000,
  });
  return { text: data, usage };
}
