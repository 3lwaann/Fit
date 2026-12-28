// Finds a person's photo among what was copied from their LinkedIn profile, and makes it small.
// The app never opens the profile. It only fetches the one picture the copied page pointed to.

/** A profile picture on LinkedIn's own image server, and nothing else. */
export function isProfilePhoto(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname === "media.licdn.com" && !u.port && !u.username && /\/profile-(?:display|framed)photo/i.test(u.pathname);
  } catch {
    return false;
  }
}

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const decode = (s: string) => s.replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, "&");
const attr = (tag: string, name: string) => decode(tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i"))?.slice(1).find((v) => v !== undefined) ?? "");
const width = (url: string) => Number(url.match(/_(\d{2,4})_\d{2,4}/)?.[1] ?? 0);

/** Which picture it is, whatever its size: the same photo is often on a page several times. */
const photoId = (url: string) => url.match(/\/image\/(?:v2\/)?([^/]+)/)?.[1] ?? url;
const wordsOf = (s: string) => plain(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
// Labels like "profile photo" or "view profile" don't say whose picture it is.
const GENERIC = new Set("a s the of view open opens to work opentowork hiring profile photo picture image avatar user member display your in new tab window".split(" "));

export interface FoundPhotos {
  /** The person's own photo, or "" when unsure. */
  url: string;
  /** Pictures it could be, best first, for the person to choose from. */
  options: string[];
}

/** Looks for someone's photo in a copied page. The page also holds your photo and other people's,
 *  so it needs their name on it, or to be the only big one without a name. */
export function findPhotos(html: string, person: string): FoundPhotos {
  const best = new Map<string, { url: string; label: string[] }>();
  for (const tag of html.match(/<img\b[^>]*>/gi) ?? []) {
    const url = [attr(tag, "src"), attr(tag, "data-delayed-url")].find(isProfilePhoto);
    if (!url) continue;
    const old = best.get(photoId(url));
    const label = [...(old?.label ?? []), ...wordsOf(`${attr(tag, "alt")} ${attr(tag, "title")} ${attr(tag, "aria-label")}`)].filter((w) => !GENERIC.has(w));
    best.set(photoId(url), { url: old && width(old.url) >= width(url) ? old.url : url, label });
  }
  const all = Array.from(best.values()).sort((a, b) => width(b.url) - width(a.url));
  const name = wordsOf(person);
  const named = name.length ? all.filter((i) => name.every((w) => i.label.includes(w))) : [];
  const big = all.filter((i) => !i.label.length && width(i.url) >= 200);
  return { url: named[0]?.url ?? (big.length === 1 ? big[0].url : ""), options: all.slice(0, 6).map((i) => i.url) };
}

/** Shrinks a picture to a small square, a few KB, so it can be kept with the person. Browser only. */
export async function shrinkPhoto(src: string, size = 112): Promise<string> {
  const img = new Image();
  if (src.startsWith("https:")) img.crossOrigin = "anonymous"; // or the canvas can't be read
  img.src = src;
  await img.decode();
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  if (!side) return "";
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d");
  if (!c) return "";
  c.fillStyle = "#fff";
  c.fillRect(0, 0, size, size);
  // Tall pictures are cut nearer the top, where the face is.
  c.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 4, side, side, 0, 0, size, size);
  return canvas.toDataURL("image/jpeg", 0.85);
}
