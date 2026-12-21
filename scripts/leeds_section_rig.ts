// Leeds section rig: manifest/pool/validity over the supplement.
// Run: npx tsx scripts/leeds_section_rig.ts
import {
  loadLeeds, leedsSeasons, leedsSquad, leedsDuelPool, leedsSpanStarts,
  leedsGuessWhoIds, leedsManagerStart, leedsPlayerCount, leedsSelection,
} from "../client/src/leeds";

let checks = 0, issues = 0;
const ok = (cond: boolean, msg: string) => { checks++; if (!cond) { issues++; console.log("ISSUE:", msg); } };

await loadLeeds();
const seasons = leedsSeasons();
ok(seasons.length === 31, `31 seasons 1995-2025, got ${seasons.length}`);
ok(seasons[0]?.year === 1995 && seasons[30]?.year === 2025, "season range");
ok(leedsPlayerCount() === 384, `384 players, got ${leedsPlayerCount()}`);
ok(seasons.reduce((a, m) => a + m.count, 0) === 851, "851 player-seasons");
for (const m of seasons) {
  ok(m.count >= 20 && m.count <= 40, `${m.label} squad ${m.count}`);
  ok(m.byPos.G + m.byPos.D + m.byPos.M + m.byPos.F === m.count, `${m.label} byPos sums`);
  ok(leedsSquad(m.year).length === m.count, `${m.label} squad joins`);
  ok(m.inPool <= m.count && m.priced <= m.count, `${m.label} counts sane`);
  ok(m.managerStart === (m.year >= 2000 && m.year <= 2024), `${m.label} managerStart`);
}
const bielsa = leedsSquad(2020);
ok(bielsa.some((p) => p.name === "Patrick Bamford" && p.row.goals === 17), "Bamford 2020/21 17 goals");
ok(leedsDuelPool(2000, "F").length >= 2, "2000/01 forwards for a seven");
ok(leedsGuessWhoIds().length === 348, `348 guessable ids, got ${leedsGuessWhoIds().length}`);
ok(leedsGuessWhoIds(2020).length === 23, "2020/21 guessable squad");
const spans7 = leedsSpanStarts(7), spans11 = leedsSpanStarts(11);
ok(spans7.length > 0, `Leeds-only 7-a-side spans exist: ${spans7.join(",")}`);
console.log("Leeds-only span starts 7-a-side:", spans7.join(" ") || "none");
console.log("Leeds-only span starts 11-a-side:", spans11.join(" ") || "none");
console.log("Duel-viable years 7:", seasons.filter((m) => m.duelViable[7]).length,
  "11:", seasons.filter((m) => m.duelViable[11]).length);
const mgr = leedsManagerStart(2019);
ok(mgr?.club === "Leeds United" && mgr.league === "CH", "2019/20 Leeds Championship start");
ok(leedsManagerStart(1995) === null, "1995 not a manager start");
ok(leedsSelection(2001).club === "Leeds United", "selection shape");
console.log(`leeds_section_rig: ${checks} checks, ${issues} issues`);
if (issues) process.exit(1);
