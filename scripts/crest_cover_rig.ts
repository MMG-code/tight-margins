// Which clubs in the game show a real crest, and do the files exist?
// Run: npx tsx scripts/crest_cover_rig.ts
import { existsSync } from "node:fs";
import * as M from "../client/src/career";
import { crestSrc } from "../client/src/crests";

const c = M.newCareer("Rig", "Aston Villa", 2024);
const byLeague: Record<string, { real: string[]; shield: string[] }> = {};
let missing = 0;
for (const [name, club] of Object.entries(c.clubs)) {
  const l = (club as { league: string }).league;
  const b = (byLeague[l] ??= { real: [], shield: [] });
  const src = crestSrc(name);
  if (src) {
    b.real.push(name);
    const file = "client/public/" + src.replace(/^\.\//, "").replace(/^\//, "");
    if (!existsSync(file) && !existsSync(file.replace("client/public/crests/", "client/public/crests/"))) { missing++; console.log("MISSING FILE", name, src); }
  } else b.shield.push(name);
}
for (const [l, b] of Object.entries(byLeague)) console.log(`${l.padEnd(4)} real ${String(b.real.length).padStart(2)} / ${b.real.length + b.shield.length}${b.shield.length ? `   shield: ${b.shield.join(", ")}` : ""}`);
console.log(missing ? `${missing} missing files` : "all referenced crest files exist");
process.exit(missing ? 1 : 0);
