import mammoth from "mammoth";

// ─── Resume file parsing ─────────────────────────────────────────────────────

export async function extractResumeText(buffer: Buffer, fileName: string): Promise<string> {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".pdf")) {
    // pdf-parse runs demo code if imported via its index; import the lib entry directly.
    const pdfParse = (await import("pdf-parse/lib/pdf-parse.js")).default as (
      b: Buffer,
    ) => Promise<{ text: string }>;
    const result = await pdfParse(buffer);
    return cleanup(result.text);
  }
  if (lower.endsWith(".docx")) {
    const result = await mammoth.extractRawText({ buffer });
    return cleanup(result.value);
  }
  if (lower.endsWith(".txt") || lower.endsWith(".md")) {
    return cleanup(buffer.toString("utf-8"));
  }
  throw new Error(`Unsupported file type: ${fileName}. Use PDF, DOCX, TXT, or paste text directly.`);
}

function cleanup(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}
