import { jsPDF } from "jspdf";

// ─── Plain text → clean, ATS-friendly PDF ───────────────────────────────────
// One column, real selectable text, a standard font, simple headings and bullets.
// No tables, images or columns, so resume filters can read every word.

const PAGE = { w: 595.28, h: 841.89 }; // A4 in points
/** Normal and slightly tighter page. The tighter one is used only when it saves a CV from running onto one more page. */
interface Fit {
  margin: number;
  scale: number;
}
const NORMAL: Fit = { margin: 54, scale: 1 };
const TIGHT: Fit = { margin: 46, scale: 0.95 };

const SECTION_WORDS =
  /^(summary|professional summary|profile|about me|objective|experience|work experience|professional experience|employment|employment history|education|skills|key skills|technical skills|core skills|core competencies|projects|certifications|certificates|licenses|languages|awards|honors|achievements|volunteer|volunteering|activities|leadership|interests|courses|training|publications|references)\s*:?$/i;

/** Swap characters the built-in PDF font can't draw for close plain versions. */
export function plain(text: string): string {
  return text
    .replace(/[‘’‛′]/g, "'")
    .replace(/[“”″]/g, '"')
    .replace(/[–—−]/g, "-")
    .replace(/…/g, "...")
    .replace(/ /g, " ")
    .replace(/\*\*|__/g, "")
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/[^\n\x20-\x7E¡-ÿ]/g, "");
}

export type LineKind = "name" | "contact" | "heading" | "role" | "bullet" | "text" | "blank";

/** Decide how each line of a resume should look. Exported for tests. */
/** The name at the top of a resume, cleaned and in capitals: "ali_nadeer" → "ALI NADEER". */
export function resumeName(raw: string): string {
  return raw
    .replace(/[_]+/g, " ")
    .replace(/(\p{L})\.(?=\p{L}{2})/gu, "$1 ") // "ali.nadeer" → "ali nadeer", but keeps "J. Smith"
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleUpperCase();
}

export function classify(lines: string[]): { kind: LineKind; text: string }[] {
  const out: { kind: LineKind; text: string }[] = [];
  let seenName = false;
  let seenHeading = false;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      out.push({ kind: "blank", text: "" });
      continue;
    }
    if (!seenName) {
      seenName = true;
      out.push({ kind: "name", text: resumeName(line) });
      continue;
    }
    const letters = line.replace(/[^A-Za-z]/g, "");
    const isHeading =
      line.length <= 42 &&
      !/[.,;]$/.test(line) &&
      (SECTION_WORDS.test(line) || (letters.length >= 3 && letters === letters.toUpperCase() && !line.includes("|") && !/@|\d{3}/.test(line)));
    if (isHeading) {
      seenHeading = true;
      out.push({ kind: "heading", text: line.replace(/:$/, "").toUpperCase() });
      continue;
    }
    if (!seenHeading) {
      out.push({ kind: "contact", text: line });
      continue;
    }
    const bullet = line.match(/^[-•*▪‣○·]\s*(.+)$/);
    if (bullet) {
      out.push({ kind: "bullet", text: bullet[1] });
      continue;
    }
    // "Data Analytics: SQL | Python" is a skills line, not a role.
    if (/^[A-Za-z][A-Za-z &/+-]{1,38}:\s/.test(line)) {
      out.push({ kind: "text", text: line });
      continue;
    }
    const looksLikeRole =
      line.includes(" | ") ||
      /\b(19|20)\d{2}\s*[-–to]+\s*((19|20)\d{2}|present|current|now)\b/i.test(line) ||
      /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(19|20)\d{2}\b/i.test(line);
    out.push({ kind: looksLikeRole && line.length < 120 ? "role" : "text", text: line });
  }
  return out;
}

/** The few jsPDF calls the writer needs. The page preview gives the same calls its own canvas. */
type Canvas = Pick<jsPDF, "addPage" | "setFont" | "setFontSize" | "setTextColor" | "splitTextToSize" | "getTextWidth" | "text" | "setDrawColor" | "setLineWidth" | "line">;

function writer(doc: Canvas, fit: Fit) {
  const M = fit.margin;
  const WIDTH = PAGE.w - M * 2;
  const SIZE = 10.5 * fit.scale;
  let y = M;
  const ensure = (h: number) => {
    if (y + h > PAGE.h - M) {
      doc.addPage();
      y = M;
    }
  };
  const style = (size: number, bold = false, color = 20) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(color);
  };
  const write = (text: string, opts: { size: number; bold?: boolean; color?: number; indent?: number; gap?: number; lead?: number }) => {
    style(opts.size, opts.bold, opts.color);
    const indent = opts.indent ?? 0;
    const lead = opts.lead ?? opts.size * 1.35;
    const wrapped = doc.splitTextToSize(text, WIDTH - indent) as string[];
    for (const w of wrapped) {
      ensure(lead);
      doc.text(w, M + indent, y + opts.size);
      y += lead;
    }
    y += opts.gap ?? 0;
  };
  return {
    write,
    at: () => y,
    size: SIZE,
    space: (h: number) => (y += h * fit.scale),
    rule: () => {
      ensure(6);
      doc.setDrawColor(180);
      doc.setLineWidth(0.6);
      doc.line(M, y, PAGE.w - M, y);
      y += 6;
    },
    bullet: (text: string) => {
      style(SIZE);
      ensure(14);
      doc.text("•", M + 4, y + SIZE);
      write(text, { size: SIZE, indent: 16, gap: 1 });
    },
    /** "Analyst | Acme | Manama | 2022 - 2023": title in bold, dates on the right, all on one line when it fits. */
    role: (text: string) => {
      const parts = text.split(/\s*\|\s*/).filter(Boolean);
      const dates = parts.length > 1 && /\b(19|20)\d{2}\b|\bpresent\b/i.test(parts[parts.length - 1]) ? parts.pop()! : "";
      const [title, ...rest] = parts;
      const tail = rest.length ? ` | ${rest.join(" | ")}` : "";
      style(SIZE, true);
      const titleW = doc.getTextWidth(title);
      style(SIZE);
      const tailW = tail ? doc.getTextWidth(tail) : 0;
      const datesW = dates ? doc.getTextWidth(dates) : 0;
      if (titleW + tailW + (datesW ? datesW + 14 : 0) > WIDTH) return write(text, { size: SIZE, bold: true, gap: 1 });
      const lead = SIZE * 1.35;
      // A role's title never sits alone at the bottom of a page.
      ensure(lead * 2);
      style(SIZE, true);
      doc.text(title, M, y + SIZE);
      style(SIZE);
      if (tail) doc.text(tail, M + titleW, y + SIZE);
      if (dates) {
        style(SIZE, false, 70);
        doc.text(dates, PAGE.w - M - datesW, y + SIZE);
      }
      y += lead + 1;
    },
    /** "Tools: Excel | Jira" with the label in bold. */
    labelled: (label: string, body: string) => {
      const lead = SIZE * 1.35;
      style(SIZE, true);
      const w = doc.getTextWidth(`${label}: `);
      style(SIZE);
      const first = (doc.splitTextToSize(body, WIDTH - w) as string[])[0] ?? "";
      const rest = body.slice(first.length).trim();
      ensure(lead);
      style(SIZE, true);
      doc.text(`${label}:`, M, y + SIZE);
      style(SIZE);
      doc.text(first, M + w, y + SIZE);
      y += lead;
      if (rest) write(rest, { size: SIZE });
      y += 2;
    },
  };
}
/** Build a resume PDF from plain resume text. */
export function resumeToPdf(text: string, title = "Resume"): Blob {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  doc.setProperties({ title, creator: "JobTrak" });
  drawResume(doc, text, layout(text).fit);
  return doc.output("blob");
}

/** Lays the resume out on a canvas and returns how far down the last page it got. */
function drawResume(doc: Canvas, text: string, fit: Fit, onLine?: (i: number) => void): number {
  const w = writer(doc, fit);
  const k = fit.scale;
  const items = classify(plain(text).split("\n"));
  let prev: LineKind = "blank";
  items.forEach((it, i) => {
    onLine?.(i);
    switch (it.kind) {
      case "blank":
        if (prev !== "blank" && prev !== "heading") w.space(4);
        break;
      case "name":
        w.write(it.text, { size: 20 * k, bold: true, gap: 2 });
        break;
      case "contact":
        w.write(it.text, { size: 10 * k, color: 70, gap: 0 });
        break;
      case "heading":
        w.space(prev === "contact" || prev === "name" ? 10 : 8);
        w.write(it.text, { size: 11.5 * k, bold: true, gap: 1 });
        w.rule();
        break;
      case "role":
        if (prev === "bullet" || prev === "text") w.space(4);
        w.role(it.text);
        break;
      case "bullet":
        w.bullet(it.text);
        break;
      case "text": {
        const m = it.text.match(/^([A-Za-z][A-Za-z &/+-]{1,38}):\s+(.+)$/);
        if (m) w.labelled(m[1], m[2]);
        else w.write(it.text, { size: w.size, gap: 2 });
        break;
      }
    }
    prev = it.kind;
  });
  return w.at();
}

/** Build a simple letter PDF (cover letters). */
export function letterToPdf(text: string, title = "Cover letter"): Blob {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  doc.setProperties({ title, creator: "JobTrak" });
  drawLetter(doc, text, NORMAL);
  return doc.output("blob");
}

function drawLetter(doc: Canvas, text: string, fit: Fit, onLine?: (i: number) => void): number {
  const w = writer(doc, fit);
  plain(text)
    .split(/\n\s*\n/)
    .forEach((para, i) => {
      onLine?.(i);
      w.write(para.replace(/\s*\n\s*/g, " ").trim(), { size: 11, lead: 16, gap: 10 });
    });
  return w.at();
}

// ─── The same layout, without a PDF ─────────────────────────────────────────
// Used to measure how much room a CV takes and to show it on screen exactly as it will print.

export interface PageMark {
  text: string;
  x: number;
  y: number;
  size: number;
  bold: boolean;
  gray: number;
  width: number;
  /** Which line of the resume text this belongs to. */
  line: number;
}
export interface Layout {
  pages: { marks: PageMark[]; rules: number[] }[];
  /** 1 is exactly one full page, 1.2 runs onto a second. */
  length: number;
  fit: Fit;
}
export const PAGE_SIZE = PAGE;

let ruler: jsPDF | null = null;
const wraps = new Map<string, string[]>();
const widths = new Map<string, number>();

/** The page or pages for a text, tightened a little when that saves a page. */
export function layout(text: string, letter = false): Layout {
  const normal = layOut(text, letter, NORMAL);
  const over = normal.length % 1;
  if (letter || normal.length <= 1 || over === 0 || over > 0.2) return normal;
  const tight = layOut(text, letter, TIGHT);
  return tight.length <= Math.floor(normal.length) ? tight : normal;
}

function layOut(text: string, letter: boolean, fit: Fit): Layout {
  ruler ??= new jsPDF({ unit: "pt", format: "a4" });
  const real = ruler;
  const pages: Layout["pages"] = [{ marks: [], rules: [] }];
  let font = "normal";
  let size = 10;
  let gray = 20;
  let line = 0;
  const use = () => {
    real.setFont("helvetica", font);
    real.setFontSize(size);
  };
  // Measuring is the slow part and most lines repeat between tries, so remember it.
  const remember = <T,>(map: Map<string, T>, key: string, make: () => T): T => {
    let hit = map.get(key);
    if (hit === undefined) {
      use();
      hit = make();
      if (map.size > 6000) map.clear();
      map.set(key, hit);
    }
    return hit;
  };
  const getTextWidth = (t: string) => remember(widths, `${font}|${size}|${t}`, () => real.getTextWidth(t));
  const canvas = {
    addPage: () => (pages.push({ marks: [], rules: [] }), real),
    setFont: (_: string, style: string) => ((font = style), real),
    setFontSize: (n: number) => ((size = n), real),
    setTextColor: (n: number) => ((gray = n), real),
    setDrawColor: () => real,
    setLineWidth: () => real,
    getTextWidth,
    splitTextToSize: (t: string, width: number) => remember(wraps, `${font}|${size}|${width}|${t}`, () => real.splitTextToSize(t, width) as string[]),
    line: (_: number, y: number) => (pages[pages.length - 1].rules.push(y), real),
    text: (t: string, x: number, y: number) => {
      pages[pages.length - 1].marks.push({ text: t, x, y, size, bold: font === "bold", gray, width: getTextWidth(t), line });
      return real;
    },
  } as unknown as Canvas;
  const y = (letter ? drawLetter : drawResume)(canvas, text, fit, (i) => (line = i));
  return { pages, length: pages.length - 1 + (y - fit.margin) / (PAGE.h - fit.margin * 2), fit };
}

export const resumePages = (text: string) => layout(text).length;

export function downloadBlob(blob: Blob, fileName: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** "Ali Nadeer" → "ali_nadeer_cv.pdf" (or "ali_nadeer_cover_letter.pdf"). */
export function cvFileName(name: string, kind: "cv" | "cover_letter" = "cv"): string {
  const slug = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "_")
    .replace(/^_+|_+$/g, "");
  return `${slug ? `${slug}_` : ""}${kind}.pdf`;
}

/** The name line at the top of a resume, used when no name is set. */
export function nameFromResume(text: string): string {
  const first = text.split("\n").map((l) => l.trim()).find(Boolean) ?? "";
  // A name is short, has no digits, @ or separators.
  return first.length <= 40 && /^[\p{L} .'-]+$/u.test(first) && first.split(/\s+/).length <= 4 ? first : "";
}

/** "Data Analyst at Acme" → "Resume - Data Analyst - Acme.pdf" */
export function pdfName(kind: string, ...parts: string[]) {
  const clean = parts.map((p) => p.replace(/[^\w\s-]/g, "").trim()).filter(Boolean);
  return `${[kind, ...clean].join(" - ")}.pdf`;
}
