import { researchCompany } from "@/lib/research";
import { jsonRoute } from "@/lib/api";

export const maxDuration = 60;

// Body: { company, jobTitle }
export const POST = jsonRoute((b) => researchCompany(b.company ?? "", b.jobTitle ?? ""));
