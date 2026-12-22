// League x surface matrix rig. Run: npx tsx scripts/league_options_rig.ts
// Mason 2026-12-21: every league must appear as a playable option.
// Asserts Duel (Classic + One-a-Season share setup), Draft Cup and
// Guess Who cover every league in ALL_LEAGUES end-to-end (pool depth,
// valid spans, budgets). Manager takeover and Daily Duel gaps are
// reported as KNOWN GAPS (engine/content lanes) and fail the rig if
// the gap list grows beyond the documented set.
import { readFileSync, existsSync } from "node:fs";
import {
  ALL_LEAGUES, ALL_PACK_IDS, CORE_LEAGUES, EXTRA_LEAGUES, FORMATIONS, TEAM_PACKS,
  LEAGUE_LABEL, LEAGUE_PACKS, eraBudget, loadExtraLeagues, validSpanStarts,
  type League,
} from "../client/src/game";
import { MIN_DEPTH, poolDepth } from "../client/src/draftcup";
import { candidatesOf, poolOf } from "../client/src/guesswho";
import { ALL_LEAGUES as MANAGER_LEAGUES, clubsForSeason } from "../client/src/career";

let fails = 0;
const ok = (cond: boolean, msg: string) => { if (!cond) { fails++; console.log(`FAIL ${msg}`); } };
const src = (f: string) => readFileSync(new URL(`../client/src/${f}`, import.meta.url), "utf8");

await loadExtraLeagues();

// Manifest and league lists agree; every league labelled.
ok(CORE_LEAGUES.length + EXTRA_LEAGUES.length === ALL_LEAGUES.length, "core+extra = all");
ok(ALL_LEAGUES.every((l) => CORE_LEAGUES.includes(l) || EXTRA_LEAGUES.includes(l)), "every league core or extra");
ok(LEAGUE_PACKS.map((p) => p.id).sort().join() === [...ALL_LEAGUES].sort().join(), "pack manifest = ALL_LEAGUES");
ok(ALL_LEAGUES.every((l) => !!LEAGUE_LABEL[l]), "every league labelled");
ok(LEAGUE_PACKS.every((p) => p.enabledByDefault), "every pack enabled by default");

// Surfaces render from the shared lists (so a new league appears everywhere).
ok(/CORE_LEAGUES\.map/.test(src("Duel.tsx")) && /EXTRA_LEAGUES/.test(src("Duel.tsx")) && /TEAM_PACKS\.map/.test(src("Duel.tsx")), "Duel setup maps club+core+extra");
ok(/CORE_LEAGUES\.map/.test(src("LeaguePicker.tsx")) && /EXTRA_LEAGUES/.test(src("LeaguePicker.tsx")) && /TEAM_PACKS\.map/.test(src("LeaguePicker.tsx")), "Draft Cup picker maps club+core+extra");
ok(/CORE_LEAGUES\.map/.test(src("GuessWho.tsx")) && /EXTRA_LEAGUES/.test(src("GuessWho.tsx")) && /TEAM_PACKS\.map/.test(src("GuessWho.tsx")), "Guess Who chips map club+core+extra");
ok(/M\.ALL_LEAGUES\.map/.test(src("Manager.tsx")), "Manager takeover maps career leagues");
ok(/TEAM_PACKS\.map/.test(src("Manager.tsx")), "Manager select-by-team tiles map team packs");
for (const pack of TEAM_PACKS) {
  const found = Object.values(clubsForSeason(2015)).some((list) => (list as string[]).includes(pack.careerClub));
  ok(found, `${pack.id} manager tile club ${pack.careerClub} playable in 2015`);
}

console.log("league | duel7 spans | duel11 spans | budget@mid | cup depth min | guess pool/cands | manager clubs@2015");
const managerGaps: string[] = [];
for (const lg of ALL_LEAGUES) {
  const s7 = validSpanStarts(ALL_PACK_IDS, [lg], FORMATIONS[7]);
  const s11 = validSpanStarts(ALL_PACK_IDS, [lg], FORMATIONS[11]);
  ok(s7.length > 0, `${lg} duel 7-a-side has a valid span alone`);
  ok(s11.length > 0, `${lg} duel 11-a-side has a valid span alone`);
  const mid = s7[Math.floor(s7.length / 2)] ?? 2010;
  const budget = eraBudget(mid, [lg], FORMATIONS[7]);
  ok(budget >= 3, `${lg} era budget sane (${budget})`);
  const cup = poolDepth(ALL_PACK_IDS, [lg]);
  ok(cup.thin.length === 0 && cup.min >= MIN_DEPTH, `${lg} Draft Cup depth min ${cup.min} >= ${MIN_DEPTH}`);
  const pool = poolOf({ leagues: [lg], eras: ALL_PACK_IDS });
  const cands = candidatesOf({ leagues: [lg], eras: ALL_PACK_IDS, difficulty: "medium" });
  ok(pool.length >= 100 && cands.length >= 30, `${lg} Guess Who pool ${pool.length} cands ${cands.length}`);
  const inManager = (MANAGER_LEAGUES as string[]).includes(lg);
  const clubs = inManager ? (clubsForSeason(2015) as Record<string, string[]>)[lg]?.length ?? 0 : 0;
  if (!inManager) managerGaps.push(lg);
  else ok(clubs >= 12, `${lg} manager clubs@2015 ${clubs}`);
  console.log(`${lg} | ${s7.length} (${s7[0]}-${s7[s7.length - 1]}) | ${s11.length} | £${budget}m | ${cup.min} | ${pool.length}/${cands.length} | ${inManager ? clubs : "NOT OFFERED"}`);
}

// Known gaps: manager takeover lacks PT/TR/BE/GR leagues. Team packs
// (LU) are not manager leagues; their club tile starts a career in
// whichever simulated league the club sits in that season. (Greek PR #24 and
// Polish pack will extend ALL_LEAGUES; they must join manager too or
// stay listed here). Fail if a new league silently misses manager.
const KNOWN_MANAGER_GAPS = ["PT", "TR", "BE", "GR", "PL2", "EK", "MLS", "LU"];
const unexpected = managerGaps.filter((l) => !KNOWN_MANAGER_GAPS.includes(l));
ok(unexpected.length === 0, `unexpected manager gaps: ${unexpected.join(",")}`);
console.log(`KNOWN GAP manager takeover not offered: ${managerGaps.join(", ") || "none"} (Claude engine + data chunk)`);

// Daily Duel lives on PR #25, not main: check its league sets if present.
const dailyPath = new URL("../client/src/daily.ts", import.meta.url);
if (existsSync(dailyPath)) {
  const daily = readFileSync(dailyPath, "utf8");
  const sets = daily.match(/LEAGUE_SETS[^=]*=\s*\[([\s\S]*?)\];/)?.[1] ?? "";
  const covered = ALL_LEAGUES.filter((l) => sets.includes(`"${l}"`));
  console.log(`Daily Duel league sets cover: ${covered.join(", ")}`);
  const missing = ALL_LEAGUES.filter((l) => !covered.includes(l));
  if (missing.length) console.log(`KNOWN GAP Daily Duel never deals: ${missing.join(", ")} (PR #25 content lane)`);
} else {
  console.log("Daily Duel not on this branch (PR #25); its LEAGUE_SETS are core-only, see docs/LEAGUE-OPTIONS.md");
}

console.log(fails ? `LEAGUE OPTIONS RIG: ${fails} FAILURES` : "LEAGUE OPTIONS RIG: clean (known gaps listed above)");
process.exit(fails ? 1 : 0);
