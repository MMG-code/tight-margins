// Draft Cup league selection rig. Usage: tsx scripts/league_cup_rig.ts [cups=100]
import * as C from "../client/src/draftcup";
import { ALL_LEAGUES, CORE_LEAGUES, ERA_PACKS, loadExtraLeagues } from "../client/src/game";

const N = Number(process.argv[2] ?? 100);
const ERAS = ERA_PACKS.map((p) => p.id);
const issues: string[] = [];
const note = (m: string) => { if (issues.length < 40) issues.push(m); };

function run(cfg: C.CupConfig): C.CupState {
  const s = C.newCup(cfg, []);
  C.autoDraft(s, 78);
  let rounds = 0;
  while (s.phase === "bracket" && rounds++ < 6) C.playRound(s, C.bestBoostFor(s));
  return s;
}
const sig = (s: C.CupState) => s.team.map((c) => c.id).join() + "|" + JSON.stringify(s.results.map((r) => r.goals)) + "|" + Object.values(s.teams).map((t) => t.cards.map((c) => c.id).join()).join("/");
// small deterministic generator so the rig itself is repeatable
let z = 987654321;
const rnd = () => { z = (Math.imul(z, 1664525) + 1013904223) >>> 0; return z / 4294967296; };

(async () => {
  await loadExtraLeagues();
  let ran = 0, skipped = 0, extraSeen = 0, leagueCounts: Record<string, number> = {};
  for (let g = 0; g < N * 3 && ran < N; g++) {
    const k = 1 + Math.floor(rnd() * 11);
    const bag = [...ALL_LEAGUES];
    const leagues: string[] = [];
    for (let i = 0; i < k; i++) leagues.push(bag.splice(Math.floor(rnd() * bag.length), 1)[0]!);
    const ne = 1 + Math.floor(rnd() * 5);
    const eb = [...ERAS];
    const draftEras: string[] = [];
    for (let i = 0; i < ne; i++) draftEras.push(eb.splice(Math.floor(rnd() * eb.length), 1)[0]!);
    const cupEra = rnd() < 0.5 ? "all" : draftEras[0]!;
    const d = C.poolDepth(draftEras, leagues);
    const cupEras = cupEra === "all" ? ERAS : [cupEra];
    const d2 = C.poolDepth(cupEras, leagues);
    if (d.thin.length || d2.thin.length) { skipped++; continue; }
    const cfg: C.CupConfig = { seed: 7000 + g, cupEra, draftEras, level: ((g % 5) + 1) as C.Level, size: g % 3 === 0 ? 16 : 8, formation: Object.keys(C.FORMATIONS)[g % 5] as C.FormationId, leagues };
    const s = run(cfg);
    ran++;
    const lg = new Set(leagues);
    for (const t of Object.values(s.teams)) {
      if (t.cards.length !== 11 || new Set(t.cards.map((c) => c.pid)).size !== 11) note(`#${g}: bad team ${t.name}`);
      for (const c of t.cards) {
        if (!lg.has(c.league)) note(`#${g}: ${c.name} from ${c.league} not in ${leagues.join()}`);
        for (const v of Object.values(t.rating.lines)) if (!Number.isFinite(v)) note(`#${g}: NaN`);
        leagueCounts[c.league] = (leagueCounts[c.league] ?? 0) + 1;
      }
    }
    if (s.phase !== "done") note(`#${g}: unfinished`);
    for (const r of s.results) if (r.goals[0] === r.goals[1] && !r.pens) note(`#${g}: draw without pens`);
    if (sig(run(cfg)) !== sig(s)) note(`#${g}: not deterministic`);
    if (leagues.some((l) => !CORE_LEAGUES.includes(l as never))) extraSeen++;
  }
  // legacy and default equivalence
  for (let i = 0; i < 10; i++) {
    const base = { seed: 500 + i, cupEra: "all", draftEras: ERAS, level: 3 as C.Level, size: 8 as const, formation: "4-4-2" as C.FormationId };
    if (sig(run({ ...base, wide: true })) !== sig(run({ ...base, leagues: [...ALL_LEAGUES] }))) note(`legacy wide:true differs from all 11 (#${i})`);
    if (sig(run({ ...base })) !== sig(run({ ...base, leagues: [...CORE_LEAGUES] }))) note(`default differs from explicit core five (#${i})`);
    if (sig(run({ ...base, wide: false })) !== sig(run({ ...base }))) note(`wide:false differs from undefined (#${i})`);
    if (run({ ...base }).team.some((c) => !CORE_LEAGUES.includes(c.league as never))) note(`default cup leaked a non-core card (#${i})`);
  }
  // depth numbers for the UI warning
  const lone = ALL_LEAGUES.map((l) => `${l}:${C.poolDepth(ERAS, [l]).min}`).join(" ");
  const one = ALL_LEAGUES.map((l) => `${l}:${C.poolDepth(["p90"], [l]).min}`).join(" ");
  console.log(`cups run ${ran}, skipped as too thin ${skipped}, cups using an extra league ${extraSeen}`);
  console.log("min cards per position, one league, all eras:", lone);
  console.log("min cards per position, one league, 1990-95 only:", one);
  console.log("cards on drafted teams by league:", JSON.stringify(leagueCounts));
  console.log(issues.length ? `ISSUES:\n${issues.join("\n")}` : "issues: none");
  if (issues.length) process.exitCode = 1;
})();
