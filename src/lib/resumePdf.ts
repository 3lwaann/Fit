import { jsPDF } from "jspdf";

// ─── Plain text → clean, ATS-friendly PDF ───────────────────────────────────
// One column, real selectable text, a standard font, simple headings and bullets.
// No tables, images or columns, so resume filters can read every word.

const PAGE = { w: 595.28, h: 841.89 }; // A4 in points
const M = 54; // margins
const WIDTH = PAGE.w - M * 2;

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

function writer(doc: jsPDF) {
  let y = M;
  const ensure = (h: number) => {
    if (y + h > PAGE.h - M) {
      doc.addPage();
      y = M;
    }
  };
  const write = (text: string, opts: { size: number; bold?: boolean; color?: number; indent?: number; gap?: number; lead?: number }) => {
    doc.setFont("helvetica", opts.bold ? "bold" : "normal");
    doc.setFontSize(opts.size);
    doc.setTextColor(opts.color ?? 20);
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
    space: (h: number) => (y += h),
    rule: () => {
      ensure(6);
      doc.setDrawColor(180);
      doc.setLineWidth(0.6);
      doc.line(M, y, PAGE.w - M, y);
      y += 6;
    },
    bullet: (text: string) => {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10.5);
      ensure(14);
      doc.setTextColor(20);
      doc.text("•", M + 4, y + 10.5);
      write(text, { size: 10.5, indent: 16, gap: 1 });
    },
  };
}

/** Build a resume PDF from plain resume text. */
export function resumeToPdf(text: string, title = "Resume"): Blob {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  doc.setProperties({ title, creator: "JobTrak" });
  const w = writer(doc);
  const items = classify(plain(text).split("\n"));
  let prev: LineKind = "blank";
  for (const it of items) {
    switch (it.kind) {
      case "blank":
        if (prev !== "blank" && prev !== "heading") w.space(4);
        break;
      case "name":
        w.write(it.text, { size: 20, bold: true, gap: 2 });
        break;
      case "contact":
        w.write(it.text, { size: 10, color: 70, gap: 0 });
        break;
      case "heading":
        w.space(prev === "contact" || prev === "name" ? 10 : 8);
        w.write(it.text, { size: 11.5, bold: true, gap: 1 });
        w.rule();
        break;
      case "role":
        if (prev === "bullet" || prev === "text") w.space(4);
        w.write(it.text, { size: 10.5, bold: true, gap: 1 });
        break;
      case "bullet":
        w.bullet(it.text);
        break;
      case "text":
        w.write(it.text, { size: 10.5, gap: 2 });
        break;
    }
    prev = it.kind;
  }
  return doc.output("blob");
}

/** Build a simple letter PDF (cover letters). */
export function letterToPdf(text: string, title = "Cover letter"): Blob {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  doc.setProperties({ title, creator: "JobTrak" });
  const w = writer(doc);
  for (const para of plain(text).split(/\n\s*\n/)) {
    w.write(para.replace(/\s*\n\s*/g, " ").trim(), { size: 11, lead: 16, gap: 10 });
  }
  return doc.output("blob");
}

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
