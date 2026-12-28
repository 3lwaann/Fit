import { jsonRoute } from "@/lib/api";
import { imageAsDataUrl } from "@/lib/logoFind";
import { isProfilePhoto } from "@/lib/personPhoto";

export const maxDuration = 15;

// Body: { url }. Returns { photo: data URL or null }. Only fetches LinkedIn profile pictures.
export const POST = jsonRoute(async (b) => ({ photo: typeof b.url === "string" && isProfilePhoto(b.url) ? await imageAsDataUrl(b.url, 0, 2_000_000) : null }));
