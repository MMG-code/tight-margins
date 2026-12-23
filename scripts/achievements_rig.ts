// Achievements rig. Usage: npx tsx scripts/achievements_rig.ts [cups and careers, default 100]
// Fake localStorage must exist before the modules read it, so import dynamically.
const mem = new Map<string, string>();
let broken = false;
(globalThis as any).localStorage = {
  getItem: (k: string) => { if (broken) throw new Error("blocked"); return mem.has(k) ? mem.get(k)! : null; },
  setItem: (k: string, v: string) => { if (broken) throw new Error("blocked"); mem.set(k, String(v)); },
  removeItem: (k: string) => { mem.delete(k); },
};

const RUNS = Number(process.argv[2]) || 100;
let pass = 0, fail = 0;
const fails: string[] = [];
function t(name: string, ok: boolean) { if (ok) pass++; else { fail++; if (fails.length < 40) fails.push(name); } }

import type * as CT from "./../client/src/draftcup";
async function main() {
  const C = await import("../client/src/draftcup");
  const A = await import("../client/src/achievements");
  const CA = await import("../client/src/careerAchievements");
  const M = await import("../client/src/career");
  const { ERA_PACKS } = await import("../client/src/game");
  const S = await import("../client/src/sound");
  const ids = new Set(A.ACHIEVEMENTS.map((a) => a.id));

  // ---- definitions
  t("unique ids", ids.size === A.ACHIEVEMENTS.length);
  t("exactly 400 achievements", A.ACHIEVEMENTS.length === 400);
  t("tiers cover all", ["bronze","silver","gold","platinum"].every((x) => A.ACHIEVEMENTS.some((a) => a.tier === x)));
  t("categories cover all", ["duel","cup","career","global","guess","daily","legends"].every((x) => A.ACHIEVEMENTS.some((a) => a.category === x)));
  t("every entry has metric/target", A.ACHIEVEMENTS.every((a) => !!a.metric && a.target > 0));
  for (const req of ["clean_sheet", "comeback", "cup_winner"]) t(`required id ${req}`, ids.has(req));
  for (const b of C.BOOSTS) if (b.unlock) t(`boost ${b.id} unlock id exists`, ids.has(b.unlock));
  for (const a of A.ACHIEVEMENTS) {
    t(`${a.id} copy has no em dash/semicolon`, !/[\u2014;]/.test(a.title + a.blurb));
    t(`${a.id} has title and blurb`, a.title.length > 0 && a.blurb.length > 0);
  }

  // ---- (a) 100 real cups
  const ERAS = ERA_PACKS.map((p) => p.id);
  const forms = Object.keys(C.FORMATIONS) as CT.FormationId[];
  const seen = new Set<string>();
  for (let g = 0; g < RUNS; g++) {
    const level = ((g % 5) + 1) as CT.Level;
    const draftEras = g % 3 === 0 ? ERAS : g % 3 === 1 ? [ERAS[g % ERAS.length]!] : [ERAS[g % ERAS.length]!, ERAS[(g + 2) % ERAS.length]!];
    const cfg: CT.CupConfig = { seed: 9000 + g * 31, cupEra: g % 4 === 0 ? "all" : ERAS[g % ERAS.length]!, draftEras, level, size: g % 2 ? 16 : 8, formation: forms[g % forms.length]! };
    const s = C.newCup(cfg);
    C.autoDraft(s, 70 + (g % 4) * 5, g % 3);
    let guard = 0;
    while (s.phase === "bracket" && guard++ < 6) C.playRound(s, g % 2 ? C.bestBoostFor(s) : undefined);
    const got = A.evaluateCup(s);
    const set = new Set(got);
    got.forEach((x) => seen.add(x));
    const tag = `cup${g}`;
    const ms = C.userMatches(s), wins = ms.filter((r) => r.winner === "you");
    t(`${tag} ids valid and unique`, got.every((x) => ids.has(x)) && set.size === got.length);
    t(`${tag} deterministic`, JSON.stringify(A.evaluateCup(s)) === JSON.stringify(got));
    t(`${tag} invincible => champion, 0 conceded`, !set.has("invincible") || (s.champion === "you" && ms.every((r) => C.userGoals(r)[1] === 0)));
    t(`${tag} invincible => clean_sheet, cup_winner`, !set.has("invincible") || (set.has("clean_sheet") && set.has("cup_winner")));
    t(`${tag} clean_sheet => a won tie with 0 against`, !set.has("clean_sheet") || wins.some((r) => C.userGoals(r)[1] === 0));
    t(`${tag} cup_winner iff champion`, set.has("cup_winner") === (s.champion === "you"));
    t(`${tag} first_blood iff a win`, set.has("first_blood") === (wins.length > 0));
    t(`${tag} comeback => a won tie with an opponent lead`, !set.has("comeback") || wins.some((r) => {
      const us = r.home === "you" ? 0 : 1; let a = 0, b = 0;
      for (const e of [...r.goalEvents].sort((x, y) => x.min - y.min)) { if (e.side === us) a++; else b++; if (b > a) return true; }
      return false;
    }));
    t(`${tag} shootout_hero => won pens`, !set.has("shootout_hero") || wins.some((r) => !!r.pens));
    t(`${tag} legend_slayer => champion on L5`, !set.has("legend_slayer") || (s.champion === "you" && level === 5));
    t(`${tag} time_traveller => champion, 4+ eras`, !set.has("time_traveller") || (s.champion === "you" && new Set(s.team.map((c) => C.eraOfSeason(c.season))).size >= 4));
    t(`${tag} finalist => played last round`, !set.has("finalist") || ms.some((r) => r.round === Math.log2(cfg.size) - 1));
    t(`${tag} champion => finalist`, s.champion !== "you" || set.has("finalist"));
    t(`${tag} golden_boot => 5 goals by one scorer`, !set.has("golden_boot") || (() => {
      const m = new Map<string, number>();
      for (const r of ms) for (const e of r.goalEvents) if (e.side === (r.home === "you" ? 0 : 1)) m.set(e.scorer, (m.get(e.scorer) ?? 0) + 1);
      return [...m.values()].some((n) => n >= 5);
    })());
    t(`${tag} one_club_lads => 5 same club`, !set.has("one_club_lads") || Object.values(s.team.reduce((o: Record<string, number>, c) => (o[c.club] = (o[c.club] ?? 0) + 1, o), {})).some((n) => n >= 5));
    t(`${tag} sunday_best/goal_fest consistent`, (!set.has("sunday_best") || wins.some((r) => C.userGoals(r)[0] - C.userGoals(r)[1] >= 4)) && (!set.has("goal_fest") || ms.some((r) => C.userGoals(r)[0] >= 5)));
    t(`${tag} extra_time_hero => won in ET`, !set.has("extra_time_hero") || wins.some((r) => r.extraTime && !r.pens));
    t(`${tag} icon_xi => 3 icons`, !set.has("icon_xi") || s.team.filter((c) => c.tier === "icon").length >= 3);
    t(`${tag} giant_killer => a won tie vs stronger side`, !set.has("giant_killer") || wins.some((r) => s.teams[r.home === "you" ? r.away : r.home]!.rating.overall - s.teams.you!.rating.overall >= 4));
  }
  console.log(`cup achievements seen across ${RUNS} cups: ${[...seen].sort().join(", ")}`);
  t("cups produce at least 6 distinct achievements", seen.size >= 6);
  // draft-phase state does not throw
  t("evaluateCup on fresh draft", A.evaluateCup(C.newCup({ seed: 1, cupEra: "p10", draftEras: ["p10"], level: 3, size: 8, formation: "4-4-2" })).length === 0);

  // ---- (b) persistence
  A.resetAchievements();
  const heard: string[] = [];
  const off = A.subscribe((a) => heard.push(a.id));
  t("award new returns true", A.award("first_win") === true);
  t("award dup returns false", A.award("first_win") === false);
  t("award unknown false", A.award("nope") === false);
  t("notified once", heard.filter((x) => x === "first_win").length === 1);
  t("awardMany returns only new", JSON.stringify(A.awardMany(["first_win", "big_margin", "big_margin"])) === JSON.stringify(["big_margin"]));
  const date = A.unlockedAt("first_win");
  t("date is ISO", !!date && !isNaN(Date.parse(date)));
  t("stored in key", !!mem.get("tm-achievements-v1") && JSON.parse(mem.get("tm-achievements-v1")!).first_win === date);
  A.reloadAchievements();
  t("round trip", A.unlockedIds().includes("first_win") && A.unlockedAt("first_win") === date);
  off(); A.award("landslide");
  t("unsubscribe stops notify", !heard.includes("landslide"));
  A.resetAchievements(); mem.set("tm-achievements-v1", "{not json");
  A.reloadAchievements();
  t("corrupt JSON recovers empty", A.unlockedIds().length === 0);
  t("award works after corrupt", A.award("first_win") === true);
  mem.set("tm-achievements-v1", JSON.stringify(["a", "b"]));
  A.reloadAchievements();
  t("array payload ignored", A.unlockedIds().length === 0);
  mem.set("tm-achievements-v1", JSON.stringify({ first_win: 5, bogus: "2020-01-01", clean_sheet: "2020-01-01T00:00:00.000Z" }));
  A.reloadAchievements();
  t("bad entries filtered", JSON.stringify(A.unlockedIds()) === JSON.stringify(["clean_sheet"]));
  broken = true; A.reloadAchievements();
  t("blocked storage does not throw", (() => { try { return A.award("comeback") === true && A.award("comeback") === false; } catch { return false; } })());
  t("memory fallback holds", A.unlockedIds().includes("comeback"));
  broken = false;
  // globals cascade
  A.resetAchievements();
  A.awardMany(["clean_sheet", "comeback", "cup_winner"]);
  t("boost_collector auto-awarded", A.unlockedIds().includes("boost_collector"));
  A.awardMany(["first_win", "first_career"]);
  t("all_rounder auto-awarded", A.unlockedIds().includes("all_rounder"));
  for (const a of A.ACHIEVEMENTS) A.award(a.id);
  t("everything unlockable", A.unlockedIds().length === A.ACHIEVEMENTS.length);
  t("completionist pure", A.evaluateGlobal(A.ACHIEVEMENTS.map((a) => a.id)).includes("completionist"));
  t("ten_up needs 10", !A.evaluateGlobal(["first_win"]).includes("ten_up"));
  A.resetAchievements();

  // ---- (c) 100 careers
  const clubs = ["Arsenal", "Leeds", "Burnley", "Wigan", "Reading", "Barnsley", "Bristol City", "Stoke", "Millwall", "Preston"];
  let careerSeen = new Set<string>();
  for (let i = 0; i < RUNS; i++) {
    const club = clubs[i % clubs.length]!;
    const start = 2000 + (i % 24);
    let c: any;
    try {
      c = M.newCareer("Rig", club, start);
      const seasons = 1 + (i % 3);
      for (let s = 0; s < seasons; s++) {
        let guard = 0;
        while (c.phase !== "review" && guard++ < 90) {
          if (c.phase === "sacked") { const j = M.jobOffers(c); if (j[0]) M.takeJob(c, j[0]); else break; }
          if (c.phase === "january" || c.phase === "preseason") c.phase = "season";
          M.playWeek(c);
        }
        const got = CA.evaluateCareer(c);
        got.forEach((x) => careerSeen.add(x));
        t(`career${i}/${s} valid ids`, got.every((x) => ids.has(x)) && new Set(got).size === got.length);
        t(`career${i}/${s} first_career after a season`, got.includes("first_career"));
        t(`career${i}/${s} veteran => five_seasons`, !got.includes("veteran") || got.includes("five_seasons"));
        if (s < seasons - 1) M.startNextSeason(c);
      }
    } catch (e) { t(`career${i} threw ${(e as Error).message}`, false); }
  }
  console.log(`career achievements seen: ${[...careerSeen].sort().join(", ")}`);
  const fake: any = { seasonsPlayed: 11, trophies: ["Premier League 2001/02", "Premier League 2002/03", "Premier League 2003/04"], phase: "sacked", userClub: "X",
    history: [{ season: 2000, club: "X", league: "CH", pos: 2, pts: 1 }, { season: 2001, club: "X", league: "PL", pos: 1, pts: 1 }, { season: 2002, club: "X", league: "ES", pos: 1, pts: 1 }],
    clubs: { X: { league: "ES", balance: 150 } }, players: { p: { club: "X", wage: 400 } } };
  const fg = CA.evaluateCareer(fake);
  for (const id of ["first_career", "promotion", "champion", "trophy_cabinet", "five_seasons", "veteran", "top_flight", "abroad", "giant_wage", "deep_pockets", "the_sack"]) t(`synthetic career has ${id}`, fg.includes(id));
  const empty: any = { seasonsPlayed: 0, trophies: [], phase: "preseason", userClub: "X", history: [], clubs: { X: { league: "L2", balance: 1 } }, players: {} };
  t("fresh career earns nothing", CA.evaluateCareer(empty).length === 0);

  // ---- (d) duel tables
  const D = (won: boolean, vsCpu: boolean, margin: number, teamSize: 7 | 11) => A.evaluateDuel({ won, vsCpu, margin, teamSize, mode: "x" }).sort().join(",");
  const table: [boolean, boolean, number, 7 | 11, string][] = [
    [false, true, 100, 7, ""], [false, false, 100, 11, ""],
    [true, true, 0, 7, "first_win,win_cpu_7"], [true, true, 0, 11, "first_win,win_cpu_11"],
    [true, true, 19.9, 7, "first_win,win_cpu_7"], [true, true, 20, 7, "big_margin,first_win,win_cpu_7"],
    [true, true, 59, 11, "big_margin,first_win,win_cpu_11"], [true, true, 60, 11, "big_margin,first_win,landslide,win_cpu_11"],
    [true, false, 0, 7, "beat_human,first_win"], [true, false, 25, 11, "beat_human,big_margin,first_win"],
    [true, false, 80, 7, "beat_human,big_margin,first_win,landslide"], [true, true, -5, 7, "first_win,win_cpu_7"],
  ];
  table.forEach(([w, v, m, n, want], i) => t(`duel row ${i}`, D(w, v, m, n) === want));
  for (const x of A.evaluateDuel({ won: true, vsCpu: true, margin: 99, teamSize: 11, mode: "m" })) t(`duel id ${x} valid`, ids.has(x));
  t("evaluators are pure (nothing awarded)", A.unlockedIds().length === 0);

  // ---- generic metric engine
  A.resetAchievements();
  A.recordMetric("duel.wins", 1, {}, "add");
  t("metric unlocks first_win", A.unlockedIds().includes("first_win"));
  A.recordMetric("duel.wins", 4, { mode: "classic" }, "add");
  A.recordMetric("duel.wins", 1, { mode: "classic" }, "add");
  t("filtered metric unlocks classic 5", A.unlockedIds().includes("duel_classic_wins_5"));
  A.recordMetric("cup.bestTeamRating", 90);
  t("best metric unlocks rating achievement", A.ACHIEVEMENTS.some((a) => a.metric === "cup.bestTeamRating" && a.target <= 90 && A.unlockedIds().includes(a.id)));
  A.resetAchievements();

  // ---- sound never throws (no AudioContext in node)
  const names = ["tap", "flip", "sign", "goal", "whistle", "win", "lose", "unlock", "error"] as const;
  t("sound play never throws without AudioContext", (() => { try { names.forEach((n) => S.play(n)); return true; } catch { return false; } })());
  let heardMute: boolean | null = null;
  const offm = S.subscribeMute((m) => { heardMute = m; });
  S.setMuted(true);
  t("mute persists", mem.get("tm-muted-v1") === "1" && S.isMuted() && heardMute === true);
  offm(); S.setMuted(false);
  t("unmute persists", mem.get("tm-muted-v1") === "0" && !S.isMuted());

  console.log(`\nachievements rig: ${pass} passed, ${fail} failed (${pass + fail} checks)`);
  if (fail) { console.log(fails.join("\n")); process.exit(1); }
}
main().catch((e) => { console.error(e); process.exit(1); });
