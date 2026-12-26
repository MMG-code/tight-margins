// Player photos: every file exists, every licence allows reuse, and nobody
// wears a namesake's face. A photo under a name that several players share
// must say which game ids it belongs to.
import { existsSync, readFileSync } from "node:fs";
import * as G from "../client/src/game";
import champ from "../client/src/data/championship.json";
import lower from "../client/src/data/leagues.json";
import { photoFor, playerSlug, remember } from "../client/src/PlayerPhoto";

let checks = 0; const bad: string[] = [];
const ok = (t: boolean, m: string) => { checks++; if (!t) bad.push(m); };
interface E { name: string; file: string; ids?: string[]; licence?: string; source_url?: string }
const root = new URL("../client/", import.meta.url).pathname;
const read = (f: string): Record<string, E> => JSON.parse(readFileSync(root + f, "utf8")).players;

async function main() {
  await G.loadExtraLeagues();
  const all = read("public/art/players/player-imagery.json"), pl = read("src/data/pl-player-imagery.json");
  const photos: Record<string, E> = { ...pl, ...all };

  // Who shares a name: the same name with a different birthday. One man can have two birthdays on file under one id.
  const people = new Map<string, Map<string, string>>(); // slug -> id -> birthday
  const add = (id: string, n: string, d: string) => { const k = playerSlug(n); if (!people.has(k)) people.set(k, new Map()); const m = people.get(k)!; if (!m.has(id)) m.set(id, d); };
  for (const p of G.allPlayers()) add(p.i, p.n, p.d ?? "");
  for (const src of [champ, lower]) for (const [id, p] of Object.entries(src.players as Record<string, { n: string; d?: string }>)) add(id, p.n, p.d ?? "");

  for (const [k, e] of Object.entries(photos)) {
    ok(existsSync(`${root}public/${e.file}`), `${k}: file missing ${e.file}`);
    const l = e.licence ?? "";
    ok(/^(cc0|cc[ -]by([ -]sa)?[ -]\d|public domain|pd|gfdl|fal|ogl|european parliament|copyrighted free use|attribution|ЈВ|no restrictions)/i.test(l) && !/[ -](nc|nd)\b/i.test(l), `${k}: licence "${l}"`);
    ok(!/\.svg$/i.test(e.source_url ?? ""), `${k}: a drawing or a badge, not a photo`);
  }

  remember(photos);
  let shared = 0;
  for (const ids of people.values()) if (new Set(ids.values()).size > 1) {
    const [name] = [...people.entries()].find(([, v]) => v === ids)!;
    const seen = new Map<string, string>(); // photo -> birthday
    for (const [id, born] of ids) {
      const src = photoFor(name, id)?.src; if (!src) continue;
      const other = seen.get(src);
      ok(other === undefined || other === born || photos[name]?.ids?.includes(id) === true, `${name}: one photo for the players born ${other} and ${born}`);
      seen.set(src, born); shared++;
    }
  }
  console.log(`${Object.keys(photos).length} photos, ${shared} shown under a shared name`);
  for (const b of bad.slice(0, 40)) console.log("  " + b);
  console.log(`photos rig: ${checks} checks, ${bad.length} issues`);
  if (bad.length) process.exit(1);
}
void main();
