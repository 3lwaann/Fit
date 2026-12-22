// Reads a job post line by line and tells the parts apart: what is required, what is nice to have,
// what the work is, and what says nothing about the candidate (benefits, about us, how to apply).

import { verbFromBase } from "./library/verbs";

export type PostPart = "must" | "nice" | "duty" | "skip";
const BULLET = /^\s*[-*•◦▪‣○·]\s*/;

function partOf(line: string, now: PostPart): { part: PostPart; heading: boolean } {
  const t = line.trim().replace(/[:?]$/, "");
  // "- Gather business requirements" is a task, not the heading "Requirements".
  const task = BULLET.test(line) || Boolean(verbFromBase(t.split(/\s+/)[0].toLowerCase()) && !/:\s*$/.test(line));
  const heading = !task && t.length < 60 && t.split(/\s+/).length <= 8 && !/[.;]$/.test(t);
  if (!heading) return { part: now, heading: false };
  if (/\b(nice to have|preferred|bonus|advantage|desirable|good to have)\b/i.test(t)) return { part: "nice", heading: true };
  if (/\b(benefits?|we offer|what.s in it|perks|about (us|the company)|who we are|equal opportunit|how to apply|salary|compensation)\b/i.test(t)) return { part: "skip", heading: true };
  if (/\b(require|requirements|qualifications?|must[- ]haves?|you have|you bring|you.ll need|looking for|skills|ideal candidate|who you are)\b/i.test(t)) return { part: "must", heading: true };
  if (/\b(responsibilit|duties|what you.ll do|the role|your role|key tasks|job description|overview)/i.test(t)) return { part: "duty", heading: true };
  return { part: now, heading: false };
}

export function postLines(jd: string): { text: string; part: PostPart }[] {
  const out: { text: string; part: PostPart }[] = [];
  let part: PostPart = "duty";
  // Fetched job posts can arrive as one long paragraph, so sentences count as lines too.
  for (const text of jd.split(/\r?\n|(?<=[.!?])\s+(?=[A-Z])/)) {
    if (!text.trim()) continue;
    const p = partOf(text, part);
    part = p.part;
    if (p.heading) continue;
    // "Benefits: health insurance" and "Requirements: SQL" on one line.
    const label = text.match(/^\s*([^:.]{3,40}):\s+\S/);
    if (label) part = partOf(label[1], part).part;
    const here: PostPart = /\b(is a plus|nice to have|preferred|an advantage|a bonus|desirable)\b/i.test(text) ? "nice" : /\b(must|required|essential|mandatory|minimum)\b/i.test(text) && part !== "skip" ? "must" : part;
    out.push({ text, part: here });
  }
  return out;
}
