// Two-player Draft Cup rig. Usage: tsx scripts/twop_cup_rig.ts [games=100]
import * as C from "../client/src/draftcup";
import * as T from "../client/src/draftcup2p";
import { ALL_LEAGUES, ERA_PACKS, loadExtraLeagues } from "../client/src/game";

const N = Number(process.argv[2] ?? 100);
const ERAS = ERA_PACKS.map((p) => p.id);
const issues: string[] = [];
const note = (m: string) => { if (issues.length < 40) issues.push(m); };
let z = 24681357;
const rnd = () => { z = (Math.imul(z, 1664525) + 1013904223) >>> 0; return z / 4294967296; };

const best = (s: T.TwoPState) => s.pack.reduce((bi, c, i, a) => (c.rating > a[bi]!.rating ? i : bi), 0);
const sig = (s: T.TwoPState) => s.teams.map((t) => t.map((c) => c.id).join()).join("|") + JSON.stringify(s.matches.map((m) => [m.goals, m.pens, m.winner]));

(async () => {
  await loadExtraLeagues();
  let packsCompared = 0, packsDiffer = 0, rerollsChecked = 0, rerollsChanged = 0, ties = 0, series3 = 0, pens = 0, p1wins = 0, resumed = 0;
  for (let g = 0; g < N; g++) {
    const ne = 1 + Math.floor(rnd() * 5);
    const eb = [...ERAS];
    const draftEras: string[] = [];
    for (let i = 0; i < ne; i++) draftEras.push(eb.splice(Math.floor(rnd() * eb.length), 1)[0]!);
    const leagues: string[] | undefined = g % 2 ? undefined : ALL_LEAGUES.filter(() => rnd() < 0.7);
    const lg = leagues && leagues.length ? leagues : undefined;
    if (lg && C.poolDepth(draftEras, lg).thin.length) continue;
    const cfg: T.TwoPConfig = {
      seed: 90000 + g, draftEras, leagues: lg, formation: Object.keys(C.FORMATIONS)[g % 5] as C.FormationId,
      format: g % 3 === 0 ? 1 : 3, names: ["Sam", g % 7 === 0 ? "sam" : "Alex"],
    };
    const mode = g % 4; // 0 best, 1 mirrored best, 2 random, 3 mirrored with rerolls
    const make = () => {
      const s = T.newTwoP(cfg);
      const seenPacks: string[][] = [[], []];
      let guard = 0;
      while (s.phase === "draft" && guard++ < 200) {
        const p = T.turnOf(s);
        if (new Set(s.pack.map((c) => c.pid)).size !== s.pack.length) note(`#${g}: duplicate pid in pack`);
        if (s.pack.some((c) => s.teams[p].some((t) => t.pid === c.pid))) note(`#${g}: pack offers already-signed player`);
        if (mode === 3 && s.rerolls[p] > 0 && s.pack[0] && s.pack[0].rating < 80) {
          const before = s.pack.map((c) => c.id).join();
          T.rerollTwoP(s);
          rerollsChecked++;
          if (s.pack.map((c) => c.id).join() !== before) rerollsChanged++;
          continue;
        }
        seenPacks[p]![T.slotOf(s)] = s.pack.map((c) => c.id).join();
        // JSON round trip every turn, as the UI does on every commit
        const copy = structuredClone(s) as T.TwoPState;
        Object.assign(s, JSON.parse(JSON.stringify(copy)));
        resumed++;
        const idx = mode === 2 ? Math.floor(rnd() * s.pack.length) : best(s);
        T.pickTwoP(s, idx);
      }
      return { s, seenPacks };
    };
    const { s, seenPacks } = make();
    if (s.phase !== "boost") { note(`#${g}: draft did not end in boost phase (${s.phase})`); continue; }
    for (let i = 0; i < 2; i++) {
      const t = s.teams[i]!;
      if (t.length !== 11 || new Set(t.map((c) => c.pid)).size !== 11) note(`#${g}: team ${i} not 11 unique`);
      const slots = C.FORMATIONS[cfg.formation]!.slots;
      t.forEach((c, k) => { if (c.pos !== slots[k]) note(`#${g}: slot ${k} wrong pos`); });
      if (lg) for (const c of t) if (!lg.includes(c.league)) note(`#${g}: card outside leagues`);
    }
    if (s.cfg.names[0].toLowerCase() === s.cfg.names[1].toLowerCase()) note(`#${g}: duplicate names`);
    // Mason 2026-12-31: each player gets a fresh random page, never the
    // same pack the other player saw for that slot. A single coincidental
    // identical page is possible in a thin pool, so assert on the rate
    // across the run below, and flag any game where most slots match.
    let sameThisGame = 0;
    for (let k = 0; k < 11; k++) {
      packsCompared++;
      if (seenPacks[0]![k] !== seenPacks[1]![k]) packsDiffer++; else sameThisGame++;
    }
    if (sameThisGame > 2) note(`#${g}: ${sameThisGame}/11 packs identical between players`);
    // play the rest through the engine with JSON round trips
    let guard = 0;
    while ((s.phase as string) !== "done" && guard++ < 50) {
      if (s.phase === "boost") {
        const p = T.boostTurn(s)!;
        if (s.boostOffer[p].length !== 3 || new Set(s.boostOffer[p]).size !== 3) note(`#${g}: bad boost offer`);
        if (s.boostOffer[p].some((id) => C.boostById(id)?.unlock)) note(`#${g}: locked boost offered`);
        if (T.chooseBoostTwoP(s, "not-a-boost") !== undefined) note(`#${g}: bad boost accepted`);
        T.chooseBoostTwoP(s, s.boostOffer[p][Math.floor(rnd() * 3)]!);
      } else if (s.phase === "played") {
        const m = T.lastMatch(s)!;
        if (m.goals[0] === m.goals[1] && !m.pens) note(`#${g}: draw without pens`);
        if (m.goals[0] + m.goals[1] !== m.goalEvents.length) note(`#${g}: goal event mismatch`);
        if (m.pens) pens++;
        T.afterMatch(s);
      }
      Object.assign(s, JSON.parse(JSON.stringify(s)));
    }
    if ((s.phase as string) !== "done" || s.winner === undefined) { note(`#${g}: not finished`); continue; }
    const need = cfg.format === 3 ? 2 : 1;
    if (Math.max(...s.wins) !== need) note(`#${g}: winner wins ${s.wins}`);
    if (s.matches.length > (cfg.format === 3 ? 3 : 1)) note(`#${g}: too many matches`);
    if (s.wins[0] + s.wins[1] !== s.matches.length) note(`#${g}: win count mismatch`);
    for (const t of s.built!) for (const v of Object.values(t.rating.lines)) if (!Number.isFinite(v)) note(`#${g}: NaN`);
    for (const m of s.matches) for (const v of [...m.goals, m.userStrength ?? 0, m.oppStrength ?? 0]) if (!Number.isFinite(v)) note(`#${g}: NaN in match`);
    if (cfg.format === 3) series3++;
    if (s.winner === 0) p1wins++;
    if (!T.shareTextTwoP(s).includes(s.cfg.names[s.winner])) note(`#${g}: share text lacks winner`);
    // determinism: replay the same moves headlessly from the same seed
    const again = make().s;
    let g2 = 0;
    while ((again.phase as string) !== "done" && g2++ < 50) {
      if (again.phase === "boost") { const p = T.boostTurn(again)!; T.chooseBoostTwoP(again, again.boostOffer[p][0]!); }
      else if (again.phase === "played") T.afterMatch(again);
    }
    // the first run used random boosts, so compare drafted XIs only
    if (again.teams.map((t) => t.map((c) => c.id).join()).join() !== s.teams.map((t) => t.map((c) => c.id).join()).join() && mode !== 2) note(`#${g}: draft not deterministic`);
    const a1 = T.newTwoP(cfg), a2 = T.newTwoP(cfg);
    T.autoPlayTwoP(a1, (st) => best(st)); T.autoPlayTwoP(a2, (st) => best(st));
    if (sig(a1) !== sig(a2)) note(`#${g}: full game not deterministic`);
    if (a1.phase !== "done") note(`#${g}: auto game unfinished`);
    ties++;
  }
  if (packsCompared && packsDiffer / packsCompared < 0.95) note(`packs differ in only ${packsDiffer}/${packsCompared} slot comparisons`);
  if (rerollsChecked && rerollsChanged / rerollsChecked < 0.95) note(`reroll changed page in only ${rerollsChanged}/${rerollsChecked}`);
  console.log(`two-player games run ${ties}/${N}, best-of-three ${series3}, with a shootout ${pens}, player 1 won ${p1wins}, packs differ ${packsDiffer}/${packsCompared}, rerolls changed page ${rerollsChanged}/${rerollsChecked}, round trips ${resumed}`);
  console.log(issues.length ? `ISSUES:\n${issues.join("\n")}` : "issues: none");
  if (issues.length) process.exitCode = 1;
})();
