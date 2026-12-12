// Turn a browser's user-agent text into a short name like "iPhone · Safari".

export function describeDevice(ua: string | null | undefined): string {
  const s = ua ?? "";
  if (!s.trim()) return "Unknown device";
  const os = /iPhone/.test(s)
    ? "iPhone"
    : /iPad/.test(s) || (/Macintosh/.test(s) && /Mobile\//.test(s))
      ? "iPad"
      : /Android/.test(s)
        ? /Mobile/.test(s)
          ? "Android phone"
          : "Android tablet"
        : /Windows/.test(s)
          ? "Windows"
          : /CrOS/.test(s)
            ? "Chromebook"
            : /Mac OS X|Macintosh/.test(s)
              ? "Mac"
              : /Linux/.test(s)
                ? "Linux"
                : "";
  const browser = /Edg(e|A|iOS)?\//.test(s)
    ? "Edge"
    : /OPR\/|Opera/.test(s)
      ? "Opera"
      : /SamsungBrowser/.test(s)
        ? "Samsung Internet"
        : /FxiOS|Firefox\//.test(s)
          ? "Firefox"
          : /CriOS|Chrome\//.test(s)
            ? "Chrome"
            : /Safari\//.test(s)
              ? "Safari"
              : /node|undici|curl|python|Go-http|okhttp|axios/i.test(s)
                ? "App or script"
                : "";
  return [os, browser].filter(Boolean).join(" · ") || "Unknown device";
}

/** The Supabase session id inside a sign-in token, or null. */
export function sessionIdFromToken(token: string | null | undefined): string | null {
  try {
    const part = (token ?? "").split(".")[1];
    if (!part) return null;
    const json = typeof atob === "function" ? atob(part.replace(/-/g, "+").replace(/_/g, "/")) : Buffer.from(part, "base64url").toString();
    const id = JSON.parse(json).session_id;
    return typeof id === "string" ? id : null;
  } catch {
    return null;
  }
}
