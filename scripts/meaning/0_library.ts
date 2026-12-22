// Writes the app's own skills and verbs to JSON for the training scripts. Run: npx tsx 0_library.ts
import { writeFileSync } from "fs";
import { FAMILIES } from "../../src/lib/library/roles";
import { SKILLS, wordsOf } from "../../src/lib/library/skills";
import { VERB_LIST } from "../../src/lib/library/verbs";

const words = new Set<string>();
for (const k of SKILLS) for (const f of k.forms) for (const w of wordsOf(f)) words.add(w.low);
for (const v of VERB_LIST) for (const w of [v.base, v.past, v.ing]) words.add(w);
for (const f of FAMILIES) for (const w of wordsOf(`${f.name} ${f.goal}`)) words.add(w.low);
writeFileSync("libwords.json", JSON.stringify(Array.from(words)));
writeFileSync("libskills.json", JSON.stringify(SKILLS.map((k) => ({ name: k.name, names: k.names, forms: k.forms, group: k.group }))));
