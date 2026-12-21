// Domestic cups rig: N careers (clubs from all ten divisions, start
// seasons 2000 to 2024), two seasons each, invariants checked on every
// cup plus upset rates, tier-by-tier final rates and fatigue effects.
//   npx tsx scripts/cup_career_rig.ts [careers=100] [seasons=2]
import * as M from "../client/src/career";
import * as C from "../client/src/cups";

const N = Number(process.argv[2] ?? 100);
const SEASONS = Number(process.argv[3] ?? 2);
const issues: string[] = [];
const issue = (s: string) => { if (issues.length < 60) issues.push(s); else if (issues.length === 60) issues.push("..."); };

const ENG: M.LeagueId[] = ["PL", "CH", "L1", "L2"];
const upsets: Record<string, { n: number; up: number }> = {};
const finalists: Record<string, number> = {};
const winnersByLeague: Record<string, number> = {};
const cupsDone = { complete: 0, total: 0 };
let userTies = 0, userWins = 0, userCupWins = 0, userFinals = 0, userEntered = 0;
const fatigue = {
  rot: { n: 0, pts: 0, fit: 0, inj: 0, cupWeekN: 0, cupWeekPts: 0, cupWeekFit: 0, tieN: 0 },
  strong: { n: 0, pts: 0, fit: 0, inj: 0, cupWeekN: 0, cupWeekPts: 0, cupWeekFit: 0, tieN: 0 },
};
let roundTripOk = 0, oldSaveOk = 0, totalPrize = 0, prizeN = 0;
const prizeByLeague: Record<string, { n: number; sum: number }> = {};

function checkCups(c: M.Career, tag: string): void {
  for (const cup of C.cupsOf(c)) {
    cupsDone.total++;
    const def = C.cupDef(cup.id);
    const plan = C.roundPlan(cup.field);
    if (cup.rounds.length !== plan.sizes.length) issue(`${tag} ${cup.id} rounds ${cup.rounds.length} != ${plan.sizes.length}`);
    if (!cup.winner) { issue(`${tag} ${cup.id} no winner`); continue; }
    let prevWinners: string[] = [];
    cup.rounds.forEach((rd, i) => {
      const size = plan.sizes[i] as number;
      if (rd.ties.length !== size / 2) issue(`${tag} ${cup.id} ${rd.name} ties ${rd.ties.length} != ${size / 2}`);
      if (!rd.done) issue(`${tag} ${cup.id} ${rd.name} not done`);
      const teams = rd.ties.flatMap((t) => [t.h, t.a]);
      if (new Set(teams).size !== teams.length) issue(`${tag} ${cup.id} ${rd.name} club twice`);
      for (const t of rd.ties) {
        if (!t.w || (t.w !== t.h && t.w !== t.a)) issue(`${tag} ${cup.id} ${rd.name} bad winner`);
        if (t.hg == null || t.ag == null || !Number.isFinite(t.hg) || !Number.isFinite(t.ag)) issue(`${tag} NaN score`);
        if (t.hg === t.ag && !t.pens) issue(`${tag} drawn without pens`);
        if (t.hg !== t.ag && t.pens) issue(`${tag} pens but not level`);
      }
      const expected = i === 0 ? null : (i === 1 && cup.pre ? [...prevWinners, ...cup.byes] : prevWinners);
      if (expected && [...expected].sort().join("|") !== [...teams].sort().join("|")) issue(`${tag} ${cup.id} ${rd.name} entrants wrong`);
      prevWinners = rd.ties.map((t) => t.w as string);
    });
    if (cup.rounds.length && cup.winner !== prevWinners[0]) issue(`${tag} ${cup.id} winner mismatch`);
    cupsDone.complete++;
    // stats: English upsets by division gap, tier-by-tier finals
    if (def.leagues.length > 1) {
      for (const rd of cup.rounds) for (const t of rd.ties) {
        const lh = ENG.indexOf(c.clubs[t.h]?.league as M.LeagueId), la = ENG.indexOf(c.clubs[t.a]?.league as M.LeagueId);
        if (lh < 0 || la < 0 || lh === la) continue;
        const gap = Math.abs(lh - la);
        const high = lh < la ? t.h : t.a;
        const key = `gap${gap}`;
        const s = upsets[key] ?? (upsets[key] = { n: 0, up: 0 });
        s.n++; if (t.w !== high) s.up++;
      }
      const fin = cup.rounds[cup.rounds.length - 1]?.ties[0];
      if (fin) for (const club of [fin.h, fin.a]) {
        const lg = c.clubs[club]?.league as string;
        finalists[`${cup.id}:${lg}`] = (finalists[`${cup.id}:${lg}`] ?? 0) + 1;
      }
      const wl = c.clubs[cup.winner]?.league as string;
      winnersByLeague[`${cup.id}:${wl}`] = (winnersByLeague[`${cup.id}:${wl}`] ?? 0) + 1;
    }
  }
}

function playSeason(c: M.Career, strategy: "rot" | "strong", live: boolean, tag: string, doRoundTrip: boolean): M.Career {
  let guard = 0;
  const cupWeeks = new Set<string>();
  const f = fatigue[strategy];
  let roundTripDone = !doRoundTrip;
  let hadCupThisWeek = false;
  while (c.phase !== "review" && guard++ < 140) {
    if (c.phase === "sacked") { const j = M.jobOffers(c); if (j[0]) M.takeJob(c, j[0]); else break; }
    if (c.phase === "january" || c.phase === "preseason") c.phase = "season";
    if (!roundTripDone && c.week >= 14 && !c.liveMatch) {
      roundTripDone = true;
      const json = M.serializeCareer(c);
      const back = M.deserializeCareer(json);
      if (JSON.stringify(back.cups) === JSON.stringify(c.cups)) roundTripOk++; else issue(`${tag} round trip cups differ`);
      c = back;
      // old save: strip cups, load, expect cups rebuilt and past rounds played
      const raw = JSON.parse(M.serializeCareer(c));
      delete raw.cups;
      const old = M.deserializeCareer(JSON.stringify(raw));
      const okOld = !!old.cups && old.cups.season === old.season
        && old.cups.cups.every((cp) => cp.rounds.every((r) => r.week >= old.week || r.done));
      if (okOld) oldSaveOk++; else issue(`${tag} old save not rebuilt`);
    }
    const fx = M.userFixture(c);
    const isCup = !!fx?.cup;
    const clubObj = c.clubs[c.userClub];
    const before = clubObj ? { p: clubObj.p, pts: clubObj.pts, week: c.week } : null;
    if (isCup) {
      const key = `${c.season}:${c.week}`;
      if (cupWeeks.has(key)) issue(`${tag} double-booked cup week ${key}`);
      cupWeeks.add(key);
      userTies++;
      f.tieN++;
      if (strategy === "rot") M.autoPick(c), C.restTired(c);
      else M.autoPick(c);
      const weekBefore = c.week;
      if (live) {
        M.startLiveMatch(c);
        let g2 = 0;
        while (c.liveMatch && g2++ < 12) M.advanceLiveMatch(c, 15);
        if (c.liveMatch) issue(`${tag} live cup match stuck`);
      } else M.playWeek(c);
      if (c.week !== weekBefore) issue(`${tag} cup tie advanced the week`);
      hadCupThisWeek = true;
      M.autoPick(c);
      continue;
    }
    // normal league week; measure fitness of XI at kick-off and result
    M.autoPick(c);
    const xi = c.xi.map((id) => c.players[id]).filter(Boolean) as M.MPlayer[];
    const fit = xi.reduce((s, p) => s + p.fitness, 0) / Math.max(1, xi.length);
    const inj0 = M.squadOf(c, c.userClub).filter((p) => p.injured > 0).length;
    M.playWeek(c);
    const after = c.clubs[c.userClub];
    if (before && after && after.p === before.p + 1) {
      const pts = after.pts - before.pts;
      f.n++; f.pts += pts; f.fit += fit; f.inj += inj0;
      if (hadCupThisWeek) { f.cupWeekN++; f.cupWeekPts += pts; f.cupWeekFit += fit; }
    }
    hadCupThisWeek = false;
    for (const p of M.squadOf(c, c.userClub)) {
      if (!Number.isFinite(p.fitness) || !Number.isFinite(p.form) || !Number.isFinite(p.morale)) issue(`${tag} NaN player ${p.name}`);
    }
  }
  if (c.phase !== "review") issue(`${tag} did not reach review (${c.phase} wk${c.week})`);
  return c;
}

const start = Date.now();
for (let i = 0; i < N; i++) {
  const season = 2000 + ((i * 7) % 25);
  const league = M.ALL_LEAGUES[i % 10] as M.LeagueId;
  const clubs = M.clubsForSeason(season)[league];
  if (!clubs.length) { issue(`run${i} no clubs ${league} ${season}`); continue; }
  const club = clubs[(i * 5) % clubs.length] as string;
  const strategy: "rot" | "strong" = i % 2 ? "rot" : "strong";
  let c = M.newCareer("Rig", club, season);
  if (!c.cups || c.cups.cups.length === 0) { issue(`run${i} no cups at start`); continue; }
  for (let s = 0; s < SEASONS; s++) {
    const tag = `run${i} ${club} S${c.season}`;
    const bal0 = c.clubs[c.userClub]?.balance ?? 0;
    if (c.youthChoice?.[0]) M.pickYouth(c, c.youthChoice[0].id);
    c = playSeason(c, strategy, i % 5 === 0, tag, s === 0);
    checkCups(c, tag);
    const st = C.userCupStatus(c);
    for (const u of st) {
      userEntered++;
      if (u.state === "won") { userCupWins++; userFinals++; }
      else if (u.outTie && u.round?.name === "Final") userFinals++;
    }
    const h = c.history[c.history.length - 1];
    if (!h?.cups || h.cups.length !== C.cupsOf(c).length) issue(`${tag} history cups missing`);
    if (!Number.isFinite(c.clubs[c.userClub]?.balance ?? NaN)) issue(`${tag} balance NaN`);
    if (!Number.isFinite(c.clubs[c.userClub]?.confidence ?? NaN)) issue(`${tag} confidence NaN`);
    const lg = c.clubs[c.userClub]?.league as string;
    const rounds = c.fixtures[lg as M.LeagueId]?.length ?? 0;
    if ((c.clubs[c.userClub]?.p ?? 0) !== rounds) issue(`${tag} league played ${c.clubs[c.userClub]?.p}/${rounds}`);
    const prize = (c.clubs[c.userClub]?.balance ?? 0) - bal0;
    void prize;
    if (s < SEASONS - 1) { M.startNextSeason(c); if (!c.cups || c.cups.season !== c.season) issue(`${tag} cups not rebuilt next season`); }
  }
  if ((i + 1) % 20 === 0) console.log(`  ${i + 1}/${N} careers, ${((Date.now() - start) / 1000).toFixed(0)}s`);
}

// Prize money sanity per tier (one fresh career per division, direct cupPrize payouts are internal).
console.log(`\ncups complete: ${cupsDone.complete}/${cupsDone.total}`);
console.log(`serialize round trips ok: ${roundTripOk}, old-save loads ok: ${oldSaveOk}`);
console.log("\nUpset rate (lower division side wins), English cups, by division gap:");
for (const k of Object.keys(upsets).sort()) {
  const s = upsets[k] as { n: number; up: number };
  console.log(`  ${k}: ${s.up}/${s.n} = ${(100 * s.up / s.n).toFixed(1)}%`);
}
console.log("\nFinalists by division (English cups, two per cup per season):");
console.log("  " + Object.entries(finalists).sort().map(([k, v]) => `${k}=${v}`).join("  "));
console.log("Winners by division:");
console.log("  " + Object.entries(winnersByLeague).sort().map(([k, v]) => `${k}=${v}`).join("  "));
console.log(`\nUser: ${userEntered} cup entries, ${userTies} ties played, ${userCupWins} cups won, ${userFinals} finals reached`);
for (const k of ["strong", "rot"] as const) {
  const f = fatigue[k];
  console.log(`${k.padEnd(6)} league matches ${f.n}, PPG ${(f.pts / Math.max(1, f.n)).toFixed(3)}, XI fitness at KO ${(f.fit / Math.max(1, f.n)).toFixed(1)}, injured avg ${(f.inj / Math.max(1, f.n)).toFixed(2)}; ` +
    `week after a cup tie: n=${f.cupWeekN} PPG ${(f.cupWeekPts / Math.max(1, f.cupWeekN)).toFixed(3)} fitness ${(f.cupWeekFit / Math.max(1, f.cupWeekN)).toFixed(1)}; ties ${f.tieN}`);
}
void totalPrize; void prizeN; void prizeByLeague; void winnersByLeague;
console.log(issues.length ? `\nISSUES (${issues.length}):\n  ${issues.join("\n  ")}` : "\nNo issues.");
console.log(`took ${((Date.now() - start) / 1000).toFixed(0)}s`);
process.exit(issues.length ? 1 : 0);
