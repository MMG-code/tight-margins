// Write kit colours from the existing clubStyle table into club-meta.json.
import { readFileSync, writeFileSync } from "node:fs";
import { clubStyle } from "../client/src/Badge";

const path = new URL("../client/src/data/club-meta.json", import.meta.url);
const meta = JSON.parse(readFileSync(path, "utf8")) as {
  clubs: Record<string, { name: string; primary: string; secondary: string; aliases?: string[] }>;
  alias: Record<string, string>;
};

for (const club of Object.values(meta.clubs)) {
  const style = clubStyle(club.name);
  club.primary = style.primary;
  club.secondary = style.secondary;
}

writeFileSync(path, JSON.stringify(meta, null, 1) + "\n");
console.log(`coloured ${Object.keys(meta.clubs).length} clubs`);
