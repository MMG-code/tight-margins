// Draft Cup headless rig. Usage: tsx scripts/cup_rig.ts [gamesPerCell=100]
import * as C from "../client/src/draftcup";
import { ERA_PACKS } from "../client/src/game";

const N = Number(process.argv[2] ?? 100);
const ALL = ERA_PACKS.map((p) => p.id);
type Strat = "greedy" | "random" | "greedyNoBoost";
const issues: string[] = [];
const note = (m: string) => { if (issues.length < 40) issues.push(m); };

function run(cfg: C.CupConfig, strat: Strat, unlocked: string[] = []): C.CupState {
  const s = C.newCup(cfg, unlocked);
  if (strat === "random") {
    while (s.phase === "draft") C.pickCard(s, Math.floor(C.rand(s) * s.pack.length));
  } else {
    C.autoDraft(s, 78);
  }
  let rounds = 0;
  while (s.phase === "bracket" && rounds++ < 6) {
    const boost = strat === "greedy" ? C.bestBoostFor(s) : strat === "random" ? s.boostOffer[Math.floor(C.rand(s) * s.boostOffer.length)] : undefined;
    C.playRound(s, boost);
  }
  return s;
}

function check(s: C.CupState, tag: string) {
  if (s.phase !== "done") note(`${tag}: not finished`);
  if (s.team.length !== 11) note(`${tag}: team size ${s.team.length}`);
  const pids = new Set(s.team.map((c) => c.pid));
  if (pids.size !== 11) note(`${tag}: duplicate player in user team`);
  for (const t of Object.values(s.teams)) {
    const tp = new Set(t.cards.map((c) => c.pid));
    if (tp.size !== t.cards.length || t.cards.length !== 11) note(`${tag}: bad team ${t.name}`);
    for (const k of Object.values(t.rating.lines)) if (!Number.isFinite(k)) note(`${tag}: NaN line ${t.name}`);
  }
  const expectMatches = s.cfg.size - 1;
  const played = s.results.length;
  if (s.champion === "you" && played !== expectMatches) note(`${tag}: champion but ${played}/${expectMatches} matches`);
  for (const r of s.results) {
    if (r.goals[0] === r.goals[1] && !r.pens) note(`${tag}: draw without pens`);
    if (r.goals[0] + r.goals[1] !== r.goalEvents.length) note(`${tag}: goal event mismatch`);
  }
  const nChamp = s.bracket[s.bracket.length - 1]?.length;
  if (s.champion && nChamp !== 2) note(`${tag}: final round size ${nChamp}`);
}

const t0 = Date.now();
console.log(`cards in pool: ${C.allCards().length} (built in ${Date.now() - t0}ms)`);
const tiers: Record<string, number> = {};
for (const c of C.allCards()) tiers[c.tier] = (tiers[c.tier] ?? 0) + 1;
const tot = C.allCards().length;
console.log("tier mix:", Object.entries(tiers).map(([k, v]) => `${k} ${(v / tot * 100).toFixed(1)}%`).join(", "));

// determinism
{
  const cfg: C.CupConfig = { seed: 12345, cupEra: "p10", draftEras: ["p10"], level: 3, size: 16, formation: "4-3-3" };
  const a = run(cfg, "greedy"), b = run(cfg, "greedy");
  const same = JSON.stringify(a.results.map((r) => r.goals)) === JSON.stringify(b.results.map((r) => r.goals)) && a.team.map((c) => c.id).join() === b.team.map((c) => c.id).join();
  console.log("determinism (same seed, same run):", same ? "PASS" : "FAIL");
  if (!same) note("determinism failed");
}

console.log(`\n=== cup win rate by AI level (${N} cups per cell, 16-team, single era p10 for both) ===`);
const pad = (x: string | number, n: number) => String(x).padEnd(n);
console.log(pad("level", 16), pad("greedy", 9), pad("random", 9), pad("noBoost", 9), "avg rounds won (greedy)  avg goals/match");
let total = 0;
const levelWin: number[] = [];
for (const level of [1, 2, 3, 4, 5] as C.Level[]) {
  const rates: Record<string, number> = {};
  let roundsWon = 0, goals = 0, matches = 0;
  for (const strat of ["greedy", "random", "greedyNoBoost"] as Strat[]) {
    let wins = 0;
    for (let g = 0; g < N; g++) {
      const cfg: C.CupConfig = { seed: 1000 * level + g + 7, cupEra: "p10", draftEras: ["p10"], level, size: 16, formation: (Object.keys(C.FORMATIONS)[g % 5]) as C.FormationId };
      const s = run(cfg, strat);
      check(s, `L${level}/${strat}/${g}`);
      total++;
      if (s.champion) wins++;
      if (strat === "greedy") {
        roundsWon += s.champion ? 4 : (s.eliminatedIn ?? 0);
        for (const r of C.userMatches(s)) { goals += r.goals[0] + r.goals[1]; matches++; }
      }
    }
    rates[strat] = wins / N * 100;
  }
  levelWin.push(rates.greedy!);
  console.log(pad(`${level} ${C.LEVELS[level].label}`, 16), pad(rates.greedy!.toFixed(0) + "%", 9), pad(rates.random!.toFixed(0) + "%", 9), pad(rates.greedyNoBoost!.toFixed(0) + "%", 9), `${(roundsWon / N).toFixed(2)}                    ${(goals / matches).toFixed(2)}`);
}
const monotone = levelWin.every((v, i) => i === 0 || v <= levelWin[i - 1]! + 4);
console.log("difficulty ladder is monotone (greedy win rate falls as level rises):", monotone ? "PASS" : "CHECK");

console.log(`\n=== cross-era vs single-era drafting (level 3, greedy, ${N} cups each) ===`);
for (const [label, draftEras] of [["single era (p10)", ["p10"]], ["two eras", ["p00", "p10"]], ["all five eras", ALL]] as const) {
  let wins = 0, ovr = 0;
  for (let g = 0; g < N; g++) {
    const s = run({ seed: 55000 + g, cupEra: "p10", draftEras: [...draftEras], level: 3, size: 16, formation: "4-4-2" }, "greedy");
    check(s, `cross/${label}/${g}`);
    if (s.champion) wins++;
    ovr += s.teams.you!.rating.overall;
    total++;
  }
  console.log(pad(label, 20), `win ${(wins / N * 100).toFixed(0)}%   avg team overall ${(ovr / N).toFixed(1)}`);
}

console.log(`\n=== other cup eras (level 3, greedy, drafting from same era, ${N} cups each) ===`);
for (const era of ALL) {
  let wins = 0;
  for (let g = 0; g < N; g++) {
    const s = run({ seed: 91000 + g, cupEra: era, draftEras: [era], level: 3, size: 8, formation: "4-3-3" }, "greedy");
    check(s, `era/${era}/${g}`);
    if (s.champion) wins++;
    total++;
  }
  console.log(pad(era, 6), `8-team win ${(wins / N * 100).toFixed(0)}%`);
}

// upset check: stronger team should win more
{
  let fav = 0, favWins = 0;
  for (let g = 0; g < 400; g++) {
    const s = run({ seed: 777000 + g, cupEra: "all", draftEras: ALL, level: 3, size: 16, formation: "4-4-2" }, "greedy");
    for (const r of s.results) {
      const a = s.teams[r.home]!, b = s.teams[r.away]!;
      const d = a.rating.overall - b.rating.overall;
      if (Math.abs(d) >= 3) { fav++; if ((d > 0) === (r.winner === a.id)) favWins++; }
    }
  }
  console.log(`\nfavourite (3+ overall points ahead) wins ${(favWins / fav * 100).toFixed(0)}% of ${fav} ties (upsets happen, but strength matters)`);
}

// AI level ladder: every level drafts a team and plays every other level (single matches, extra time and pens included)
{
  const M = Math.min(400, N * 8);
  const levels = [1, 2, 3, 4, 5] as C.Level[];
  const wins: number[][] = levels.map(() => levels.map(() => 0));
  for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) {
    if (a === b) continue;
    for (let g = 0; g < M; g++) {
      const s = { r: 424242 + g * 31 + a * 7 + b };
      const ta = C.aiBuildTeam(s, { seed: 0, cupEra: "p10", draftEras: ["p10"], level: levels[a]!, size: 8, formation: "4-4-2" }, levels[a]!, "a", "A", 0);
      const tb = C.aiBuildTeam(s, { seed: 0, cupEra: "p10", draftEras: ["p10"], level: levels[b]!, size: 8, formation: "4-4-2" }, levels[b]!, "b", "B", 0);
      const r = C.simulateTie(s, 0, ta, tb, C.aiBoost(levels[a]!, ta, tb, s), C.aiBoost(levels[b]!, tb, ta, s));
      if (r.winner === "a") wins[a]![b]!++;
      total++;
    }
  }
  console.log(`\n=== AI v AI ladder (${M} ties per pairing, row beats column %) ===`);
  console.log(pad("", 16), levels.map((l) => pad(`L${l}`, 6)).join(""));
  for (let a = 0; a < 5; a++) console.log(pad(`${levels[a]} ${C.LEVELS[levels[a]!].label}`, 16), levels.map((_, b) => pad(a === b ? "-" : `${(wins[a]![b]! / M * 100).toFixed(0)}%`, 6)).join(""));
  const ok = [0, 1, 2, 3].every((a) => wins[a + 1]![a]! > wins[a]![a + 1]!);
  console.log("each level beats the one below it head to head:", ok ? "PASS" : "FAIL");
  if (!ok) note("AI ladder not ordered");
}

console.log(`\ncups played (incl. AI ties): ${total}`);
console.log(issues.length ? "ISSUES:\n" + issues.join("\n") : "issues: none");
if (issues.length) process.exitCode = 1;
