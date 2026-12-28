import { jsonRoute } from "@/lib/api";
import { findPerson } from "@/lib/personFind";

export const maxDuration = 60;

// Body: { url, name? }. Suggests a role and company from a web search, or says none was found.
export const POST = jsonRoute((b) => findPerson(typeof b.url === "string" ? b.url : "", typeof b.name === "string" ? b.name : ""));
