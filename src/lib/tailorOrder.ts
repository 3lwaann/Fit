// Puts what the job asks for first, with no AI: bullets that use the job's words move up inside
// each role or project, and skills the job names move to the front of their line.
// Nothing is added or removed, so every fact stays as written.

const lower = (s: string) => s.toLowerCase();
const isBullet = (l: string) => /^\s*[-*•◦▪]\s+/.test(l);
const isHeading = (l: string) => {
  const t = l.trim();
  return t.length > 2 && t.length < 50 && t === t.toUpperCase() && /[A-Z]/.test(t) && !t.includes("|");
};
const isSkillsHeading = (l: string) => /SKILL|TOOLS|COMPETENC|TECHNOLOG/.test(l.trim().toUpperCase());

/** How many of the job's terms a line uses. */
function hits(line: string, terms: string[]): number {
  const t = ` ${lower(line).replace(/[^a-z0-9+#]+/g, " ")} `;
  return terms.reduce((n, k) => (t.includes(` ${k} `) || t.includes(` ${k}s `) ? n + 1 : n), 0);
}

/** Stable sort, most job terms first. */
function byHits<T>(items: T[], score: (x: T) => number): T[] {
  return items
    .map((x, i) => ({ x, i, s: score(x) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((o) => o.x);
}

export function orderForJob(text: string, jobTerms: string[]): string {
  const terms = Array.from(new Set(jobTerms.map((k) => lower(k).replace(/[^a-z0-9+# ]+/g, " ").trim()).filter((k) => k.length > 1)));
  if (!terms.length) return text;
  const lines = text.split(/\r?\n/);
  const out: string[] = [];
  let inSkills = false;
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (isHeading(line)) {
      inSkills = isSkillsHeading(line);
      out.push(line);
      i++;
      continue;
    }
    if (isBullet(line)) {
      // A run of bullets under one role or project.
      const run: string[] = [];
      while (i < lines.length && isBullet(lines[i])) run.push(lines[i++]);
      out.push(...byHits(run, (l) => hits(l, terms)));
      continue;
    }
    if (inSkills && line.trim()) {
      // A run of "Category: a | b | c" lines: the most relevant line first, and inside it the most relevant items.
      const run: string[] = [];
      while (i < lines.length && lines[i].trim() && !isHeading(lines[i]) && !isBullet(lines[i])) run.push(lines[i++]);
      const sorted = run.map((l) => {
        const m = l.match(/^([^:]{1,40}:\s*)(.*)$/);
        const head = m ? m[1] : "";
        const body = m ? m[2] : l;
        const sep = body.includes("|") ? " | " : body.includes(",") ? ", " : "";
        if (!sep) return l;
        const items = body.split(sep.trim()).map((x) => x.trim()).filter(Boolean);
        return head + byHits(items, (x) => hits(x, terms)).join(sep);
      });
      const isLanguages = (l: string) => /^(languages?|soft skills)\s*:/i.test(l.trim());
      const main = sorted.filter((l) => !isLanguages(l));
      out.push(...byHits(main, (l) => hits(l, terms)), ...sorted.filter(isLanguages));
      continue;
    }
    out.push(line);
    i++;
  }
  return out.join("\n");
}
