// Draft Cup with the extra leagues ("wide" pool). Usage: tsx scripts/wide_cup_rig.ts [cups]
import * as C from "../client/src/draftcup";
import { ERA_PACKS, loadExtraLeagues, EXTRA_LEAGUES } from "../client/src/game";

const N = Number(process.argv[2] ?? 100);
const ALL = ERA_PACKS.map((p) => p.id);
const issues: string[] = [];
const note = (m: string) => { if (issues.length < 40) issues.push(m); };

function run(cfg: C.CupConfig): C.CupState {
  const s = C.newCup(cfg, []);
  C.autoDraft(s, 78);
  let rounds = 0;
  while (s.phase === "bracket" && rounds++ < 6) C.playRound(s, C.bestBoostFor(s));
  return s;
}
function check(s: C.CupState, tag: string) {
  if (s.phase !== "done") note(`${tag}: not finished`);
  if (s.team.length !== 11) note(`${tag}: team size ${s.team.length}`);
  if (new Set(s.team.map((c) => c.pid)).size !== 11) note(`${tag}: duplicate player`);
  for (const t of Object.values(s.teams)) {
    if (new Set(t.cards.map((c) => c.pid)).size !== 11) note(`${tag}: bad team ${t.name}`);
    for (const k of Object.values(t.rating.lines)) if (!Number.isFinite(k)) note(`${tag}: NaN line`);
  }
  for (const r of s.results) if (r.goals[0] === r.goals[1] && !r.pens) note(`${tag}: draw without pens`);
}

(async () => {
  const before = C.allCards();
  const coreSample = before.slice(0, 5000).map((c) => c.rating).join();
  const coreLen = before.length;
  const t0 = Date.now();
  await loadExtraLeagues();
  const extra = C.extraCards();
  console.log(`core cards ${coreLen}, extra cards ${extra.length} (built in ${Date.now() - t0}ms)`);
  // core ratings must not move when extras load
  const after = C.allCards();
  if (after.length !== coreLen || after.slice(0, 5000).map((c) => c.rating).join() !== coreSample) note("core ratings changed after loading extras");
  const mix: Record<string, number> = {};
  for (const c of extra) mix[c.tier] = (mix[c.tier] ?? 0) + 1;
  console.log("extra tier mix:", Object.entries(mix).map(([k, v]) => `${k} ${(v / extra.length * 100).toFixed(1)}%`).join(", "));
  const byLg: Record<string, { n: number; r: number }> = {};
  for (const c of extra) { const e = (byLg[c.league] ??= { n: 0, r: 0 }); e.n++; e.r += c.rating; }
  console.log("per league:", EXTRA_LEAGUES.map((l) => `${l} ${byLg[l]?.n ?? 0} cards avg ${byLg[l] ? (byLg[l]!.r / byLg[l]!.n).toFixed(1) : "-"}`).join(" | "));
  console.log("core avg rating:", (before.reduce((a, c) => a + c.rating, 0) / before.length).toFixed(1), "| top extra:", extra.sort((a, b) => b.rating - a.rating).slice(0, 4).map((c) => `${c.name} ${c.season} ${c.league} ${c.rating}`).join("; "));

  let wins = { wide: 0, core: 0 }, n = 0, withExtra = 0;
  for (let g = 0; g < N; g++) {
    const base = { seed: 31000 + g, cupEra: "all", draftEras: ALL, level: 3 as C.Level, size: 16 as const, formation: (Object.keys(C.FORMATIONS)[g % 5]) as C.FormationId };
    const w = run({ ...base, wide: true }); check(w, `wide#${g}`);
    const c = run({ ...base, wide: false }); check(c, `core#${g}`);
    if (w.champion === "you") wins.wide++;
    if (c.champion === "you") wins.core++;
    if (w.team.some((x) => EXTRA_LEAGUES.includes(x.league as never))) withExtra++;
    if (c.team.some((x) => EXTRA_LEAGUES.includes(x.league as never))) note(`core#${g}: extra-league card leaked into a core cup`);
    n++;
  }
  const dw = run({ seed: 5, cupEra: "all", draftEras: ALL, level: 3, size: 8, formation: "4-4-2", wide: true });
  const dw2 = run({ seed: 5, cupEra: "all", draftEras: ALL, level: 3, size: 8, formation: "4-4-2", wide: true });
  if (dw.team.map((x) => x.id).join() !== dw2.team.map((x) => x.id).join()) note("wide determinism failed");
  console.log(`${n} cups each: greedy win% wide ${(wins.wide / n * 100).toFixed(0)} vs core ${(wins.core / n * 100).toFixed(0)}; wide teams holding an extra-league card ${(withExtra / n * 100).toFixed(0)}%`);
  console.log(issues.length ? `ISSUES:\n${issues.join("\n")}` : "issues: none");
  if (issues.length) process.exitCode = 1;
})();
