import { structureResume } from "@/lib/structure";
import { jsonRoute, requireResume } from "@/lib/api";

export const maxDuration = 60;

// Body: { text } → the resume split into profile sections, for the user to check.
export const POST = jsonRoute((b) => structureResume(requireResume(b.text)));
