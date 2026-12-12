// Postel's law: be generous with what people paste. Accepts "linkedin.com/jobs/1",
// "<https://…>", share text with a link inside it, or a link missing "https://".

const HOST = /^(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?(?:[/?#]\S*)?$/i;

/** Returns a clean https link, or null when the text holds no link. */
export function toUrl(raw: string): string | null {
  let s = (raw ?? "").trim();
  if (!s) return null;
  // Share text often wraps the link in words: pick the first link-looking piece.
  const found = s.match(/https?:\/\/[^\s<>"']+/i) ?? s.match(/(?:^|\s)((?:www\.)?(?:[a-z0-9-]+\.)+[a-z]{2,}\/[^\s<>"']*)/i);
  if (found) s = (found[1] ?? found[0]).trim();
  s = s.replace(/^[<("'\s]+|[>)"'.,;\s]+$/g, "");
  if (!/^https?:\/\//i.test(s)) {
    if (/^\/\//.test(s)) s = s.slice(2);
    if (!HOST.test(s)) return null;
    s = `https://${s}`;
  }
  try {
    const u = new URL(s);
    if (!u.hostname.includes(".")) return null;
    return u.toString();
  } catch {
    return null;
  }
}
