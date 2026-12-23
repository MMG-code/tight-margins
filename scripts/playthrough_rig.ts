// Deep playthrough rig: 360 random manager careers across all ten
// leagues with rotating manager styles, exercising every action path
// (bids, counters, free agents, renewals, listing, selling, loans,
// youth, tactics, live subs, training, swaps, job offers), invariant
// checks every season, tracked star players, and a nurture-vs-ruin
// experiment on a would-be great. Run: bun scripts/playthrough_rig.ts
import * as M from "../client/src/career";
import type { Career, LeagueId } from "../client/src/career";

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const irnd = (a: number, b: number) => Math.floor(rnd(a, b + 1));
const pick = <T,>(arr: T[]): T => arr[irnd(0, arr.length - 1)] as T;
const avg = (xs: number[]) => xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0;
const pct = (xs: number[], q: number) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))] as number;
};

const STYLES = ["spender", "wheeler", "youth", "presser", "pragmatist", "chaos"] as const;
type Style = (typeof STYLES)[number];
const cover: Record<string, number> = {};
const bump = (k: string, n = 1) => { cover[k] = (cover[k] ?? 0) + n; };
const issues: string[] = [];
const issue = (s: string) => { if (issues.length < 40) issues.push(s); };

const TRACKED = ["Wayne Rooney", "Cristiano Ronaldo", "Lionel Messi", "Steven Gerrard", "Kylian Mbappé"];
const tracked: Record<string, { rating: number[]; value: number[]; apps: number[]; clubs: Record<string, number> }> = {};
for (const n of TRACKED) tracked[n] = { rating: [], value: [], apps: [], clubs: {} };

interface RunResult {
  style: Style; league: LeagueId; club: string; season: number;
  finishes: number[]; leaguesSeen: string[]; sacked: number;
  balanceStart: number; balanceEnd: number; goalsFor: number; goalsAgainst: number; played: number;
}

function windowActions(c: Career, style: Style): void {
  const league = c.clubs[c.userClub]?.league as LeagueId;
  if (c.youthChoice?.length) {
    const best = [...c.youthChoice].sort((a, b) =>
      style === "youth" ? b.potentialStars - a.potentialStars : Math.random() - 0.5)[0];
    if (best) { M.pickYouth(c, best.id); bump("youthPick"); }
  }
  if (style === "spender" || style === "chaos") {
    const target = M.marketPlayers(c)
      .filter((p) => p.value < (c.clubs[c.userClub]?.balance ?? 0) * 0.6)
      .sort((a, b) => b.rating - a.rating)[irnd(0, 3)];
    if (target) {
      M.placeBid(c, target.id, Math.round(target.value * rnd(0.9, 1.35) * 100) / 100,
        Math.round(M.wageDemand(target, league, c.season) * rnd(0.95, 1.2)), irnd(3, 5));
      bump("bid");
      M.advanceWeek(c); bump("advanceWeek");
      const counter = c.inbox.find((i) => i.counter);
      if (counter) {
        if (Math.random() < 0.7) { M.acceptCounter(c, counter.id); bump("acceptCounter"); M.advanceWeek(c); }
        else { M.rejectCounter(c, counter.id); bump("rejectCounter"); }
      }
    }
  }
  if (style === "wheeler" || style === "chaos") {
    const frees = M.freeAgents(c).sort((a, b) => b.rating - a.rating);
    if (frees[0]) {
      M.placeBid(c, frees[0].id, 0, Math.round(M.wageDemand(frees[0], league, c.season)), irnd(2, 4));
      bump("freeAgentOffer"); M.advanceWeek(c);
    }
    const sellable = M.squadOf(c, c.userClub).filter((p) => !c.xi.includes(p.id))
      .sort((a, b) => b.value - a.value)[0];
    if (sellable) { M.listPlayer(c, sellable.id); bump("listPlayer"); }
  }
  if (style === "youth" || style === "chaos") {
    const youngsters = M.squadOf(c, c.userClub)
      .filter((p) => M.ageOf(p, c.season) <= 21 && !c.xi.includes(p.id));
    for (const y of youngsters.slice(0, 3)) {
      if (c.loansOut < 3) { M.loanOut(c, y.id); bump("loanOut"); }
    }
    const loaned = Object.values(c.players).find((p) => p.loanFrom === c.userClub && p.loanTo);
    if (loaned && Math.random() < 0.3) { M.recallLoan(c, loaned.id); bump("recallLoan"); }
  }
  if (style === "pragmatist" || style === "chaos") {
    const expiring = M.squadOf(c, c.userClub).filter((p) => p.contract <= 1)
      .sort((a, b) => b.rating - a.rating)[0];
    if (expiring) {
      M.renewContract(c, expiring.id,
        Math.round(M.wageDemand(expiring, league, c.season) * 1.1), 4);
      bump("renew"); M.advanceWeek(c);
    }
  }
  // Answer offers for your players.
  for (const item of [...c.inbox].filter((i) => i.offer)) {
    if (style === "wheeler" || Math.random() < 0.4) { M.acceptOffer(c, item.id); bump("acceptOffer"); }
    else { M.rejectOffer(c, item.id); bump("rejectOffer"); }
  }
  // A swap or two, like a human fiddling.
  const bench = c.subs[0], starter = c.xi[irnd(1, 10)];
  if (bench && starter) { M.swapSquadPlayers(c, bench, starter); bump("swap"); }
  if (Math.random() < 0.5) { M.autoPick(c); bump("autoPick"); }
}

function checkInvariants(c: Career, tag: string): void {
  for (const league of M.ALL_LEAGUES) {
    const table = M.tableOf(c, league);
    const rounds = c.fixtures[league].length;
    if (table.length < 12) issue(`${tag} ${league} clubs=${table.length}`);
    if (table.some((x) => x.p !== rounds)) issue(`${tag} ${league} played ${table[0]?.p}/${rounds}`);
    if (table.some((x) => !Number.isFinite(x.balance))) issue(`${tag} ${league} NaN balance`);
  }
  const sizes = (["PL", "CH", "L1", "L2"] as LeagueId[]).map((l) => M.tableOf(c, l).length).join("/");
  if (sizes !== "20/24/24/24") issue(`${tag} pyramid sizes ${sizes}`);
  if (c.xi.length !== 11 || new Set(c.xi).size !== 11) issue(`${tag} xi=${c.xi.length}`);
  if (c.subs.length > 6) issue(`${tag} subs=${c.subs.length}`);
  for (const p of Object.values(c.players)) {
    if (!Number.isFinite(p.rating) || p.rating < 40 || p.rating > 97) { issue(`${tag} rating ${p.name} ${p.rating}`); break; }
    if (p.fitness < 20 || p.fitness > 100) { issue(`${tag} fitness ${p.name} ${p.fitness}`); break; }
  }
}

function runCareer(i: number): RunResult {
  const style = STYLES[i % STYLES.length] as Style;
  const season = irnd(2000, 2020);
  const league = M.ALL_LEAGUES[i % M.ALL_LEAGUES.length] as LeagueId;
  const clubs = M.clubsForSeason(season)[league];
  const club = pick(clubs.length ? clubs : M.clubsForSeason(season).PL);
  const c = M.newCareer(`Style-${style}`, club, season);
  bump("newCareer");
  const res: RunResult = {
    style, league, club, season, finishes: [], leaguesSeen: [league],
    sacked: 0, balanceStart: c.clubs[club]?.balance ?? 0, balanceEnd: 0,
    goalsFor: 0, goalsAgainst: 0, played: 0,
  };
  // Style setup: tactics + training.
  if (style === "presser") { M.setTactics(c, "attacking", "high"); c.training = "intense"; }
  if (style === "pragmatist") { M.setTactics(c, "defensive", "low"); c.training = "light"; }
  if (style === "youth") c.training = "intense";
  if (style === "chaos") {
    M.setTactics(c, pick(["defensive", "balanced", "attacking"] as const),
      pick(["low", "normal", "high"] as const));
    c.training = pick(["light", "normal", "intense"] as const);
    c.formation = pick([...M.FORMATIONS]);
    M.autoPick(c); bump("formation");
  }
  for (let s = 0; s < 2; s++) {
    windowActions(c, style);
    let guard = 0;
    while (c.phase !== "review" && guard++ < 90) {
      if (c.phase === "sacked") {
        res.sacked++; bump("sacked");
        const jobs = M.jobOffers(c);
        if (jobs[0]) { M.takeJob(c, jobs[0]); bump("takeJob"); }
        else break;
      }
      if (c.phase === "january") { windowActions(c, style); c.phase = "season"; }
      if (c.phase === "preseason") c.phase = "season";
      // Every ~6th week, watch it live in 15-minute phases with a sub.
      if (c.week % 6 === 3 && M.userFixture(c)) {
        const msg = M.startLiveMatch(c);
        if (c.liveMatch) {
          bump("liveMatch");
          M.advanceLiveMatch(c, 45);
          const lm = c.liveMatch;
          if (lm && lm.userBench[0] && lm.userXI[10]) {
            M.makeLiveSub(c, lm.userXI[10], lm.userBench[0]); bump("liveSub");
          }
          if (Math.random() < 0.5) { M.setTactics(c, pick(["defensive", "balanced", "attacking"] as const)); bump("touchlineTactics"); }
          let g2 = 0;
          while (c.liveMatch && g2++ < 8) M.advanceLiveMatch(c, 15);
          if (c.liveMatch) issue(`run${i} live match stuck`);
        } else if (msg) bump("liveUnavailable");
      } else {
        M.playWeek(c); bump("playWeek");
      }
    }
    if (c.phase !== "review") { issue(`run${i} ${club} stuck phase=${c.phase} week=${c.week}`); break; }
    checkInvariants(c, `run${i} ${club} ${c.season}`);
    const uc = c.clubs[c.userClub];
    if (uc) { res.goalsFor += uc.gf; res.goalsAgainst += uc.ga; res.played += uc.p; }
    const hist = c.history[c.history.length - 1];
    if (hist) res.finishes.push(hist.pos);
    if (s === 0) {
      M.startNextSeason(c); bump("startNextSeason");
      const nl = c.clubs[c.userClub]?.league;
      if (nl && nl !== "OUT") res.leaguesSeen.push(nl);
      if ((c.phase as string) === "sacked") {
        const jobs = M.jobOffers(c);
        if (jobs[0]) { M.takeJob(c, jobs[0]); bump("takeJobAfterRelegation"); }
      }
    }
  }
  res.balanceEnd = c.clubs[c.userClub]?.balance ?? 0;
  // Serialize round-trip on a sample.
  if (i % 25 === 0) {
    const restored = M.deserializeCareer(M.serializeCareer(c));
    if (restored.userClub !== c.userClub || restored.season !== c.season)
      issue(`run${i} serialize round-trip mismatch`);
    bump("serializeRoundTrip");
  }
  for (const name of TRACKED) {
    const p = Object.values(c.players).find((x) => x.name === name);
    if (p && p.club !== "OUT") {
      const t = tracked[name] as typeof tracked[string];
      t.rating.push(p.rating); t.value.push(p.value); t.apps.push(p.apps);
      t.clubs[p.club] = (t.clubs[p.club] ?? 0) + 1;
    }
  }
  return res;
}

// ---- nurture vs ruin: Steven Gerrard, Liverpool 2000, 3 seasons ----
function gerrardExperiment(mode: "nurture" | "ruin", runs: number) {
  const out: { rating: number; value: number; apps: number; morale: number; club: string }[] = [];
  for (let i = 0; i < runs; i++) {
    const c = M.newCareer(mode, "Liverpool", 2000);
    const g = Object.values(c.players).find((p) => p.name === "Steven Gerrard");
    if (!g) { issue("Gerrard not found at Liverpool 2000"); break; }
    if (mode === "ruin") { c.training = "intense"; }
    for (let s = 0; s < 3; s++) {
      if (c.youthChoice?.[0]) M.pickYouth(c, c.youthChoice[0].id);
      let guard = 0;
      while (c.phase !== "review" && guard++ < 90) {
        if (c.phase === "january" || c.phase === "preseason") c.phase = "season";
        if (c.phase === "sacked") { const j = M.jobOffers(c); if (j[0]) M.takeJob(c, j[0]); }
        // Enforce the experiment every week.
        if (g.club === c.userClub) {
          if (mode === "nurture" && !c.xi.includes(g.id) && g.injured === 0) {
            const midSlot = c.xi.findIndex((id, idx) => M.formationSlots(c.formation)[idx] === "M");
            if (midSlot >= 0) M.swapSquadPlayers(c, g.id, c.xi[midSlot] as string);
          }
          if (mode === "ruin" && (c.xi.includes(g.id) || c.subs.includes(g.id))) {
            const reserve = M.squadOf(c, c.userClub).find((p) =>
              !c.xi.includes(p.id) && !c.subs.includes(p.id) && p.id !== g.id && p.injured === 0);
            if (reserve) M.swapSquadPlayers(c, g.id, reserve.id);
          }
        }
        M.playWeek(c);
      }
      if (s < 2) M.startNextSeason(c);
    }
    out.push({ rating: g.rating, value: g.value, apps: g.apps, morale: g.morale, club: g.club });
  }
  return out;
}

const t0 = Date.now();
const RUNS = Number(process.argv[2] ?? 360);
const results: RunResult[] = [];
for (let i = 0; i < RUNS; i++) {
  results.push(runCareer(i));
  if ((i + 1) % 60 === 0) console.log(`...${i + 1}/${RUNS} careers (${Math.round((Date.now() - t0) / 1000)}s)`);
}
console.log(`\n=== ${RUNS} careers x 2 seasons in ${Math.round((Date.now() - t0) / 1000)}s ===`);
console.log("coverage:", JSON.stringify(cover));
console.log("issues:", issues.length ? issues.slice(0, 15).join(" | ") : "none");
for (const style of STYLES) {
  const rs = results.filter((r) => r.style === style);
  const finishes = rs.flatMap((r) => r.finishes);
  console.log(`${style}: avg finish ${avg(finishes).toFixed(1)}, sacked ${rs.reduce((s, r) => s + r.sacked, 0)}, ` +
    `balance ${avg(rs.map((r) => r.balanceStart)).toFixed(1)} -> ${avg(rs.map((r) => r.balanceEnd)).toFixed(1)}m, ` +
    `GF/game ${(rs.reduce((s, r) => s + r.goalsFor, 0) / Math.max(1, rs.reduce((s, r) => s + r.played, 0))).toFixed(2)}, ` +
    `GA/game ${(rs.reduce((s, r) => s + r.goalsAgainst, 0) / Math.max(1, rs.reduce((s, r) => s + r.played, 0))).toFixed(2)}`);
}
const moved = results.filter((r) => r.leaguesSeen.length > 1 && r.leaguesSeen[0] !== r.leaguesSeen[1]).length;
console.log(`user club changed division after season 1: ${moved}/${RUNS}`);
console.log(`balance end: median ${pct(results.map((r) => r.balanceEnd), 0.5).toFixed(1)}m, p10 ${pct(results.map((r) => r.balanceEnd), 0.1).toFixed(1)}m, p90 ${pct(results.map((r) => r.balanceEnd), 0.9).toFixed(1)}m, negative ${results.filter((r) => r.balanceEnd < 0).length}`);
for (const name of TRACKED) {
  const t = tracked[name] as typeof tracked[string];
  if (!t.rating.length) { console.log(`${name}: never present`); continue; }
  const topClubs = Object.entries(t.clubs).sort((a, b) => b[1] - a[1]).slice(0, 3)
    .map(([club, n]) => `${club} x${n}`).join(", ");
  console.log(`${name}: seen in ${t.rating.length} careers, rating avg ${avg(t.rating).toFixed(1)} ` +
    `(p10 ${pct(t.rating, 0.1).toFixed(0)}, p90 ${pct(t.rating, 0.9).toFixed(0)}), ` +
    `value avg £${avg(t.value).toFixed(1)}m, apps avg ${avg(t.apps).toFixed(0)}, clubs: ${topClubs}`);
}
const TRIES = Math.min(24, Math.ceil(RUNS / 8));
const nurture = gerrardExperiment("nurture", TRIES);
const ruin = gerrardExperiment("ruin", TRIES);
console.log(`\nGerrard experiment (Liverpool 2000, 3 seasons, ${TRIES} runs each):`);
console.log(`  nurture: rating ${avg(nurture.map((x) => x.rating)).toFixed(1)}, value £${avg(nurture.map((x) => x.value)).toFixed(1)}m, apps ${avg(nurture.map((x) => x.apps)).toFixed(0)}, morale ${avg(nurture.map((x) => x.morale)).toFixed(0)}`);
console.log(`  ruin:    rating ${avg(ruin.map((x) => x.rating)).toFixed(1)}, value £${avg(ruin.map((x) => x.value)).toFixed(1)}m, apps ${avg(ruin.map((x) => x.apps)).toFixed(0)}, morale ${avg(ruin.map((x) => x.morale)).toFixed(0)}`);
console.log(issues.length ? `PLAYTHROUGH: ${issues.length} issues` : "PLAYTHROUGH: clean");
if (issues.length) process.exitCode = 1;
