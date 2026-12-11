import mammoth from "mammoth";
import * as cheerio from "cheerio";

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

// ─── JD URL fetching ─────────────────────────────────────────────────────────
// Best-effort: fetch the page and extract readable text. If it fails or returns
// almost nothing, the caller asks the user to paste the JD — we never invent content.

export async function fetchJdFromUrl(url: string): Promise<string> {
  let res: Response;
  try {
    res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; FitCheck/1.0; local resume analyzer)",
        Accept: "text/html,application/xhtml+xml",
      },
      redirect: "follow",
    });
  } catch (e) {
    throw new Error(`Could not reach that URL (${(e as Error).message}). Please paste the job description text instead.`);
  }

  if (!res.ok) {
    throw new Error(`Fetch failed with status ${res.status}. Please paste the job description text instead.`);
  }

  const html = await res.text();
  const $ = cheerio.load(html);
  $("script, style, nav, header, footer, noscript, svg, iframe").remove();

  // Prefer the most text-dense container.
  const candidates = ["main", "article", '[role="main"]', "body"];
  let best = "";
  for (const sel of candidates) {
    const text = cleanup($(sel).text());
    if (text.length > best.length) best = text;
  }

  if (best.trim().length < 200) {
    throw new Error(
      "Couldn't extract enough job-description text from that page (it may be JavaScript-rendered or behind a login). Please paste the text instead.",
    );
  }
  return best;
}

function cleanup(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}
