// Draft Cup link/fair-cup rig. Usage: tsx scripts/link_cup_rig.ts [n=200]
import * as C from "../client/src/draftcup";
import { ERA_PACKS, ALL_LEAGUES, loadExtraLeagues } from "../client/src/game";

const N = Number(process.argv[2] ?? 200);
const ALL = ERA_PACKS.map((p) => p.id);
const issues: string[] = [];
let checks = 0;
const ok = (c: boolean, m: string) => { checks++; if (!c && issues.length < 40) issues.push(m); };
const rng = { r: 12345 };
const pick = <T,>(a: readonly T[]): T => a[Math.floor(C.rand(rng) * a.length)]!;

function randomCfg(): C.CupConfig {
  const n = 1 + Math.floor(C.rand(rng) * 3);
  const bag = [...ALL];
  const draftEras: string[] = [];
  for (let i = 0; i < n; i++) draftEras.push(bag.splice(Math.floor(C.rand(rng) * bag.length), 1)[0]!);
  const wide = C.rand(rng) < 0.3;
  const cfg: C.CupConfig = {
    seed: (C.rand(rng) * 4294967296) >>> 0, cupEra: pick(["all", ...ALL]), draftEras,
    level: pick([1, 2, 3, 4, 5] as const), size: pick([8, 16] as const), formation: pick(Object.keys(C.FORMATIONS)) as C.FormationId, fair: true,
  };
  if (wide) cfg.leagues = [...ALL_LEAGUES].filter(() => C.rand(rng) < 0.5).slice(0, 11);
  if (cfg.leagues && !cfg.leagues.length) delete cfg.leagues;
  return cfg;
}
const ids = (cs: C.Card[]) => cs.map((c) => c.pid ?? c.id ?? c.name).join(",");
const sig = (s: C.CupState) => Object.keys(s.teams).filter((k) => k !== "you").sort().map((k) => `${s.teams[k]!.name}:${Math.round(s.teams[k]!.rating.overall * 10)}`).join("|") + "#" + s.bracket[0]!.map((i) => s.teams[i]!.name).join(">");
const livePack = (cs: C.Card[]) => cs.length > 0 && cs.every((c) => !!c?.pid);

function play(cfg: C.CupConfig, thresh: number, noise: number): C.CupState {
  const s = C.newCup(cfg, []);
  C.autoDraft(s, thresh, noise);
  let g = 0;
  while (s.phase === "bracket" && g++ < 6) C.playRound(s, C.bestBoostFor(s));
  return s;
}

function checkSparse(tag: string, cfg: C.CupConfig) {
  const depth = C.poolDepth(cfg.draftEras, cfg.leagues ?? []);
  ok(depth.min === 0, `${tag}: expected an empty position pool, got min ${depth.min}`);
  let s: C.CupState | undefined;
  try { s = C.newCup(cfg, []); } catch (e) { ok(false, `${tag}: newCup threw ${e}`); }
  if (!s) return;
  ok(livePack(s.pack), `${tag}: first pack missing cards`);
  if (s.rerolls > 0) {
    C.reroll(s);
    ok(livePack(s.pack), `${tag}: reroll pack missing cards`);
  }
  C.autoDraft(s, 70, 0);
  ok(s.team.length === 11 && s.team.every((c) => !!c?.pid), `${tag}: autoDraft team size ${s.team.length}`);
  ok(s.phase !== "draft", `${tag}: stuck in draft`);
  let g = 0;
  while (s.phase === "bracket" && g++ < 6) C.playRound(s, C.bestBoostFor(s));
  ok(s.phase === "done" && (!!s.champion || s.eliminatedIn !== undefined), `${tag}: cup did not finish: ${s.phase}`);
  for (const t of Object.values(s.teams)) {
    ok(t.cards.length === 11 && t.cards.every((c) => !!c?.pid), `${tag}: AI team ${t.name} incomplete`);
  }
}

(async () => {
  await loadExtraLeagues();

  for (let i = 0; i < N; i++) {
    const cfg = randomCfg();
    // 1. Code round trip.
    const back = C.decodeCup(C.encodeCup(cfg));
    ok(!!back && C.encodeCup(back) === C.encodeCup(cfg), `round trip failed ${C.encodeCup(cfg)}`);
    ok(!!back && back.fair === true && back.seed === cfg.seed && back.level === cfg.level && back.size === cfg.size, `fields lost ${C.encodeCup(cfg)}`);
    // 2. Same code, two different drafters.
    const a = C.newCup(cfg, []);
    const b = C.newCup(back ?? cfg, []);
    ok(livePack(a.pack) && livePack(b.pack), `empty or undefined pack for ${C.encodeCup(cfg)}`);
    ok(ids(a.pack) === ids(b.pack), `first pack differs for ${C.encodeCup(cfg)}`);
    ok(ids(C.newCup(cfg, []).pack) === ids(a.pack), "newCup not deterministic");
    const pa = play(cfg, 70, 0), pb = play(back ?? cfg, 90, 6);
    ok(pa.phase !== "draft" && pb.phase !== "draft", "cup stuck in draft");
    ok(sig(pa) === sig(pb), `opponents or bracket differ for ${C.encodeCup(cfg)}`);
    ok(pa.team.length === 11 && pb.team.length === 11, "team not full");
    // 3. Same drafter, same cup, same result.
    const pc = play(cfg, 70, 0);
    ok(JSON.stringify(pa) === JSON.stringify(pc), "replay differs");
    // 4. Rerolling changes the pack, and reroll number is stable per slot.
    const r1 = C.newCup(cfg, []); const r2 = C.newCup(cfg, []);
    if (r1.rerolls > 0) { C.reroll(r1); C.reroll(r2); ok(ids(r1.pack) === ids(r2.pack), "reroll not deterministic"); }
    if (r1.rerolls >= 0 && a.rerolls > 0) { const c0 = ids(a.pack); const c = C.newCup(cfg, []); C.reroll(c); ok(ids(c.pack) !== c0 || c.pack.length < 2, "reroll gave same pack"); }
    // 5. Fair pack at slot 1 matches when the first pick is the same.
    const x = C.newCup(cfg, []), y = C.newCup(cfg, []);
    C.pickCard(x, 0); C.pickCard(y, 0);
    ok(ids(x.pack) === ids(y.pack), "slot 1 pack differs after same pick");
    // 6. Phase sanity.
    for (const s of [pa, pb]) ok(s.phase === "done" && (!!s.champion || s.eliminatedIn !== undefined), `cup did not finish: ${s.phase}`);
  }

  // Sparse league+era slices: Championship has no 1990-95 cards, Portugal has no keepers then.
  checkSparse("CH p90", { seed: 424242, cupEra: "p90", draftEras: ["p90"], level: 3, size: 8, formation: "4-4-2", fair: true, leagues: ["CH"] });
  checkSparse("PT p90", { seed: 434343, cupEra: "p90", draftEras: ["p90"], level: 4, size: 8, formation: "4-3-3", fair: true, leagues: ["PT"] });

  // Malformed codes must be rejected, never throw.
  const bad = ["", "1", "garbage", "2.a.all.eras.1.8.4-4-2.-", "1.zzzzzzzzzzzz.all.x.1.8.4-4-2.-", "1.a.nope.x.1.8.4-4-2.-", "1.a.all.x.9.8.4-4-2.-", "1.a.all.x.1.9.4-4-2.-", "1.a.all.x.1.8.9-9-9.-", `1.a.all.${ALL[0]}_${ALL[0]}.1.8.4-4-2.-`, `1.a.all.${ALL[0]}.1.8.4-4-2.XX`, `1.a.all.${ALL[0]}.1.8.4-4-2.PL_PL`, "1.-5.all.a.1.8.4-4-2.-"];
  for (const code of bad) { let r: unknown; try { r = C.decodeCup(code); } catch { r = "threw"; } ok(r === undefined, `accepted bad code "${code}": ${JSON.stringify(r)}`); }

  // Non-fair cups keep the old behaviour: still deterministic per seed.
  for (let i = 0; i < 30; i++) {
    const cfg = { ...randomCfg(), fair: undefined };
    ok(JSON.stringify(play(cfg, 78, 0)) === JSON.stringify(play(cfg, 78, 0)), "non-fair not deterministic");
  }
  console.log(`link cup rig: ${checks} checks, ${issues.length} issues`);
  for (const m of issues) console.log(" -", m);
  process.exit(issues.length ? 1 : 0);
})();
