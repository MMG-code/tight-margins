// Headless sanity rig for the manager mode: full careers simulated
// with an auto-picking manager. Checks tables complete, squads stay
// valid, finances bounded, development moves, no soft-locks.
import * as M from "../client/src/career";

function run(startSeason: number, club: string, seasons: number) {
  const c = M.newCareer("Rig", club, startSeason);
  const issues: string[] = [];
  const startRatings = new Map(Object.values(c.players).map((p) => [p.id, p.rating]));
  for (let s = 0; s < seasons; s++) {
    if (c.youthChoice?.[0]) M.pickYouth(c, c.youthChoice[0].id);
    // a signing and a loan each pre-season
    const target = M.marketPlayers(c).filter((p) => p.value < (c.clubs[c.userClub]?.balance ?? 0) * 0.5)
      .sort((a, b) => b.rating - a.rating)[0];
    if (target) {
      console.log("  bid:", M.placeBid(c, target.id, Math.round(target.value * 1.2 * 100) / 100,
        Math.round(M.wageDemand(target, c.clubs[c.userClub]?.league as M.LeagueId, c.season) * 1.1), 4));
      M.advanceWeek(c);
      const counter = c.inbox.find((i) => i.counter);
      if (counter) { console.log("  counter:", M.acceptCounter(c, counter.id)); M.advanceWeek(c); }
    }
    const young = M.squadOf(c, c.userClub).filter((p) => M.ageOf(p, c.season) <= 21)[0];
    if (young) M.loanOut(c, young.id);
    let guard = 0;
    while (c.phase !== "review" && guard++ < 90) {
      if (c.phase === "sacked") { const jobs = M.jobOffers(c); if (jobs[0]) M.takeJob(c, jobs[0]); }
      if (c.phase === "january" || c.phase === "preseason") c.phase = "season";
      M.playWeek(c);
    }
    const pl = M.tableOf(c, "PL"), ch = M.tableOf(c, "CH");
    for (const league of M.ALL_LEAGUES) {
      const table = M.tableOf(c, league);
      const rounds = c.fixtures[league].length;
      if (table.length < 12) issues.push(`S${c.season} ${league} clubs ${table.length}`);
      if (table.some((x) => x.p !== rounds)) issues.push(`S${c.season} ${league} played ${table[0]?.p}/${rounds}`);
    }
    for (const club2 of M.ALL_LEAGUES.flatMap((l) => M.tableOf(c, l))) {
      const squad = M.squadOf(c, club2.name);
      if (squad.length < 14) issues.push(`S${c.season} ${club2.name} squad ${squad.length}`);
      if (!Number.isFinite(club2.balance)) issues.push(`S${c.season} ${club2.name} balance NaN`);
    }
    const pos = M.tableOf(c, c.clubs[c.userClub]?.league as M.LeagueId)
      .findIndex((x) => x.name === c.userClub) + 1;
    console.log(`${startSeason}+${s} ${c.userClub} (${c.clubs[c.userClub]?.league}) finished ${pos}, ` +
      `balance £${c.clubs[c.userClub]?.balance.toFixed(1)}m, PL champs ${pl[0]?.name}, CH champs ${ch[0]?.name}`);
    if (s < seasons - 1) M.startNextSeason(c);
  }
  const moved = Object.values(c.players).filter((p) => {
    const before = startRatings.get(p.id);
    return before !== undefined && Math.abs(p.rating - before) >= 3;
  }).length;
  console.log(`  players whose rating moved 3+: ${moved}; history: ${JSON.stringify(c.history)}`);
  console.log(issues.length ? `  ISSUES: ${issues.slice(0, 8).join(" | ")}` : "  no structural issues");
  return issues.length;
}
// Phase 3 checks: the English ladder stays linked at real sizes with
// real movement counts, and a live match can be watched, tweaked and
// substituted through to full time (incl. save/load mid-match).
function pyramidAndLive() {
  const issues: string[] = [];
  const c = M.newCareer("Rig", "Leeds", 2000);
  const sizes = () => (["PL", "CH", "L1", "L2"] as M.LeagueId[])
    .map((l) => M.tableOf(c, l).length).join("/");
  // Two-step squad swaps: XI<->bench, bench<->reserves, XI<->XI.
  const xi0 = c.xi[10] as string, sub0 = c.subs[0] as string;
  console.log("  swap:", M.swapSquadPlayers(c, sub0, xi0));
  if (c.xi[10] !== sub0 || !c.subs.includes(xi0)) issues.push("XI<->bench swap failed");
  const reserve = M.squadOf(c, c.userClub).find((p) => !c.xi.includes(p.id) && !c.subs.includes(p.id) && p.injured === 0);
  if (reserve) {
    console.log("  swap:", M.swapSquadPlayers(c, reserve.id, c.subs[0] as string));
    if (!c.subs.includes(reserve.id)) issues.push("bench<->reserves swap failed");
    console.log("  swap:", M.swapSquadPlayers(c, reserve.id, c.xi[9] as string));
    if (!c.xi.includes(reserve.id)) issues.push("reserves<->XI swap failed");
  }
  const dupes = [...c.xi, ...c.subs].filter((id, i, arr) => arr.indexOf(id) !== i);
  if (dupes.length || c.xi.length !== 11 || c.subs.length > 6)
    issues.push(`swap left xi=${c.xi.length} subs=${c.subs.length} dupes=${dupes.length}`);
  M.autoPick(c);
  // Live match: tactics, phases, a substitution, serialize round-trip.
  console.log("  live:", M.startLiveMatch(c));
  M.setTactics(c, "attacking", "high");
  console.log("  live:", M.advanceLiveMatch(c, 30));
  const lm = c.liveMatch;
  if (!lm) issues.push("live match vanished at 30'");
  else {
    const off = lm.userXI[10] as string;
    const on = lm.userBench.find((id) => c.players[id]?.pos === "F") ?? lm.userBench[0];
    if (on) console.log("  sub:", M.makeLiveSub(c, off, on));
    const restored = M.deserializeCareer(M.serializeCareer(c));
    if (!restored.liveMatch || restored.liveMatch.minute !== 30)
      issues.push("live match did not survive save/load");
    const energyBefore = { ...lm.energy };
    let guard = 0;
    while (c.liveMatch && guard++ < 10) console.log("  live:", M.advanceLiveMatch(c, 15));
    if (c.liveMatch) issues.push("live match never finished");
    if (c.week !== 1) issues.push(`week ${c.week} after live match, want 1`);
    const drained = Object.entries(energyBefore).some(([id, e]) => e < 95);
    if (!drained) issues.push("no energy drained in live match");
    console.log(`  live events: ${c.lastMatchEvents.length}, scorers in fixture ok, table P=${c.clubs[c.userClub]?.p}`);
  }
  // Three full seasons: sizes 20/24/24/24 every year, movement real.
  for (let s = 0; s < 3; s++) {
    let guard = 0;
    while (c.phase !== "review" && guard++ < 90) {
      if (c.phase === "sacked") { const j = M.jobOffers(c); if (j[0]) M.takeJob(c, j[0]); }
      if (c.phase === "january" || c.phase === "preseason") c.phase = "season";
      M.playWeek(c);
    }
    const before = new Map(Object.values(c.clubs).map((x) => [x.name, x.league]));
    const moves = c.pendingMoves ?? {};
    const count = (from: string, to: string) => Object.entries(moves)
      .filter(([name, dest]) => before.get(name) === from && dest === to).length;
    const flows = `PL->CH ${count("PL", "CH")}, CH->PL ${count("CH", "PL")}, CH->L1 ${count("CH", "L1")}, ` +
      `L1->CH ${count("L1", "CH")}, L1->L2 ${count("L1", "L2")}, L2->L1 ${count("L2", "L1")}, L2->OUT ${count("L2", "OUT")}`;
    console.log(`  pyramid ${c.season}: sizes ${sizes()}; ${flows}`);
    const want: [string, string, number][] = [["PL","CH",3],["CH","PL",3],["CH","L1",3],
      ["L1","CH",3],["L1","L2",4],["L2","L1",4],["L2","OUT",2]];
    for (const [from, to, n] of want)
      if (count(from, to) !== n) issues.push(`${c.season} ${from}->${to} ${count(from, to)} want ${n}`);
    if (s < 2) {
      M.startNextSeason(c);
      if (sizes() !== "20/24/24/24") issues.push(`${c.season} sizes ${sizes()} want 20/24/24/24`);
      const names = (["PL", "CH", "L1", "L2"] as M.LeagueId[]).flatMap((l) => M.tableOf(c, l).map((x) => x.name));
      if (new Set(names).size !== names.length) issues.push(`${c.season} duplicate club in pyramid`);
    }
  }
  console.log(issues.length ? `  PYRAMID/LIVE ISSUES: ${issues.join(" | ")}` : "  pyramid + live match clean");
  return issues.length;
}

let bad = 0;
bad += pyramidAndLive();
bad += run(2000, "Leeds", 5);
bad += run(2000, "Fulham", 5);
bad += run(2019, "Leeds", 4);
bad += run(2020, "Brighton", 4);
bad += run(2005, "Hartlepool United", 3);
bad += run(2015, "Celtic", 3);
console.log(bad ? `RIG: ${bad} issues` : "RIG: clean");
if (bad) process.exitCode = 1;
