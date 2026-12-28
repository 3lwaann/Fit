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

/** The person's own photo in a copied page. The page also holds your photo and other people's,
 *  so it needs their name on it, or to be the only big one. Returns "" when unsure. */
export function findPhotoUrl(html: string, person: string): string {
  const all = (html.match(/<img\b[^>]*>/gi) ?? [])
    .map((tag) => ({ url: attr(tag, "src"), label: plain(`${attr(tag, "alt")} ${attr(tag, "title")} ${attr(tag, "aria-label")}`) }))
    .filter((i) => isProfilePhoto(i.url));
  const name = plain(person).trim();
  const named = name ? all.filter((i) => ` ${i.label.replace(/[^\p{L}\p{N}]+/gu, " ")} `.includes(` ${name.replace(/[^\p{L}\p{N}]+/gu, " ")} `)) : [];
  if (named.length) return named.sort((a, b) => width(b.url) - width(a.url))[0].url;
  const big = Array.from(new Set(all.filter((i) => !i.label.trim() && width(i.url) >= 200).map((i) => i.url)));
  return big.length === 1 ? big[0] : "";
}

/** Shrinks a picture to a small square, a few KB, so it can be kept with the person. Browser only. */
export async function shrinkPhoto(src: string, size = 112): Promise<string> {
  const img = new Image();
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
