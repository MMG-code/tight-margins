// Daily Challenge rig: seeded determinism, streak/record, share cards,
// cup narrative and Guess Who clue wording. Run: npm run rig:daily
// Exits non-zero on any failure. No Math.random in the paths under test:
// a seeded daily must be byte-identical for everyone, every run.
import * as G from "../client/src/game";
import {
  dailyDuelPlan, dailyShareText, dailyStats, emptyRecord, recordResult, spanForPlan,
  type DailyRecord,
} from "../client/src/daily";
import { cupNarrative, type CupRunInput } from "../client/src/cupnarrative";
import { buildGame, dailyRound, leaks, DEFAULT_CFG } from "../client/src/guesswho";

let failures = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) { failures++; console.log(`FAIL ${name} ${detail}`); }
  return ok;
};
const dates = Array.from({ length: 50 }, (_, i) =>
  new Date(Date.UTC(2026, 11, 21 + i)).toISOString().slice(0, 10));

function resolvePlan(date: string) {
  const plan = dailyDuelPlan(date);
  const formation = G.FORMATIONS[plan.teamSize];
  let packs = plan.packs;
  let starts = G.validSpanStarts(packs, plan.leagues as G.League[], formation);
  if (!starts.length) { packs = [...G.ALL_PACK_IDS]; starts = G.validSpanStarts(packs, plan.leagues as G.League[], formation); }
  const spanStart = spanForPlan(plan, starts);
  const budget = spanStart === null ? 0
    : Math.max(5, Math.round((G.eraBudget(spanStart, plan.leagues as G.League[], formation) * plan.tierMult) / 5) * 5);
  return { plan, packs, spanStart, budget };
}

/** Play a seeded daily CPU-vs-CPU to full time; return a fingerprint. */
function playSeeded(date: string): string {
  const { plan, packs, spanStart, budget } = resolvePlan(date);
  if (spanStart === null) return "NO-SPAN";
  let s = G.newGame({
    names: ["You", "The Gaffer (CPU)"], cpu: true, mode: plan.mode, teamSize: plan.teamSize,
    leagues: plan.leagues as G.League[], packs, spanStart, budget,
    seed: plan.seed, daily: date,
  });
  const dealt: string[] = [];
  let guard = 0;
  while (s.phase !== "final" && guard++ < 900) {
    if (s.phase === "draft" || s.phase === "window-draft") {
      if (!s.queue[0]) break;
      dealt.push(s.cards.map((c) => c.playerId ?? c.managerName ?? "?").join(","));
      s = G.cpuMaybeBuyClue(s);
      s = G.applyPick(s, G.cpuPickIndex(s));
    } else if (s.phase === "season") s = G.advanceSeason(s);
    else if (s.phase === "window-sell") {
      const d = G.cpuSellDecision(s, s.sellTurn);
      s = G.applySell(s, s.sellTurn, d.slots, d.sack);
    } else if (s.phase === "swap") {
      const d = G.cpuSwapDecision(s, s.sellTurn);
      s = G.applySwap(s, s.sellTurn, d.slot, d.leftoverId);
    } else break;
  }
  const f: [number, number] = [G.finalSide(s, 0).total, G.finalSide(s, 1).total];
  return JSON.stringify({ phase: s.phase, dealt, f, rng: s.rng, slotOrder: s.slotOrder });
}

// 1. Plans: deterministic, distinct seeds, always resolvable.
const seeds = new Set<number>();
let modes = new Set<string>(), sizes = new Set<number>();
for (const date of dates) {
  const a = dailyDuelPlan(date), b = dailyDuelPlan(date);
  check(`plan deterministic ${date}`, JSON.stringify(a) === JSON.stringify(b));
  seeds.add(a.seed); modes.add(a.mode); sizes.add(a.teamSize);
  check(`plan resolves ${date}`, resolvePlan(date).spanStart !== null);
}
check("50 distinct seeds", seeds.size === 50, `got ${seeds.size}`);
console.log(`plans: modes=${[...modes].join("/")} sizes=${[...sizes].join("/")}`);

// 2. Seeded games: identical fingerprint on replay, different across days.
const prints = new Set<string>();
for (const date of dates) {
  const a = playSeeded(date), b = playSeeded(date);
  check(`seeded game deterministic ${date}`, a === b);
  check(`seeded game finishes ${date}`, a.includes('"phase":"final"'), a.slice(0, 80));
  prints.add(a);
}
check("50 days deal differently", prints.size === 50, `got ${prints.size}`);
console.log("seeded duel: 50/50 deterministic full games");

// 3. Unseeded games still work and carry no rng state.
{
  const s = G.newGame({
    names: ["A", "B"], cpu: true, mode: "classic", teamSize: 7,
    leagues: ["PL"], packs: [...G.ALL_PACK_IDS], spanStart: 2016, budget: 100,
  });
  check("unseeded has no rng", s.rng === undefined && s.daily === undefined);
  check("unseeded deals cards", s.cards.length === 5);
}

// 4. Record/streak: first result sticks, streak survives an unplayed today.
{
  let rec: DailyRecord = emptyRecord();
  rec = recordResult(rec, "2026-12-19", "duel", { won: true, label: "Won" }).rec;
  rec = recordResult(rec, "2026-12-20", "cup", { won: false, label: "Out" }).rec;
  const again = recordResult(rec, "2026-12-20", "cup", { won: true, label: "Champions" });
  check("first result sticks", !again.recorded && again.rec.days["2026-12-20"]?.cup?.label === "Out");
  rec = recordResult(rec, "2026-12-20", "duel", { won: true, label: "Won" }).rec;
  rec = recordResult(rec, "2026-12-20", "guess", { won: true, label: "Solved in 3" }).rec;
  const st = dailyStats(rec, "2026-12-21");
  check("streak alive next morning", st.streak === 2, `got ${st.streak}`);
  check("best streak", st.bestStreak === 2);
  check("full day counted", st.fullDays === 1);
  check("per-mode tally", st.perMode.duel.played === 2 && st.perMode.duel.won === 2 && st.perMode.cup.won === 0);
  const stale = dailyStats(rec, "2026-12-23");
  check("streak lapses after a missed day", stale.streak === 0, `got ${stale.streak}`);
  const share = dailyShareText("2026-12-20", rec);
  check("share squares", share.includes("🟩🟥🟩"), share);
  check("share has no answers", !/solved.*[A-Z][a-z]+ [A-Z][a-z]+/.test(share));
  console.log(`share card:\n${share}`);
}

// 5. Cup narrative: deterministic, beats per match, pens/comeback/routs read right.
{
  const run: CupRunInput = {
    size: 8, levelLabel: "Pro", champion: true,
    matches: [
      { roundName: "Quarter-final", opponent: "Harbour Rovers", gf: 4, ga: 0, goalOrder: [0, 0, 0, 0], topScorer: "A. Striker", topScorerGoals: 3 },
      { roundName: "Semi-final", opponent: "Ironworks United", gf: 2, ga: 1, goalOrder: [1, 0, 0], boostLabel: "Second Wind" },
      { roundName: "Final", opponent: "Kingsway City", gf: 1, ga: 1, pens: [4, 2], goalOrder: [0, 1] },
    ],
    boostsUsed: ["Second Wind", "Lucky Charm"],
  };
  const a = cupNarrative(run), b = cupNarrative(run);
  check("narrative deterministic", JSON.stringify(a) === JSON.stringify(b));
  check("beat per match", a.beats.length === 3);
  check("rout beat", /demolition|swept aside|walked through/.test(a.beats[0]!), a.beats[0]);
  check("comeback beat", /behind|struck first/.test(a.beats[1]!), a.beats[1]);
  check("pens beat", /pens|shootout|penalties/.test(a.beats[2]!), a.beats[2]);
  check("share line", a.shareLine.includes("🟩🟩🟨"), a.shareLine);
  const out = cupNarrative({ ...run, champion: false, eliminatedIn: "Semi-final", matches: run.matches.slice(0, 2) });
  check("exit headline", out.headline.includes("Semi-final"), out.headline);
  console.log(`narrative sample:\n${a.headline}\n${a.beats.join("\n")}\n${a.verdict}`);
}

// 6. Guess Who wording: deterministic, leak-free, grammatical spot checks.
{
  const rounds = buildGame({ kind: "ladder", cfg: DEFAULT_CFG, seed: 12345, rounds: 25 });
  check("rounds built", rounds.length === 25, `got ${rounds.length}`);
  let clueCount = 0;
  for (const r of rounds) {
    for (const c of r.clues) {
      clueCount++;
      check(`clue clean ${r.name}/${c.kind}`, !/undefined|NaN|\[object/.test(c.text), c.text);
      if (c.kind !== "initials") check(`clue no leak ${r.name}/${c.kind}`, !leaks(r.name, c.text), c.text);
      check(`clue ends properly ${r.name}/${c.kind}`, /[.!]$/.test(c.text.trim()), c.text);
    }
  }
  const daily1 = dailyRound("2026-12-21"), daily2 = dailyRound("2026-12-21");
  check("daily guess deterministic", JSON.stringify(daily1.clues) === JSON.stringify(daily2.clues));
  const sample = rounds[0]!;
  console.log(`clue sample (${sample.name}):\n${sample.clues.map((c) => `- [${c.label}] ${c.text}`).join("\n")}`);
  console.log(`clues checked: ${clueCount}`);
}

console.log(failures ? `\n${failures} FAILURES` : "\nALL DAILY RIG CHECKS PASSED");
process.exit(failures ? 1 : 0);
