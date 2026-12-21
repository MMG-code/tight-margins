// Every top-four club name in the player file either has a real crest on disk
// or is a known stray from outside those leagues. Crest files must be real images.
import { readFileSync, statSync } from "node:fs";
import { execSync } from "node:child_process";

const root = new URL("..", import.meta.url);
const meta = JSON.parse(readFileSync(new URL("client/src/data/club-meta.json", root), "utf8")) as {
  leagues: Record<string, { file: string }>;
  clubs: Record<string, { name: string; file: string; league: string; stadium: string; founded: number | null; primary: string }>;
  alias: Record<string, string>;
};
const players = JSON.parse(readFileSync(new URL("client/src/data/players.json", root), "utf8")) as {
  players: { s: Record<string, unknown[]> }[];
};

const NOISE = new Set([
  "Beşiktaş Jimnastik Kulübü", "Celtic", "Dijon FCO", "FC Girondins Bordeaux", "FC Lorient",
  "Gil Vicente", "KAA Gent", "Lille", "Lyon", "Marseille", "Monaco", "PSV Eindhoven",
  "SL Benfica", "Stade Rennais", "Trabzonspor", "Yeni Malatyaspor",
]);

function norm(s: string): string {
  return s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/&/g, " and ").replace(/'/g, "")
    .replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();
}

let fail = 0;
const bad = (msg: string) => { fail++; console.error("FAIL", msg); };

const seen = new Set<string>();
let matched = 0;
for (const p of players.players) {
  for (const row of Object.values(p.s)) {
    const league = String(row[10] ?? "");
    if (league !== "PL" && league !== "ES" && league !== "DE" && league !== "IT") continue;
    const club = String(row[1] ?? "");
    if (!club || seen.has(club)) continue;
    seen.add(club);
    if (NOISE.has(club)) continue;
    const slug = meta.alias[norm(club)];
    if (!slug || !meta.clubs[slug]?.file) bad(`no crest for ${league} club ${club}`);
    else matched++;
  }
}

function checkImage(folder: string, file: string, label: string) {
  const path = new URL(`client/public/${folder}/${file}`, root);
  let size = 0;
  try { size = statSync(path).size; } catch { bad(`missing file ${label}`); return; }
  if (size < 400) bad(`${label} is tiny (${size} bytes)`);
  const kind = execSync(`file -b ${JSON.stringify(path.pathname)}`, { encoding: "utf8" });
  if (!/SVG|PNG|Web\/P|WebP|RIFF/.test(kind)) bad(`${label} is not an image (${kind.trim()})`);
}

for (const [slug, club] of Object.entries(meta.clubs)) {
  if (!club.file) bad(`${club.name} has no file`);
  else checkImage("crests", club.file, slug);
  if (!club.primary) bad(`${club.name} has no kit colour`);
  if (!club.stadium) bad(`${club.name} has no stadium`);
  if (!club.founded) bad(`${club.name} has no founded year`);
}
for (const [id, league] of Object.entries(meta.leagues)) {
  checkImage("leagues", league.file, id);
}

const withFile = Object.values(meta.clubs).filter((c) => c.file).length;
console.log(`crests ${withFile} clubs, ${Object.keys(meta.leagues).length} leagues, ${matched} game names matched, noise ${NOISE.size}`);
if (fail) {
  console.error(`${fail} problems`);
  process.exit(1);
}
console.log("crests rig ok");
