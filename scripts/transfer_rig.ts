// Long Haul transfer realism rig: 25-season AI market sims plus squad
// shape / economy checks. Run: npx tsx scripts/transfer_rig.ts [seasons]
import * as M from "../client/src/career";
import type { Career, LeagueId, MPlayer, Pos } from "../client/src/career";

const SEASONS = Number(process.argv[2] ?? 25);
const issues: string[] = [];
const issue = (s: string) => { if (issues.length < 40) issues.push(s); };

interface Deal {
  season: number;
  name: string;
  rating: number;
  age: number;
  fee: number;
  value: number;
  from: string;
  to: string;
  fromLeague: string;
  toLeague: string;
  listed: boolean;
}

function snapshot(c: Career) {
  const map = new Map<string, { club: string; value: number; rating: number; listed: boolean }>();
  for (const p of Object.values(c.players)) {
    map.set(p.id, { club: p.club, value: p.value, rating: p.rating, listed: !!p.listed });
  }
  return map;
}

function leagueOf(c: Career, club: string): string {
  if (club === "MARKET" || club === "OUT") return club;
  return c.clubs[club]?.league ?? "OUT";
}

function collectDeals(c: Career, before: ReturnType<typeof snapshot>, season: number, deals: Deal[]) {
  for (const p of Object.values(c.players)) {
    const prev = before.get(p.id);
    if (!prev || prev.club === p.club) continue;
    if (prev.club === c.userClub || p.club === c.userClub) continue;
    deals.push({
      season, name: p.name, rating: prev.rating, age: M.ageOf(p, season),
      fee: 0, value: prev.value, from: prev.club, to: p.club,
      fromLeague: leagueOf(c, prev.club), toLeague: leagueOf(c, p.club),
      listed: prev.listed,
    });
  }
}

function squadShape(c: Career, tag: string) {
  for (const club of Object.values(c.clubs)) {
    if (club.league === "OUT") continue;
    const squad = M.squadOf(c, club.name);
    const counts: Record<Pos, number> = { G: 0, D: 0, M: 0, F: 0 };
    for (const p of squad) counts[p.pos]++;
    if (counts.G > 5) issue(`${tag} ${club.name} has ${counts.G} GKs`);
    if (counts.D < 4) issue(`${tag} ${club.name} has only ${counts.D} defenders`);
    if (squad.length < 14) issue(`${tag} ${club.name} squad ${squad.length}`);
    if (!Number.isFinite(club.balance)) issue(`${tag} ${club.name} balance NaN`);
  }
}

function runCareer(club: string, start: number, seasons: number) {
  const c = M.newCareer("TransferRig", club, start);
  const deals: Deal[] = [];
  const balances: number[] = [];
  for (let s = 0; s < seasons; s++) {
    if (c.youthChoice?.[0]) M.pickYouth(c, c.youthChoice[0].id);
    let guard = 0;
    while (c.phase !== "review" && c.phase !== "sacked" && c.phase !== "retired" && guard++ < 90) {
      if (c.phase === "january" || c.phase === "preseason") c.phase = "season";
      const beforeWeek = snapshot(c);
      M.playWeek(c);
      collectDeals(c, beforeWeek, c.season, deals);
    }
    squadShape(c, `${club} ${c.season}`);
    const bals = Object.values(c.clubs).filter((x) => x.league !== "OUT").map((x) => x.balance);
    balances.push(bals.reduce((a, b) => a + b, 0) / Math.max(1, bals.length));
    if (s < seasons - 1 && c.phase === "review") {
      const beforeNext = snapshot(c);
      M.startNextSeason(c);
      collectDeals(c, beforeNext, c.season, deals);
    }
  }
  return { c, deals, balances };
}

function tier(league: string): number {
  if (league === "PL") return 5;
  if (league === "ES") return 4.6;
  if (league === "DE" || league === "IT") return 4.4;
  if (league === "FR") return 4.1;
  if (league === "CH") return 3.4;
  if (league === "NL") return 3.2;
  if (league === "SC") return 2.9;
  if (league === "L1") return 2.6;
  if (league === "L2") return 2.1;
  return 3.8;
}

const t0 = Date.now();
const runs = [
  runCareer("Hartlepool United", 2000, SEASONS),
  runCareer("Leeds", 2000, Math.min(SEASONS, 25)),
];

let dumps = 0;
let bargains = 0;
let starMoves = 0;
let total = 0;
const samples: string[] = [];
for (const run of runs) {
  total += run.deals.length;
  for (const d of run.deals) {
    const drop = tier(d.fromLeague) - tier(d.toLeague);
    const elite = ["Man Utd", "Arsenal", "Liverpool", "Chelsea", "Real Madrid", "Barcelona", "Bayern Munich", "Juventus"];
    if (d.toLeague === "MARKET" || d.toLeague === "OUT") {
      if (d.rating >= 78) starMoves++;
      continue;
    }
    const prime = d.rating >= 80 && d.age <= 30 && !d.listed;
    if (prime && drop >= 1.0) {
      dumps++;
      issue(`dump ${d.season} ${d.name} r${d.rating.toFixed(0)} age ${d.age} ${d.from} (${d.fromLeague}) -> ${d.to} (${d.toLeague}) val £${d.value.toFixed(1)}m`);
    }
    if (d.rating >= 70 && d.age <= 31 && d.age >= 22 && !d.listed && drop >= 1.0 && tier(d.fromLeague) >= 4.4 && !elite.includes(d.to) && !elite.includes(d.from)) {
      dumps++;
      issue(`star drop ${d.season} ${d.name} r${d.rating.toFixed(0)} age ${d.age} ${d.from} (${d.fromLeague}) -> ${d.to} (${d.toLeague})`);
    }
    if (elite.includes(d.from) && d.age <= 31 && d.age >= 22 && !d.listed && tier(d.toLeague) <= 3.4 && !elite.includes(d.to)) {
      dumps++;
      issue(`elite dump ${d.season} ${d.name} r${d.rating.toFixed(0)} age ${d.age} ${d.from} -> ${d.to} (${d.toLeague})`);
    }
    if ((d.listed || d.age >= 32) && drop >= 0.6) bargains++;
    if (d.rating >= 78 && tier(d.toLeague) >= 4.4) starMoves++;
    if (samples.length < 12 && d.fromLeague !== "MARKET") {
      samples.push(`${d.season} ${d.name} ${d.rating.toFixed(0)} ${d.from}->${d.to} £${d.value.toFixed(1)}m`);
    }
  }
  const startBal = run.balances[0] ?? 0;
  const endBal = run.balances[run.balances.length - 1] ?? 0;
  console.log(`${run.c.userClub} ${SEASONS}y: deals ${run.deals.length}, mean club balance £${startBal.toFixed(1)}m -> £${endBal.toFixed(1)}m, phase ${run.c.phase}`);
}

console.log(`total AI club moves tracked: ${total}`);
console.log(`prime PL dumps to much lower tiers: ${dumps}`);
console.log(`listed/older drop-downs: ${bargains}`);
console.log(`star moves into top divisions: ${starMoves}`);
console.log("sample deals:", samples.join(" | ") || "none");
const tracked = ["Paul Scholes", "Michael Owen", "Ryan Giggs", "Steven Gerrard", "Thierry Henry", "David Beckham", "Iker Casillas", "Luís Figo"];
for (const run of runs) {
  for (const name of tracked) {
    const hits = run.deals.filter((d) => d.name === name);
    if (hits.length) console.log(`  ${run.c.userClub}: ${name} moves: ${hits.map((d) => `${d.season} ${d.from}->${d.to} r${d.rating.toFixed(0)} age${d.age} listed=${d.listed}`).join(", ")}`);
  }
}
console.log(`elapsed ${Math.round((Date.now() - t0) / 1000)}s`);
console.log(issues.length ? `TRANSFER RIG: ${issues.length} issues\n${issues.slice(0, 12).join("\n")}` : "TRANSFER RIG: clean");
if (total < 40) {
  console.log("TRANSFER RIG: market too quiet");
  process.exitCode = 1;
} else if (issues.length) {
  process.exitCode = 1;
}
