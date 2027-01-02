import { lazy, memo, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import {
  ALL_PACK_IDS,
  DATA,
  ERA_PACKS,
  SALE_FEE,
  applyBuySwapClue,
  applySackManager,
  clueCost,
  cpuSackDecision,
  salesCap,
  swapCap,
  LEAGUE_LABEL,
  PLAYERS,
  FORMATIONS,
  POS_LABEL,
  draftSeasonForSlot,
  formationOf,
  STAT_LABEL,
  advanceSeason,
  ageAt,
  applyBuyClue,
  applyPick,
  applySell,
  applySwap,
  cpuMaybeBuyClue,
  cpuPickIndex,
  cpuSellDecision,
  cpuSwapDecision,
  currentSeason,
  eraBudget,
  finalSide,
  isEstimated,
  managerStatValue,
  money,
  netWorth,
  newGame,
  normalizeGame,
  seasonLabel,
  signedMoney,
  statValue,
  swapOptions,
  teamValue,
  validSpanStarts,
  valuationYear,
  valueAt,
  type Card,
  type GameState,
  type League,
  type ClueCategory,
  type Mode,
  type Side,
  type TeamSize,
} from "./game";
import { MANAGERS, TROPHY_BONUS, priorTrophies } from "./data/managers";
import { ALL_LEAGUES, CLUB_LEAGUES, CORE_LEAGUES, TEAM_PACKS, clubPackIn, EXTRA_LEAGUES, allPlayers, extraReady, leedsView, loadExtraLeagues, needsExtra, packFor, poolVersion } from "./game";
import { ClubBadge } from "./Badge";
import { PlayerPhoto } from "./PlayerPhoto";
import { LeagueBadge } from "./Crest";
import { Ball, FormationDiagram, ScreenSkeleton } from "./Art";
import { LEAGUE_TONES, TAGLINE } from "./lib";
import { BrandLogo } from "./BrandLogo";
import { awardMany, evaluateDuel, recordDuelMetrics } from "./achievements";
import { play, say } from "./sound";
import { SoundToggle } from "./SoundToggle";
import { ValueSparkline } from "./DataVisuals";

import "./duel.css";
import { dailyDuelPlan, dailyShareHeader, dailyStats, loadRecord, recordDaily, spanForPlan, todayIso } from "./daily";

const Info = lazy(() => import("./Info"));

/** Money that counts to its new value and flashes green/red on the move. */
function AnimatedMoney(props: { value: number; signed?: boolean; className?: string }) {
  const [display, setDisplay] = useState(props.value);
  const [flash, setFlash] = useState("");
  const prevRef = useRef(props.value);
  useEffect(() => {
    const from = prevRef.current;
    const to = props.value;
    prevRef.current = to;
    if (from === to) return;
    setFlash(to > from ? "flash-up" : "flash-down");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setDisplay(to);
      return;
    }
    let raf = 0;
    let start: number | null = null;
    const tick = (now: number) => {
      if (start === null) start = now;
      const t = Math.max(0, Math.min(1, (now - start) / 650));
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(from + (to - from) * eased);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const clear = setTimeout(() => setFlash(""), 950);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(clear);
    };
  }, [props.value]);
  return (
    <span className={`${flash} ${props.className ?? ""}`}>
      {props.signed ? signedMoney(display) : money(display)}
    </span>
  );
}


/** Counts a number up from zero once (CSS-free, rAF, honours reduced motion). */
function CountUp(props: { value: number; signed?: boolean; className?: string }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setV(props.value);
      return;
    }
    let raf = 0;
    let t0: number | null = null;
    const tick = (now: number) => {
      if (t0 === null) t0 = now;
      const t = Math.min(1, (now - t0) / 1100);
      setV(props.value * (1 - Math.pow(1 - t, 3)));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [props.value]);
  return <span className={props.className}>{props.signed ? signedMoney(v) : money(v)}</span>;
}

// ------------------------------------------------------------------ entry
export function DuelMode(props: { onBack: () => void; resumeId?: number | null }) {
  const [game, setGame] = useState<GameState | null>(null);
  const [matchId, setMatchId] = useState<number | null>(null);
  const [saveError, setSaveError] = useState("");
  const [loading, setLoading] = useState(props.resumeId != null);
  const [resumeError, setResumeError] = useState("");
  const [showRules, setShowRules] = useState(false);
  const queryClient = useQueryClient();
  const gameRef = useRef<GameState | null>(null);
  gameRef.current = game;

  const save = useMutation({
    mutationFn: (args: Parameters<typeof api.saveMatch>[0]) => api.saveMatch(args),
    onSuccess: (res) => {
      setMatchId(res.id);
      setSaveError("");
      queryClient.invalidateQueries({ queryKey: ["matches"] });
    },
    onError: (e) => setSaveError(`Couldn't save this game: ${e.message}`),
  });
  const saveRef = useRef(save.mutate);
  saveRef.current = save.mutate;

  // Autosave every state change so a game can be resumed later.
  useEffect(() => {
    if (!game) return;
    const t = setTimeout(() => {
      const finished = game.phase === "final";
      const totals: [number, number] = [finalSide(game, 0).total, finalSide(game, 1).total];
      saveRef.current({
        id: matchId,
        status: finished ? "finished" : "playing",
        player1: game.sides[0].name,
        player2: game.sides[1].name,
        spanStart: game.spanStart,
        mode: game.mode,
        teamSize: game.teamSize ?? 7,
        leagues: game.leagues.join("+"),
        winner: finished
          ? totals[0] === totals[1]
            ? "Draw"
            : game.sides[totals[0] > totals[1] ? 0 : 1].name
          : null,
        score1: finished ? totals[0] * 10 : null,
        score2: finished ? totals[1] * 10 : null,
        state: JSON.stringify(game),
      });
    }, 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game]);

  const openMatch = async (id: number) => {
    setLoading(true);
    try {
      const res = await api.getMatch({ id });
      if (!res.state) throw new Error("saved game not found");
      const saved = normalizeGame(JSON.parse(res.state) as GameState);
      if (needsExtra(saved.leagues)) await loadExtraLeagues(); // pools must exist before play
      setMatchId(id);
      setGame(saved);
      setResumeError("");
    } catch (e) {
      setResumeError(`Couldn't reopen that game: ${e instanceof Error ? e.message : e}`);
    }
    setLoading(false);
  };
  useEffect(() => {
    if (props.resumeId != null) void openMatch(props.resumeId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Single door for every state change: fires sounds and achievements once per finished game. */
  const update = useCallback((g: GameState) => {
    const prev = gameRef.current;
    if (g.reveal && !prev?.reveal) play("flip");
    if (g.phase === "final" && prev && prev.phase !== "final") {
      const f: [ReturnType<typeof finalSide>, ReturnType<typeof finalSide>] = [finalSide(g, 0), finalSide(g, 1)];
      const vsCpu = g.sides[1].isCpu;
      const decisive = f[0].total !== f[1].total;
      const won = vsCpu ? f[0].total > f[1].total : decisive;
      const margin = Math.abs(f[0].profit - f[1].profit);
      try {
        awardMany(evaluateDuel({ won, vsCpu, margin, teamSize: (g.teamSize ?? 7) as 7 | 11, mode: g.mode }));
        const member = (sg: NonNullable<(typeof g.sides)[0]["squad"][number]>) => {
          const rec = PLAYERS.get(sg.playerId);
          const row = rec?.s[String(sg.boughtSeason)];
          return { pid: sg.playerId, name: rec?.n ?? "", club: row?.[1] ?? "", league: row?.[10], season: sg.boughtSeason, nat: rec?.c, age: rec ? ageAt(rec, sg.boughtSeason) : undefined, boughtM: sg.boughtPrice, finalValueM: rec ? (valueAt(rec, g.spanStart + 7) ?? undefined) : undefined };
        };
        recordDuelMetrics({
          won: vsCpu ? won : f[0].total > f[1].total, vsCpu, margin, profit: f[0].profit,
          teamSize: g.teamSize ?? 7, mode: g.mode, daily: !!g.daily,
          teamValueM: f[0].team, playersSold: g.sides[0].soldHistory.length,
          cluesBought: g.log.filter((l) => l.text.startsWith(`${g.sides[0].name} pays`) && l.text.includes("extra clue")).length,
          heldFullTerm: g.sides[0].squad.filter((sg) => sg && sg.boughtSeason <= g.spanStart).length,
          bargains: g.sides[0].squad.filter((sg) => {
            if (!sg) return false;
            const rec = PLAYERS.get(sg.playerId);
            const fin = rec ? valueAt(rec, g.spanStart + 7) : null;
            return fin !== null && sg.boughtPrice < fin / 2;
          }).length,
          trailedLate: g.history.length >= 2 && (g.history[g.history.length - 2]?.net[0] ?? 0) < (g.history[g.history.length - 2]?.net[1] ?? 0),
          team: g.sides[0].squad.filter(Boolean).map((sg) => member(sg!)),
          oppTeam: g.sides[1].squad.filter(Boolean).map((sg) => member(sg!)),
        });
      } catch { /* achievements never block the game */ }
      if (g.daily) {
        try {
          recordDaily(g.daily, "duel", {
            won: f[0].total > f[1].total,
            label: f[0].total === f[1].total
              ? "Dead heat with the Gaffer"
              : f[0].total > f[1].total
                ? `Beat the Gaffer by ${money(f[0].total - f[1].total)}`
                : `Lost to the Gaffer by ${money(f[1].total - f[0].total)}`,
          });
        } catch { /* the daily record never blocks the game */ }
      }
      play(won ? "win" : vsCpu ? "lose" : "whistle");
      if (won) say("win", 0.5); else if (vsCpu) say("lose", 0.5);
    }
    gameRef.current = g;
    setGame(g);
  }, []);

  const startGame = (g: GameState) => {
    setMatchId(null);
    gameRef.current = g;
    setGame(g);
    window.scrollTo({ top: 0 });
  };

  if (loading) return <ScreenSkeleton label="Reopening your game" />;
  if (showRules) {
    return (
      <Suspense fallback={<ScreenSkeleton label="Opening the briefing" />}>
        <Info page="rules" onBack={() => setShowRules(false)} />
      </Suspense>
    );
  }
  if (!game) {
    return (
      <Setup
        onBack={props.onBack}
        onStart={startGame}
        onRules={() => setShowRules(true)}
        onOpen={openMatch}
        resumeError={resumeError}
      />
    );
  }
  return (
    <GameScreen
      game={game}
      setGame={update}
      saveError={saveError}
      onExit={props.onBack}
      onRules={() => setShowRules(true)}
      onRematch={() => {
        const starts = validSpanStarts(game.packs, game.leagues, formationOf(game));
        const spanStart = starts[Math.floor(Math.random() * starts.length)] ?? game.spanStart;
        const tierMult = game.budget / Math.max(1, eraBudget(game.spanStart, game.leagues, formationOf(game)));
        startGame(
          newGame({
            names: [game.sides[0].name, game.sides[1].name],
            cpu: game.sides[1].isCpu,
            mode: game.mode,
            teamSize: game.teamSize ?? 7,
            leagues: game.leagues,
            packs: game.packs,
            spanStart,
            budget: tierBudget(eraBudget(spanStart, game.leagues, formationOf(game)), tierMult),
          }),
        );
      }}
    />
  );
}

// ------------------------------------------------------------------ setup
const TIERS = [
  { id: "tight", label: "Tight", mult: 0.85, note: "Every pound counts" },
  { id: "standard", label: "Standard", mult: 1.3, note: "The balanced one" },
  { id: "splash", label: "Splash", mult: 2.2, note: "Spend like a sheikh" },
] as const;
const PACK_TONES = ["#b3540a", "#c8102e", "#1d4e89", "#14613c", "#5b3a8e"];
const CARD_TONES = ["#c8102e", "#b97d04", "#14613c", "#1d4e89", "#5b3a8e"];
const nf = (n: number) => n.toLocaleString("en-GB");
/** Tier budget from the era price level. Lower-league pools price in
 *  hundreds of thousands, so round to £1m there instead of flooring
 *  every budget at £5m in £5m steps (League One/Two alone). */
export const tierBudget = (eraPrice: number, mult: number) => {
  const raw = eraPrice * mult;
  return raw < 20 ? Math.max(3, Math.round(raw)) : Math.max(5, Math.round(raw / 5) * 5);
};

const STEP_NAMES = ["Opponent", "Play style", "Team size", "Leagues & eras", "Span", "Budget"];

function Setup(props: {
  onBack: () => void;
  onStart: (g: GameState) => void;
  onRules: () => void;
  onOpen: (id: number) => void;
  resumeError: string;
}) {
  const [name1, setName1] = useState("Player 1");
  const [name2, setName2] = useState("Player 2");
  const [cpu, setCpu] = useState(true);
  const [mode, setMode] = useState<Mode>("classic");
  const [teamSize, setTeamSize] = useState<TeamSize>(7);
  const [leagues, setLeagues] = useState<League[]>(["PL"]);
  const [busyLg, setBusyLg] = useState<League | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const ver = poolVersion();
  const [packs, setPacks] = useState<string[]>([...ALL_PACK_IDS]);
  const [era, setEra] = useState<"random" | "video" | "choose">("random");
  const [startYear, setStartYear] = useState(2016);
  const [tier, setTier] = useState<(typeof TIERS)[number]>(TIERS[1]);
  const [open, setOpen] = useState(0);
  const queryClient = useQueryClient();
  const matches = useQuery({ queryKey: ["matches"], queryFn: () => api.listMatches({ limit: 50 }) });
  const del = useMutation({
    mutationFn: (id: number) => api.deleteMatch({ id }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["matches"] }),
  });

  const formation = FORMATIONS[teamSize];
  const starts = useMemo(() => validSpanStarts(packs, leagues, formation), [packs, leagues, formation, ver]);
  const teamPackId = clubPackIn(leagues);
  const teamPack = teamPackId ? TEAM_PACKS.find((t) => t.id === teamPackId) : undefined;
  const videoOk = starts.includes(2016);
  const chosenStart =
    era === "video" && videoOk ? 2016 : era === "choose" && starts.includes(startYear) ? startYear : null;
  const budgetFor = (span: number, mult: number) => tierBudget(eraBudget(span, leagues, formation), mult);
  // A random span is drawn at kick-off, so the setup preview must not quote
  // one era's budget as if it were the starting figure.
  const budgetRange = (mult: number): { min: number; max: number } | null => {
    if (chosenStart != null) {
      const n = budgetFor(chosenStart, mult);
      return { min: n, max: n };
    }
    if (!starts.length) return null;
    const vals = starts.map((s) => budgetFor(s, mult));
    return { min: Math.min(...vals), max: Math.max(...vals) };
  };
  const previewRange = budgetRange(tier.mult);
  const formatBudgetRange = (mult: number) => {
    const range = budgetRange(mult);
    if (!range) return "—";
    return range.min === range.max ? money(range.min) : `${money(range.min)}–${money(range.max)}`;
  };
  const previewBudgetLabel = previewRange ? formatBudgetRange(tier.mult) : null;

  // Era-pack player-season counts for the current leagues (one pass, memoised).
  const eraCounts = useMemo(() => {
    const byYear = new Map<number, number>();
    for (const p of allPlayers()) {
      for (const y in p.s) {
        const row = p.s[y];
        if (row && leagues.includes(row[10] as League)) byYear.set(Number(y), (byYear.get(Number(y)) ?? 0) + 1);
      }
      if (p.clubRows)
        for (const [packId, rows] of Object.entries(p.clubRows))
          if (rows && leagues.includes(packId as League))
            for (const y in rows)
              if (p.s[y]?.[10] !== packId) byYear.set(Number(y), (byYear.get(Number(y)) ?? 0) + 1);
    }
    return ERA_PACKS.map((pk) => {
      let n = 0;
      for (let y = pk.from; y <= pk.to; y++) n += byYear.get(y) ?? 0;
      return n;
    });
  }, [leagues, ver]);

  const flip = (lg: League) =>
    setLeagues((cur) => (cur.includes(lg) ? cur.filter((x) => x !== lg) : [...cur, lg]));
  const toggleLeague = (lg: League) => {
    if (!EXTRA_LEAGUES.includes(lg) || extraReady() || leagues.includes(lg)) return flip(lg);
    // First extra league: fetch the second data file, then switch it on.
    setBusyLg(lg);
    setLoadErr("");
    loadExtraLeagues()
      .then(() => flip(lg))
      .catch(() => setLoadErr("Couldn't load the extra leagues. Check your connection and try again."))
      .finally(() => setBusyLg(null));
  };
  const togglePack = (id: string) =>
    setPacks((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const start = () => {
    if (!starts.length) return;
    play("whistle");
    const spanStart = chosenStart ?? starts[Math.floor(Math.random() * starts.length)] ?? 2016;
    props.onStart(
      newGame({
        names: [name1.trim() || "Player 1", cpu ? "The Gaffer (CPU)" : name2.trim() || "Player 2"],
        cpu,
        mode,
        teamSize,
        leagues,
        packs,
        spanStart,
        budget: budgetFor(spanStart, tier.mult),
      }),
    );
  };

  // Daily Duel: today's seeded settings, identical for everyone. The deal,
  // clue draws and CPU all run off the date seed (game.ts rngOf).
  const dailyPlan = useMemo(() => dailyDuelPlan(todayIso()), []);
  const dailyRecord = useMemo(loadRecord, []);
  const dailyDone = dailyRecord.days[dailyPlan.date]?.duel;
  const dailyStreak = dailyStats(dailyRecord, dailyPlan.date).streak;
  const startDaily = () => {
    const formation = FORMATIONS[dailyPlan.teamSize];
    let packs = dailyPlan.packs;
    let starts = validSpanStarts(packs, dailyPlan.leagues as League[], formation);
    if (!starts.length) { packs = [...ALL_PACK_IDS]; starts = validSpanStarts(packs, dailyPlan.leagues as League[], formation); }
    const spanStart = spanForPlan(dailyPlan, starts);
    if (spanStart === null) return;
    play("whistle");
    props.onStart(newGame({
      names: [name1.trim() || "Player 1", "The Gaffer (CPU)"],
      cpu: true,
      mode: dailyPlan.mode,
      teamSize: dailyPlan.teamSize,
      leagues: dailyPlan.leagues as League[],
      packs,
      spanStart,
      budget: Math.max(5, Math.round((eraBudget(spanStart, dailyPlan.leagues as League[], formation) * dailyPlan.tierMult) / 5) * 5),
      seed: dailyPlan.seed,
      daily: dailyPlan.date,
    }));
  };

  const finished = (matches.data?.matches ?? []).filter((m) => m.status === "finished");
  const wins = useMemo(() => {
    const tally = new Map<string, number>();
    for (const m of finished) if (m.winner && m.winner !== "Draw") tally.set(m.winner, (tally.get(m.winner) ?? 0) + 1);
    return [...tally.entries()].sort((a, b) => b[1] - a[1]);
  }, [finished]);

  const summaries = [
    cpu ? `${name1.trim() || "Player 1"} v the CPU` : `${name1.trim() || "Player 1"} v ${name2.trim() || "Player 2"}`,
    mode === "classic" ? "Classic" : "One a season",
    `${teamSize}-a-side`,
    `${leagues.length === ALL_LEAGUES.length ? `All ${ALL_LEAGUES.length} leagues` : leagues.length ? leagues.join(" + ") : "No league"} · ${packs.length === 5 ? "all eras" : `${packs.length} era${packs.length === 1 ? "" : "s"}`}`,
    era === "random" ? "Random span" : era === "video" ? "Video era 2016/17" : chosenStart ? `${seasonLabel(chosenStart)} start` : "Choose",
    previewBudgetLabel ? `${tier.label} ${previewBudgetLabel}` : tier.label,
  ];
  const next = (i: number) => { play("tap"); setOpen(i + 1); };
  const pick = (fn: () => void) => () => { play("tap"); fn(); };

  return (
    <div className="du-setup">
      <header className="du-bar">
        <button type="button" onClick={props.onBack} className="btn-hard btn-ghost du-back" aria-label="Back to the hub">← Hub</button>
        <h1 className="headline du-bar-title">Match setup</h1>
        <button type="button" onClick={props.onRules} className="btn-hard btn-ghost du-back" aria-label="How to play">?</button>
        <SoundToggle />
      </header>

      <button type="button" className="ticket" onClick={startDaily} aria-label="Play today's Daily Duel"
        style={{ display: "flex", width: "100%", alignItems: "center", gap: 12, textAlign: "left", padding: "10px 14px", marginBottom: 12 }}>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", opacity: 0.65 }}>Daily Duel &middot; {dailyPlan.date}{dailyStreak > 1 ? ` \u00B7 ${dailyStreak}-day streak` : ""}</span><br />
          <b className="headline du-daily-title">
            {dailyPlan.mode === "progressive" ? "One a season" : "Classic"} &middot; {`${dailyPlan.teamSize}-a-side`.replaceAll("-", "\u2011")} &middot; {dailyPlan.leagues.join(" + ")} &middot; {dailyPlan.tierLabel} budget
          </b><br />
          <span style={{ fontSize: 13 }}>{dailyDone ? `Done today: ${dailyDone.label}. Replay for fun — your first result counts.` : "Same cards, same clues, same Gaffer for everyone today. One result counts."}</span>
        </span>
        <span className="tag tag-mustard">{dailyDone ? "Replay" : "Play"}</span>
      </button>

      <div className="du-chips" role="navigation" aria-label="Setup summary">
        {summaries.map((s, i) => (
          <button key={i} type="button" onClick={() => setOpen(i)} className={`du-chip ${open === i ? "du-chip-on" : ""}`} aria-label={`Edit ${STEP_NAMES[i]}: ${s}`}>
            <b>{i + 1}</b>{s}
          </button>
        ))}
      </div>

      <div className="du-steps">
        <Step n={1} title="Opponent and names" summary={summaries[0] as string} open={open === 0} onToggle={() => setOpen(open === 0 ? -1 : 0)}>
          <div className="du-seg2" role="group" aria-label="Opponent">
            <Choice active={!cpu} onClick={pick(() => setCpu(false))} title="Versus a friend" line="Pass the phone. A privacy screen hides each turn." />
            <Choice active={cpu} onClick={pick(() => setCpu(true))} title="Versus the CPU" line="The Gaffer plays on its own. Beat him." />
          </div>
          <div className="du-names">
            <label>
              <span>MANAGER ONE</span>
              <input aria-label="Manager one name" value={name1} onChange={(e) => setName1(e.target.value)} maxLength={40} />
            </label>
            <label>
              <span>MANAGER TWO</span>
              <input aria-label="Manager two name" value={cpu ? "The Gaffer (CPU)" : name2} disabled={cpu} onChange={(e) => setName2(e.target.value)} maxLength={40} />
            </label>
          </div>
          <NextBtn onClick={() => next(0)} label="Next: play style" />
        </Step>

        <Step n={2} title="Play style" summary={summaries[1] as string} open={open === 1} onToggle={() => setOpen(open === 1 ? -1 : 1)}>
          <div className="du-seg2" role="group" aria-label="Game mode">
            <Choice active={mode === "classic"} onClick={pick(() => setMode("classic"))} title="Classic" line="Draft the whole team now, trade in a window every season." />
            <Choice active={mode === "progressive"} onClick={pick(() => setMode("progressive"))} title="One a season" line="One signing per season, names sealed until full time." />
          </div>
          <p className="du-hint">
            {mode === "classic"
              ? "Names are revealed as you sign. Each window you may sell up to two players (three in 11-a-side) for a 5% agent fee, or sack the manager."
              : `Manager first, then ${teamSize === 11 ? "two positions a season early on" : "one position per season"}. Each season you may swap players, only for leftovers from the page you bought them from.`}
          </p>
          <NextBtn onClick={() => next(1)} label="Next: team size" />
        </Step>

        <Step n={3} title="Team size" summary={summaries[2] as string} open={open === 2} onToggle={() => setOpen(open === 2 ? -1 : 2)}>
          <div className="du-seg2" role="group" aria-label="Team size">
            <Choice active={teamSize === 7} onClick={pick(() => setTeamSize(7))} title="7-a-side" line="Keeper, 2 defenders, 2 midfielders, 2 forwards. Quick." art={<FormationDiagram n={7} active={teamSize === 7} />} />
            <Choice active={teamSize === 11} onClick={pick(() => setTeamSize(11))} title="11-a-side" line="A full 4-4-2. Bigger budgets, longer draft." art={<FormationDiagram n={11} active={teamSize === 11} />} />
          </div>
          <p className="du-hint">Both include a manager. Budgets scale up to match the squad.</p>
          <NextBtn onClick={() => next(2)} label="Next: leagues and eras" />
        </Step>

        <Step n={4} title="Leagues and eras" summary={summaries[3] as string} open={open === 3} onToggle={() => setOpen(open === 3 ? -1 : 3)}>
          <p className="du-label">TEAM PACKS · SELECT BY TEAM</p>
          <div className="du-packs" role="group" aria-label="Team packs">
            {TEAM_PACKS.map((pack) => (
              <PackChip key={pack.id} league={pack.id} tone={pack.tone} on={leagues.includes(pack.id)} onClick={pick(() => toggleLeague(pack.id))} name={`${pack.club} only`} count={busyLg === pack.id ? "Loading…" : nf(pack.playerSeasons)} title={`${pack.club} only: ${pack.players} players, every season from ${pack.seasons[0]}/${String(pack.seasons[0] + 1).slice(2)}. Turn every other league off for a ${pack.short}-only game, then pick your start year in The span.`} />
            ))}
          </div>
          <p className="du-label">LEAGUE PACKS · player-seasons</p>
          <div className="du-packs" role="group" aria-label="League packs">
            {CORE_LEAGUES.map((lg) => (
              <PackChip key={lg} league={lg} tone={LEAGUE_TONES[lg] as string} on={leagues.includes(lg)} onClick={pick(() => toggleLeague(lg))} name={LEAGUE_LABEL[lg]} count={nf(DATA.meta.poolRowsByLeague[lg] ?? 0)} />
            ))}
          </div>
          <p className="du-label">MORE LEAGUES · loads on first use</p>
          <div className="du-packs" role="group" aria-label="More league packs">
            {EXTRA_LEAGUES.filter((lg) => !CLUB_LEAGUES.includes(lg)).map((lg) => (
              <PackChip key={lg} league={lg} tone={LEAGUE_TONES[lg] as string} on={leagues.includes(lg)} onClick={pick(() => toggleLeague(lg))} name={LEAGUE_LABEL[lg]} count={busyLg === lg ? "Loading…" : nf(DATA.meta.poolRowsByLeague[lg] ?? packFor(lg)?.playerSeasons ?? 0)} />
            ))}
          </div>
          {loadErr && <p role="alert" className="du-hint" style={{ color: "var(--loss)" }}>{loadErr}</p>}
          <p className="du-hint">More than one league on makes a mixed pool, managers included.</p>
          <p className="du-label">ERA PACKS · in your leagues</p>
          <div className="du-packs" role="group" aria-label="Era packs">
            {ERA_PACKS.map((pack, pi) => (
              <PackChip key={pack.id} tone={PACK_TONES[pi % PACK_TONES.length] as string} on={packs.includes(pack.id)} onClick={pick(() => togglePack(pack.id))} name={pack.label} count={nf(eraCounts[pi] ?? 0)} title={pack.note} />
            ))}
          </div>
          <p className="du-hint">
            A game needs seven straight seasons inside the packs you leave on.{" "}
            {starts.length
              ? `${starts.length} possible span${starts.length === 1 ? "" : "s"} (${seasonLabel(starts[0] ?? 1992)} to ${seasonLabel((starts[starts.length - 1] ?? 2019) + 6)}).`
              : "No seven-season span fits. Switch a neighbouring pack back on."}
          </p>
          <NextBtn onClick={() => next(3)} label="Next: span" />
        </Step>

        <Step n={5} title="The span" summary={summaries[4] as string} open={open === 4} onToggle={() => setOpen(open === 4 ? -1 : 4)}>
          <div className="du-seg3" role="group" aria-label="Era">
            <Choice active={era === "random"} onClick={pick(() => setEra("random"))} title="Random" line="Any seven seasons that fit." compact />
            <Choice active={era === "video"} onClick={pick(() => setEra("video"))} title="Video era" line="From 2016/17." compact disabled={!videoOk} />
            <Choice active={era === "choose"} onClick={pick(() => setEra("choose"))} title="Choose" line="Pick the start." compact />
          </div>
          {era === "choose" && (
            <select aria-label="Span start season" className="du-select" value={starts.includes(startYear) ? startYear : (starts[0] ?? 2016)} onChange={(e) => setStartYear(Number(e.target.value))}>
              {starts.map((y) => (
                <option key={y} value={y}>{seasonLabel(y)} – {seasonLabel(y + 6)}</option>
              ))}
            </select>
          )}
          {teamPack && starts.length > 0 && (
            <div style={{ marginTop: 10 }}>
              <label className="du-label" htmlFor="team-year">
                {teamPack.club.toUpperCase()} START YEAR · {seasonLabel(starts.includes(startYear) ? startYear : (starts[0] ?? 1995))} – {seasonLabel((starts.includes(startYear) ? startYear : (starts[0] ?? 1995)) + 6)}
              </label>
              <input
                id="team-year" type="range" aria-label={`${teamPack.club} start year`}
                min={starts[0]} max={starts[starts.length - 1]} step={1}
                value={starts.includes(startYear) ? startYear : (starts[0] ?? 1995)}
                onChange={(e) => { setEra("choose"); setStartYear(Number(e.target.value)); }}
                style={{ width: "100%", accentColor: "#f5c518" }}
              />
              <p className="du-hint">{teamPack.club} only from {teamPack.seasons[0]}/{String(teamPack.seasons[0] + 1).slice(2)}: scrub to the season you want, seven seasons play out from there. Both sides can mirror-sign the same {teamPack.short} man.</p>
            </div>
          )}
          <p className="du-hint">Seven seasons, one transfer market. Prices before Oct 2004 are modelled estimates, marked est.</p>
          <NextBtn onClick={() => next(4)} label="Next: budget" />
        </Step>

        <Step n={6} title="Budget" summary={summaries[5] as string} open={open === 5} onToggle={() => setOpen(open === 5 ? -1 : 5)}>
          <div className="du-seg3" role="group" aria-label="Budget">
            {TIERS.map((t) => (
              <button key={t.id} type="button" aria-pressed={tier.id === t.id} onClick={pick(() => setTier(t))} className={`du-tier ${tier.id === t.id ? "du-tier-on" : ""}`}>
                <span className="du-tier-name">{t.label}</span>
                <span className={`du-tier-amt ${chosenStart == null && starts.length ? "du-tier-amt-range" : ""}`}>{formatBudgetRange(t.mult)}</span>
                <span className="du-tier-note">{t.note}</span>
              </button>
            ))}
          </div>
          <p className="du-hint">Budgets scale with the era{previewRange && chosenStart != null ? `: ${money(previewRange.min)} each for a ${seasonLabel(chosenStart)} start` : previewRange && previewRange.min !== previewRange.max ? `: ${money(previewRange.min)}–${money(previewRange.max)} each, set by the span drawn at kick-off` : previewRange ? `: ${money(previewRange.min)} each` : ""}. Everything is judged against it at full time.</p>
        </Step>
      </div>

      {props.resumeError && <p role="alert" className="mt-3 text-sm font-bold text-[var(--loss)]">{props.resumeError}</p>}

      {(matches.data?.matches.length ?? 0) > 0 && (
        <section aria-label="Saved games" className="du-saved">
          <h2 className="headline text-3xl font-bold">Saved games</h2>
          {wins.length > 0 && <p className="mt-1 text-sm text-[var(--dim)]">Head-to-head wins: {wins.map(([n, w]) => `${n} ${w}`).join(" · ")}</p>}
          <ul className="panel mt-3 divide-y divide-[var(--rule)]">
            {matches.data?.matches.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-2 px-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-bold leading-tight">{m.player1} v {m.player2}</p>
                  <p className="text-xs text-[var(--dim)]">
                    {seasonLabel(m.spanStart)}–{seasonLabel(m.spanStart + 6)}
                    {m.mode === "progressive" ? " · One a season" : " · Classic"}
                    {m.teamSize === 11 ? " · 11-a-side" : " · 7-a-side"}
                    {m.leagues ? ` · ${m.leagues.split("+").map((l) => LEAGUE_LABEL[l as League] ?? l).join(" + ")}` : ""}
                  </p>
                  <p className="text-sm font-semibold">
                    {m.status === "finished"
                      ? m.winner === "Draw"
                        ? `Draw · ${((m.score1 ?? 0) / 10).toFixed(1)} – ${((m.score2 ?? 0) / 10).toFixed(1)}`
                        : `${m.winner} won · ${((m.score1 ?? 0) / 10).toFixed(1)} – ${((m.score2 ?? 0) / 10).toFixed(1)} (£m)`
                      : "In progress"}
                  </p>
                </div>
                <button type="button" onClick={() => props.onOpen(m.id)} aria-label={`Open game ${m.player1} versus ${m.player2}`} className="btn-hard btn-navy px-3 py-1.5">
                  {m.status === "finished" ? "View" : "Resume"}
                </button>
                <button type="button" onClick={() => del.mutate(m.id)} aria-label={`Delete game ${m.player1} versus ${m.player2}`} className="btn-hard btn-ghost px-3 py-1.5">Delete</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="du-kick">
        {!starts.length && <p role="alert" className="du-kick-warn">No playable span with those packs. Turn a league or a neighbouring era back on.</p>}
        <button type="button" onClick={start} disabled={!starts.length} className="btn-hard btn-kickoff du-kick-btn">
          <Ball size={26} className="du-kick-ball" /> Kick off the draft →
        </button>
      </div>
    </div>
  );
}

function Step(props: { n: number; title: string; summary: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <section className={`du-step ${props.open ? "du-step-open" : ""}`}>
      <button type="button" className="du-step-head" aria-expanded={props.open} onClick={props.onToggle}>
        <span className="du-step-num">{props.n}</span>
        <span className="du-step-title">
          <b>{props.title}</b>
          <small>{props.summary}</small>
        </span>
        <span className="du-step-chev" aria-hidden>{props.open ? "−" : "+"}</span>
      </button>
      {props.open && <div className="du-step-body rise-in">{props.children}</div>}
    </section>
  );
}

function NextBtn(props: { onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={props.onClick} className="btn-hard btn-navy du-next">
      {props.label} →
    </button>
  );
}

function Choice(props: { active: boolean; onClick: () => void; title: string; line: string; art?: ReactNode; compact?: boolean; disabled?: boolean }) {
  return (
    <button type="button" aria-pressed={props.active} disabled={props.disabled} onClick={props.onClick} className={`du-choice ${props.compact ? "du-choice-sm" : ""} ${props.active ? "du-choice-on" : ""}`}>
      {props.art}
      <span className="du-choice-text">
        <span className="headline du-choice-title">{props.title}</span>
        <span className="du-choice-line">{props.line}</span>
      </span>
      {props.active && <span className="du-tick pop-in" aria-hidden>✓</span>}
    </button>
  );
}

function PackChip(props: { on: boolean; onClick: () => void; tone: string; name: string; count: string; title?: string; league?: string }) {
  return (
    <button type="button" aria-pressed={props.on} title={props.title} onClick={props.onClick} style={{ "--pack-a": props.tone } as CSSProperties} className={`du-pack ${props.on ? "du-pack-on" : ""}`}>
      <span className="du-pack-name inline-flex min-w-0 items-center gap-1.5">{props.league && <LeagueBadge league={props.league} size={16} />}{props.on ? "▣" : "▢"} {props.name}</span>
      <span className="du-pack-count">{props.count}</span>
    </button>
  );
}

// ------------------------------------------------------------------ game
function GameScreen(props: {
  game: GameState;
  setGame: (g: GameState) => void;
  saveError: string;
  onExit: () => void;
  onRules: () => void;
  onRematch: () => void;
}) {
  const { game, setGame } = props;
  const task = game.queue[0];
  const turnSide =
    game.phase === "draft" || game.phase === "window-draft"
      ? task?.side
      : game.phase === "window-sell" || game.phase === "swap"
        ? game.sellTurn
        : undefined;
  const cpuTurn =
    turnSide != null && game.sides[turnSide]?.isCpu === true && !game.reveal;
  // Pass-and-play privacy handoff between human turns.
  const [handoffFor, setHandoffFor] = useState<number | null>(null);
  const prevTurnRef = useRef<number | undefined>(undefined);
  useEffect(() => {
    const prev = prevTurnRef.current;
    prevTurnRef.current = turnSide;
    if (
      prev != null &&
      turnSide != null &&
      prev !== turnSide &&
      !game.sides[0].isCpu &&
      !game.sides[1].isCpu &&
      game.phase !== "final"
    ) {
      setHandoffFor(turnSide);
    }
  }, [turnSide, game.phase, game.sides]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [game.reveal, game.phase, game.queue.length, game.sellTurn, game.seasonIdx]);

  // CPU moves on its own after a short beat.
  useEffect(() => {
    if (!cpuTurn || turnSide == null) return;
    const t = setTimeout(() => {
      if (game.phase === "window-sell") {
        const d = cpuSellDecision(game, turnSide);
        setGame(applySell(game, turnSide, d.slots, d.sack));
      } else if (game.phase === "swap") {
        let g = game;
        if (cpuSackDecision(g, turnSide)) g = applySackManager(g, turnSide);
        const d = cpuSwapDecision(g, turnSide);
        setGame(applySwap(g, turnSide, d.slot, d.leftoverId));
      } else {
        const withClue = cpuMaybeBuyClue(game);
        setGame(applyPick(withClue, cpuPickIndex(withClue)));
      }
    }, 1100);
    return () => clearTimeout(t);
  }, [game, cpuTurn, turnSide, setGame]);

  return (
    <div className="pt-4">
      <div className="du-bar">
        <button type="button" onClick={props.onExit} className="btn-hard btn-ghost du-back">Save &amp; exit</button>
        <p className="du-game-meta">
          {game.leagues.map((l) => l).join("+")} · {game.mode === "classic" ? "Classic" : "One a season"} · {game.teamSize ?? 7}-a-side · {seasonLabel(game.spanStart)}–{seasonLabel(game.spanStart + 6)} · budget {money(game.budget)}
        </p>
        <button type="button" onClick={props.onRules} className="btn-hard btn-ghost du-back" aria-label="How to play">?</button>
        <SoundToggle />
      </div>
      {props.saveError && <p role="alert" className="mt-2 text-sm font-bold text-[var(--loss)]">{props.saveError}</p>}

      {handoffFor != null && turnSide === handoffFor && (
        <div
          role="dialog"
          aria-label={`Pass the device to ${game.sides[handoffFor]?.name}`}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#1a1d21] p-6 text-center text-[#fffdf4]"
        >
          <div className="mb-3 flex justify-center"><BrandLogo variant="mark" /></div>
          <p className="font-condensed text-sm font-bold tracking-[0.3em] text-[#f2b705]">
            TIGHT MARGINS · NO PEEKING
          </p>
          <p className="headline flip-in mt-3 text-6xl font-bold">
            Pass to
            <br />
            {game.sides[handoffFor]?.name}
          </p>
          <button
            type="button"
            onClick={() => setHandoffFor(null)}
            className="btn-hard btn-kickoff mt-8 px-8 py-3 text-xl"
          >
            I'm {game.sides[handoffFor]?.name} — show my turn
          </button>
        </div>
      )}
      <Scoreboard game={game} turnSide={turnSide} />
      <SeasonStrip game={game} />

      {game.reveal && (
        <RevealTicket game={game} onContinue={() => setGame({ ...game, reveal: null })} />
      )}

      {(game.phase === "draft" || game.phase === "window-draft") && task && (
        <DraftBoard
          game={game}
          disabled={!!game.reveal || cpuTurn}
          onPick={(i) => { play("sign"); if (Math.random() < 0.4) say("sign", 0.2); setGame(applyPick(game, i)); }}
          onBuyClue={(i, category) => setGame(applyBuyClue(game, i, category))}
        />
      )}
      {game.phase === "season" && (
        <SeasonBoard game={game} onAdvance={() => setGame(advanceSeason(game))} />
      )}
      {game.phase === "window-sell" && (
        <SellBoard
          key={`${game.windowCount}-${game.sellTurn}`}
          game={game}
          disabled={cpuTurn}
          onConfirm={(slots, sack) => setGame(applySell(game, game.sellTurn, slots, sack))}
        />
      )}
      {game.phase === "swap" && (
        <SwapBoard
          key={`${game.windowCount}-${game.sellTurn}-${game.swapsUsed?.[game.sellTurn] ?? 0}`}
          game={game}
          disabled={cpuTurn}
          onConfirm={(slot, leftoverId) =>
            setGame(applySwap(game, game.sellTurn, slot, leftoverId))
          }
          onSack={() => setGame(applySackManager(game, game.sellTurn))}
          onBuySwapClue={(slot, playerId) =>
            setGame(applyBuySwapClue(game, game.sellTurn, slot, playerId))
          }
        />
      )}
      {game.phase === "final" && <FinalBoard game={game} onRematch={props.onRematch} onExit={props.onExit} />}

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {[0, 1].map((i) => (
          <Pitch key={i} game={game} sideIdx={i} highlight={turnSide === i} />
        ))}
      </div>

      {game.phase !== "final" && <details className="panel mt-6 p-4">
        <summary className="headline cursor-pointer text-2xl font-bold">Transfer log</summary>
        <ul className="mt-2 space-y-1 text-sm">
          {[...game.log].reverse().map((entry, i) => (
            <li key={i} className="border-b border-[var(--rule)] pb-1 last:border-0">
              <span className="font-bold text-[var(--dim)]">{seasonLabel(entry.season)}</span>{" "}
              {entry.text}
            </li>
          ))}
        </ul>
      </details>}
    </div>
  );
}

/** Two-sided stadium scoreboard. */
const Scoreboard = memo(function Scoreboard({ game, turnSide }: { game: GameState; turnSide?: number }) {
  return (
    <div className="sb mt-3">
      {[0, 1].map((i) => {
        const side = game.sides[i] as Side;
        const team = teamValue(side, valuationYear(game));
        const net = netWorth(game, i);
        const pl = net - game.budget;
        const active = turnSide === i;
        return (
          <div key={i} className={`sb-side ${i === 0 ? "sb-red" : "sb-navy"} ${active ? "sb-active" : ""}`}>
            <p className="sb-name">
              <span className="min-w-0 truncate">{side.name}</span>
              {active && <span className="sb-move pop-in">TO MOVE</span>}
            </p>
            <p className="headline sb-net"><AnimatedMoney value={net} /></p>
            <p className="sb-pl"><span className={`pl-pill ${pl >= 0 ? "pl-up" : "pl-down"}`}><AnimatedMoney value={pl} signed /> vs budget</span></p>
            <p className="sb-sub">Cash <b><AnimatedMoney value={side.cash} /></b> · Team <b><AnimatedMoney value={team} /></b></p>
            {game.history.length > 1 && (
              <p className="mt-1">
                <ValueSparkline tone="light" width={92}
                  points={game.history.map((h) => h.net[i as 0 | 1])}
                  label={`${side.name} net worth by season`} format={money} />
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
});

function SeasonStrip({ game }: { game: GameState }) {
  return (
    <ol className="mt-3 flex gap-1.5" aria-label="Season progress">
      {Array.from({ length: 7 }, (_, i) => {
        const season = game.spanStart + i;
        const state =
          game.phase === "final" || i < game.seasonIdx
            ? "done"
            : i === game.seasonIdx
              ? "now"
              : "todo";
        const window = i > 0;
        const draftSlots =
          game.mode === "progressive"
            ? game.slotOrder.filter(
                (slot) =>
                  draftSeasonForSlot(game.teamSize ?? 7, game.slotOrder, slot) === i,
              )
            : [];
        return (
          <li
            key={i}
            className={`min-w-0 flex-1 rounded-md border-[1.5px] px-0.5 py-2 text-center text-[11px] font-bold sm:text-xs ${
              state === "now"
                ? "season-now"
                : state === "done"
                  ? "season-done"
                  : "season-todo"
            }`}
          >
            <span className="sm:hidden">
              {String(season).slice(2)}/{String(season + 1).slice(2)}
            </span>
            <span className="hidden sm:inline">{seasonLabel(season)}</span>
            {window && (
              <span className="block whitespace-nowrap text-[7px] font-black tracking-normal sm:text-[10px] sm:tracking-wide">
                {game.mode === "classic" ? "WINDOW" : "SWAP"}
              </span>
            )}
            {draftSlots.length > 0 && state !== "done" && (
              <span className="block whitespace-nowrap text-[7px] font-black tracking-normal sm:text-[10px] sm:tracking-wide">
                {draftSlots
                  .map((slot) => POS_LABEL[formationOf(game)[slot] ?? "M"].toUpperCase())
                  .join(" + ")}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Keep each surname on one line: shrink the reveal name until the longest word fits. */
function fitRevealName(el: HTMLElement) {
  el.style.fontSize = "";
  el.style.whiteSpace = "";
  el.style.overflow = "";
  el.style.textOverflow = "";
  const max = el.clientWidth;
  if (!max) return;
  const cs = getComputedStyle(el);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const words = (el.textContent ?? "").toUpperCase().split(/\s+/).filter(Boolean);
  let size = parseFloat(cs.fontSize) || 40;
  const longest = () => {
    ctx.font = `${cs.fontWeight} ${size}px ${cs.fontFamily}`;
    ctx.letterSpacing = cs.letterSpacing;
    return Math.max(0, ...words.map((w) => ctx.measureText(w).width));
  };
  while (size > 16 && longest() > max + 0.5) size -= 1;
  el.style.fontSize = `${size}px`;
  if (longest() > max + 0.5) {
    el.style.whiteSpace = "nowrap";
    el.style.overflow = "hidden";
    el.style.textOverflow = "ellipsis";
  }
}

function RevealTicket({ game, onContinue }: { game: GameState; onContinue: () => void }) {
  const r = game.reveal as NonNullable<GameState["reveal"]>;
  const parts = r.detail.split(" · ");
  const isMgr = r.detail.includes("wages");
  const club = isMgr ? parts[0] : parts[1];
  const lines = isMgr ? parts.slice(1) : parts.filter((_, i) => i !== 1);
  const nameRef = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const el = nameRef.current;
    if (!el) return;
    let live = true;
    const fit = () => { if (live) fitRevealName(el); };
    fit();
    void document.fonts?.ready.then(fit);
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => { live = false; ro.disconnect(); };
  }, [r.title]);
  return (
    <div className="rv mt-4" role="status">
      <div className="rv-inner">
        <div className="rv-back" aria-hidden>
          <span className="rv-q">?</span>
          <span>SEALED</span>
        </div>
        <div className="rv-front">
          <p className="rv-kicker">{game.sides[r.side]?.name.toUpperCase()} SIGNS…</p>
          <div className="rv-who">
            {!isMgr && <PlayerPhoto name={r.title} id={r.pid} pos="M" club={club} variant="portrait" size={72} />}
            {club && <ClubBadge club={club} size={54} />}
            <div className="rv-id">
              <p ref={nameRef} className="headline rv-name">{r.title}</p>
              {club && <p className="rv-club">{club}</p>}
            </div>
          </div>
          <ul className="rv-lines">
            {lines.map((l, i) => <li key={i} className="row-in" style={{ animationDelay: `${600 + i * 70}ms` }}>{l}</li>)}
          </ul>
          <div className="rv-stub">
            <span className="rv-stamp">{money(r.price)}{isMgr ? "/yr" : ""}</span>
            <button type="button" onClick={onContinue} className="btn-hard rv-go">Continue →</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ThinkingDots() {
  return (
    <span className="thinking-dots" aria-hidden>
      <span />
      <span />
      <span />
    </span>
  );
}

function ClueRows(props: { clues: [string, string][]; hotLast?: boolean; delay?: number }) {
  return (
    <dl className="pc-rows">
      {props.clues.map(([label, value], ci) => (
        <div
          key={`${label}-${ci}`}
          style={{ animationDelay: `${(props.delay ?? 0) + ci * 55}ms` }}
          className={`pc-row ${props.hotLast && ci === props.clues.length - 1 ? "pc-row-hot" : ""}`}
        >
          <dt>{label}</dt>
          <dd>
            {label === "Club" && value !== "—" ? (
              <span className="inline-flex min-w-0 items-center gap-1"><ClubBadge club={value} size={16} /><span className="truncate">{value}</span></span>
            ) : label === "League" ? (
              <span className="inline-flex min-w-0 items-center gap-1"><LeagueBadge league={value} size={15} /><span className="truncate">{value}</span></span>
            ) : value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function DraftBoard(props: {
  game: GameState;
  disabled: boolean;
  onPick: (i: number) => void;
  onBuyClue: (i: number, category: ClueCategory) => void;
}) {
  const { game } = props;
  const task = game.queue[0];
  const [clueCategory, setClueCategory] = useState<ClueCategory>("performance");
  if (!task) return null;
  const side = game.sides[task.side] as Side;
  const season = currentSeason(game);
  const isManager = task.slot === formationOf(game).length;
  const role = isManager ? "Manager" : POS_LABEL[formationOf(game)[task.slot] ?? "M"];
  const cost = clueCost(game);
  const canBuyClue = !props.disabled && !game.extraClue && side.cash >= cost && !side.isCpu;
  const cheapestIdx = game.cards.reduce(
    (best, c, i) => (c.price < (game.cards[best]?.price ?? Infinity) ? i : best),
    0,
  );
  return (
    <section aria-label="Sealed cards" className="mt-5">
      <h2 className="headline text-4xl font-bold">
        {side.name}: pick a <span className="text-[var(--accent)]">{role.toLowerCase()}</span>
      </h2>
      <p className="du-hint mt-1">
        {seasonLabel(season)} · cash {money(side.cash)} ·{" "}
        {isManager
          ? `Win the league and you bank ${money(Math.round(TROPHY_BONUS.L * game.budget * 100) / 100)}; a cup pays ${money(Math.round(TROPHY_BONUS.FA * game.budget * 100) / 100)}. Wages come out every season.`
          : game.mode === "progressive"
            ? "Five sealed players. His name stays sealed until full time, so you are buying the numbers."
            : "Five sealed players, each showing a different draw of metrics. Names appear once you pay."}
      </p>
      {(canBuyClue || game.extraClue) && (
        <div className="du-clue">
          {canBuyClue ? (
            <>
              <p className="du-clue-copy"><b>Scout&rsquo;s tip, once a turn:</b> pay {money(cost)} for an extra clue. Pick a type, then tap a card.</p>
              <div className="du-seg2" role="group" aria-label="Extra clue category">
                <button type="button" aria-pressed={clueCategory === "performance"} onClick={() => setClueCategory("performance")} className={`du-mini ${clueCategory === "performance" ? "du-mini-on" : ""}`}>Performance · {money(cost)}</button>
                <button type="button" aria-pressed={clueCategory === "identity"} onClick={() => setClueCategory("identity")} className={`du-mini ${clueCategory === "identity" ? "du-mini-on" : ""}`}>Identity · {money(cost)}</button>
              </div>
            </>
          ) : (
            <p className="du-clue-copy"><b>Extra clue bought.</b> It is shown in gold on the card.</p>
          )}
        </div>
      )}
      <div className="pc-grid">
        {game.cards.map((card, i) => (
          <SealedCard
            key={i}
            game={game}
            card={card}
            index={i}
            role={role}
            disabled={props.disabled || (!isManager && card.price > side.cash && i !== cheapestIdx)}
            unaffordable={!isManager && card.price > side.cash && i !== cheapestIdx}
            overdraft={!isManager && card.price > side.cash && i === cheapestIdx}
            canBuyClue={canBuyClue}
            clueCostLabel={money(cost)}
            onPick={() => props.onPick(i)}
            onBuyClue={() => props.onBuyClue(i, clueCategory)}
          />
        ))}
      </div>
      {side.isCpu && <p className="mt-3 font-bold text-[var(--dim)]">The Gaffer is studying the clues<ThinkingDots /></p>}
    </section>
  );
}

function SealedCard(props: {
  game: GameState;
  card: Card;
  index: number;
  role: string;
  disabled: boolean;
  unaffordable: boolean;
  overdraft?: boolean;
  canBuyClue: boolean;
  clueCostLabel?: string;
  onPick: () => void;
  onBuyClue: () => void;
}) {
  const { game, card } = props;
  const season = currentSeason(game);
  const extraKey = game.extraClue && game.extraClue.cardIdx === props.index ? game.extraClue.key : null;
  let clues: [string, string][] = [];
  let estimated = false;
  if (card.kind === "manager") {
    const m =
      MANAGERS.find((x) => x.name === card.managerName && x.league === card.managerLeague) ??
      MANAGERS.find((x) => x.name === card.managerName);
    if (game.mode === "progressive") {
      const prior = m ? priorTrophies(m, game.spanStart) : 0;
      const priorBand = prior === 0 ? "None yet" : prior <= 2 ? "1–2" : prior <= 5 ? "3–5" : "6+";
      const wageShare = card.price / Math.max(1, game.budget);
      const wageBand = wageShare < 0.015 ? "Cheap" : wageShare < 0.03 ? "Mid-range" : wageShare < 0.05 ? "Expensive" : "Top bracket";
      clues = [
        ["League", card.managerLeague ? LEAGUE_LABEL[card.managerLeague] : "—"],
        ["Trophies before span", priorBand],
        ["Wage band", wageBand],
      ];
    } else {
      clues = [
        ["Club", m?.club ?? "—"],
        ["Trophies before span", String(m ? priorTrophies(m, game.spanStart) : 0)],
        ["Wages / year", money(card.price)],
      ];
    }
    if (extraKey && m) {
      clues.push([
        STAT_LABEL[extraKey] ?? extraKey,
        extraKey === "mgrWage" ? `${money(card.price)}/yr` : managerStatValue(m, game.spanStart, extraKey),
      ]);
    }
  } else {
    const rawP = card.playerId ? PLAYERS.get(card.playerId) : undefined;
    const p = rawP && game.leagues.includes("LU") ? leedsView(rawP, season) : rawP;
    estimated = p ? isEstimated(p, season) : false;
    clues = (card.clueKeys ?? game.statKeys).map((key) => [STAT_LABEL[key] ?? key, p ? statValue(p, season, key) : "—"]);
    if (extraKey && p) clues.push([STAT_LABEL[extraKey] ?? extraKey, statValue(p, season, extraKey)]);
  }
  const tone = CARD_TONES[props.index % CARD_TONES.length] as string;
  const sealedMgr = card.kind === "manager" && game.mode === "progressive";
  const d = props.index * 80;
  return (
    <article
      className="pc deal-in"
      style={{ animationDelay: `${d}ms`, "--tone": tone } as CSSProperties}
      aria-label={`Sealed ${card.kind} ${props.index + 1}`}
    >
      <header className="pc-head">
        <span className="pc-no">No. {props.index + 1}</span>
        <span className="pc-role">{props.role}</span>
      </header>
      <div className="pc-priceline">
        {sealedMgr ? (
          <span className="pc-stamp pc-stamp-sealed" style={{ animationDelay: `${d + 200}ms` }}>SEALED</span>
        ) : (
          <span className="pc-stamp stamp-in" style={{ animationDelay: `${d + 200}ms` }}>
            {money(card.price)}
            {card.kind === "manager" && <small>/yr</small>}
          </span>
        )}
        {estimated && <span className="pc-est">EST.</span>}
      </div>
      <div className="pc-redact" aria-hidden><span>NAME SEALED</span></div>
      <ClueRows clues={clues} hotLast={!!extraKey} delay={d} />
      <footer className="pc-stub">
        <button
          type="button"
          disabled={props.disabled}
          onClick={props.onPick}
          aria-label={
            sealedMgr
              ? `Sign sealed manager ${props.index + 1}`
              : `Sign sealed ${card.kind} ${props.index + 1} for ${money(card.price)}${card.kind === "manager" ? " per year" : ""}`
          }
          className="btn-hard btn-sign pc-sign"
        >
          {props.unaffordable ? "Can't afford" : props.overdraft ? "Sign him (overdraft) →" : "Sign him →"}
        </button>
        {props.canBuyClue && (
          <button
            type="button"
            onClick={props.onBuyClue}
            aria-label={`Buy an extra clue on sealed ${card.kind} ${props.index + 1} for ${props.clueCostLabel ?? ""}`}
            className="pc-clue"
          >
            + Extra clue · {props.clueCostLabel}
          </button>
        )}
      </footer>
    </article>
  );
}

function Pitch({ game, sideIdx, highlight }: { game: GameState; sideIdx: number; highlight: boolean }) {
  const side = game.sides[sideIdx] as Side;
  const year = valuationYear(game);
  const sealed = game.mode === "progressive" && game.phase !== "final";
  const rows: number[][] =
    (game.teamSize ?? 7) === 11
      ? [[9, 10], [5, 6, 7, 8], [1, 2, 3, 4], [0]]
      : [[5, 6], [3, 4], [1, 2], [0]];
  return (
    <section
      aria-label={`${side.name} team`}
      className={`pitch-bg rounded-lg p-4 text-[var(--chalk)] ${
        highlight ? "pitch-live" : ""
      }`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="headline text-2xl font-bold">{side.name}</h3>
        <p className="text-sm font-bold opacity-90">
          {side.manager
            ? sealed
              ? "Mgr: sealed"
              : `Mgr: ${side.manager.name} · ${money(side.manager.wagePerYear)}/yr`
            : "No manager yet"}
        </p>
      </div>
      <div className="relative mt-3 space-y-2 rounded-2xl border-2 border-white/50 p-2.5">
        <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/40" />
        <div aria-hidden className="pointer-events-none absolute left-0 right-0 top-1/2 border-t-2 border-white/40" />
        {rows.map((row, r) => (
          <div key={r} className="relative flex justify-center gap-2">
            {row.map((slot) => {
              const signing = side.squad[slot];
              const p = signing ? PLAYERS.get(signing.playerId) : undefined;
              const now = p ? (valueAt(p, year) ?? 0) : 0;
              const pl = signing ? now - signing.boughtPrice : 0;
              return (
                <div
                  key={slot}
                  className={`min-h-16 flex-1 rounded-xl px-2 py-1.5 text-center ${
                    signing ? "slot-glass" : "border border-dashed border-white/50 bg-black/10"
                  }`}
                >
                  <p className="font-condensed text-[11px] font-bold tracking-[0.2em] text-[#ffd34d]">
                    {POS_LABEL[formationOf(game)[slot] ?? "M"].toUpperCase()}
                  </p>
                  {signing && p ? (
                    <>
                      <p
                        className={`truncate font-extrabold leading-tight ${
                          (game.teamSize ?? 7) === 11 ? "text-xs sm:text-sm" : "text-sm"
                        }`}
                      >
                        {sealed ? "Sealed" : p.n}
                      </p>
                      <p className="text-xs opacity-90">
                        {money(now)}
                        {isEstimated(p, year) ? " est." : ""}{" "}
                        <span
                          className={`pl-pill ${pl >= 0 ? "pl-up" : "pl-down"}`}
                        >
                          {signedMoney(pl)}
                        </span>
                      </p>
                      <p className="text-[11px] opacity-75">
                        bought {seasonLabel(signing.boughtSeason)} · {money(signing.boughtPrice)}
                      </p>
                    </>
                  ) : (
                    <p className="text-sm font-bold opacity-70">
                      {game.mode === "progressive" && game.phase !== "final"
                        ? `Drafts ${seasonLabel(game.spanStart + draftSeasonForSlot(game.teamSize ?? 7, game.slotOrder, slot))}`
                        : "Empty"}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}

function SeasonBoard({ game, onAdvance }: { game: GameState; onAdvance: () => void }) {
  const season = currentSeason(game);
  const nextLabel =
    game.seasonIdx === 6
      ? "Full time — final valuation"
      : game.mode === "classic"
        ? `Play ${seasonLabel(season)}, open transfer window`
        : `Play ${seasonLabel(season)} — swap window opens`;
  return (
    <section aria-label="Season" className="panel rise-in mt-5 p-4" key={game.seasonIdx}>
      <h2 className="headline text-4xl font-bold">
        Season {game.seasonIdx + 1} of 7 ·{" "}
        <span className="text-[var(--navy)]">
          {seasonLabel(season)}
        </span>
      </h2>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Values on the pitch are as of the start of {seasonLabel(season)}. Manager wages
        for the season are already out. Play the season to bank any trophy bonuses —
        league title {money(Math.round(TROPHY_BONUS.L * game.budget * 100) / 100)}, cup{" "}
        {money(Math.round(TROPHY_BONUS.FA * game.budget * 100) / 100)} — and see whose
        investments moved.
        {game.mode === "progressive" &&
          " Identities stay sealed until full time."}
      </p>
      <ValueChart game={game} />
      <button
        type="button"
        onClick={onAdvance}
        className="btn-hard btn-kickoff mt-3 w-full px-4 py-3 text-lg sm:w-auto sm:px-8"
      >
        {nextLabel} →
      </button>
    </section>
  );
}

function SellBoard(props: {
  game: GameState;
  disabled: boolean;
  onConfirm: (slots: number[], sack: boolean) => void;
}) {
  const { game } = props;
  const sideIdx = game.sellTurn;
  const side = game.sides[sideIdx] as Side;
  const season = currentSeason(game);
  const [selected, setSelected] = useState<number[]>([]);
  const [sack, setSack] = useState(false);
  const cap = salesCap(game);
  const toggle = (slot: number) =>
    setSelected((s) =>
      s.includes(slot)
        ? s.filter((x) => x !== slot)
        : s.length >= cap
          ? s
          : [...s, slot],
    );
  const proceeds = selected.reduce((sum, slot) => {
    const signing = side.squad[slot];
    const p = signing ? PLAYERS.get(signing.playerId) : undefined;
    return sum + (p ? (valueAt(p, season) ?? 0) * (1 - SALE_FEE) : 0);
  }, 0);

  return (
    <section aria-label="Transfer window" className="panel rise-in mt-5 border-[var(--accent)] p-4">
      <h2 className="headline text-4xl font-bold">
        <span className="text-[var(--accent)]">
          Transfer window {game.windowCount}
        </span>{" "}
        · {seasonLabel(season)}
      </h2>
      <p className="mt-1 text-sm text-[var(--dim)]">
        {side.name} to move. Sell up to <strong>{cap} players</strong> at today's value
        less the 5% agent fee, then draft sealed replacements for the empty slots.
        Holding is a decision too. ({selected.length}/{cap} selected)
      </p>
      {side.isCpu ? (
        <p className="mt-3 font-bold text-[var(--dim)]">The Gaffer is working the phones<ThinkingDots /></p>
      ) : (
        <>
          <ul className="mt-3 divide-y divide-[var(--rule)]">
            {side.squad.map((signing, slot) => {
              if (!signing) return null;
              const p = PLAYERS.get(signing.playerId);
              const now = p ? (valueAt(p, season) ?? 0) : 0;
              const pl = now - signing.boughtPrice;
              const checked = selected.includes(slot);
              return (
                <li key={slot}>
                  <label
                    className={`pick-row flex cursor-pointer items-center gap-3 py-2.5 ${
                      checked ? "pick-row-on" : ""
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!checked && selected.length >= cap}
                      onChange={() => toggle(slot)}
                      aria-label={`Sell ${p?.n ?? "player"}`}
                      className="h-6 w-6 shrink-0 accent-[#c8102e]"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-extrabold leading-snug">
                        {p?.n}{" "}
                        <span className="text-sm font-bold text-[var(--dim)]">
                          {POS_LABEL[formationOf(game)[slot] ?? "M"]} · age {p ? ageAt(p, season) : "?"}
                        </span>
                      </span>
                      <span className="block text-sm text-[var(--dim)]">
                        Bought {seasonLabel(signing.boughtSeason)} for {money(signing.boughtPrice)}
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="block font-extrabold">
                        {money(now)}
                        {p && isEstimated(p, season) ? " est." : ""}
                      </span>
                      <span className={`pl-pill mt-0.5 text-sm ${pl >= 0 ? "pl-up" : "pl-down"}`}>
                        {signedMoney(pl)}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          {side.manager && (
            <label
              className={`pick-row mt-2 flex cursor-pointer items-center gap-3 border-t border-[var(--rule)] py-2.5 ${
                sack ? "pick-row-on" : ""
              }`}
            >
              <input
                type="checkbox"
                checked={sack}
                onChange={(e) => setSack(e.target.checked)}
                aria-label={`Sack manager ${side.manager.name}`}
                className="h-6 w-6 shrink-0 accent-[#c8102e]"
              />
              <span className="flex-1">
                <span className="block font-extrabold">Sack {side.manager.name}</span>
                <span className="block text-sm text-[var(--dim)]">
                  Compensation {money(side.manager.wagePerYear)} (one year's wages), then draft a sealed replacement.
                  Bonuses banked so far: {money(side.manager.bonuses.reduce((a, b) => a + b.amount, 0))} ·
                  wages paid: {money(side.manager.wagesPaid)}
                </span>
              </span>
            </label>
          )}
          <button
            type="button"
            disabled={props.disabled}
            onClick={() => { play("sign"); props.onConfirm(selected, sack); }}
            className="btn-hard btn-sign mt-3 w-full px-4 py-3 text-lg sm:w-auto sm:px-8"
          >
            {selected.length || sack
              ? `Confirm sales (${signedMoney(proceeds - (sack && side.manager ? side.manager.wagePerYear : 0))})`
              : "Hold everyone — no sales"}
          </button>
        </>
      )}
    </section>
  );
}

function SwapBoard(props: {
  game: GameState;
  disabled: boolean;
  onConfirm: (slot: number | null, leftoverId: string | null) => void;
  onSack: () => void;
  onBuySwapClue: (slot: number, playerId: string) => void;
}) {
  const { game } = props;
  const sideIdx = game.sellTurn;
  const side = game.sides[sideIdx] as Side;
  const season = currentSeason(game);
  const [openSlot, setOpenSlot] = useState<number | null>(null);

  return (
    <section aria-label="Swap window" className="panel rise-in mt-5 border-[var(--accent)] p-4">
      <h2 className="headline text-4xl font-bold">
        <span className="text-[var(--violet)]">
          Swap window
        </span>{" "}
        · {seasonLabel(season)}
      </h2>
      <p className="mt-1 text-sm text-[var(--dim)]">
        {side.name} to move. You may swap{" "}
        <strong>
          {swapCap(game) === 2 ? "up to two players" : "one player"}
        </strong>{" "}
        ({game.swapsUsed?.[sideIdx] ?? 0}/{swapCap(game)} used) — but only for a
        leftover sealed card from the original page you bought him from, at today's
        prices less the 5% agent fee on your sale. No fresh page, and a man swapped
        out sits off his page for a season. Names stay sealed either way.
      </p>
      {side.isCpu ? (
        <p className="mt-3 font-bold text-[var(--dim)]">The Gaffer is weighing up his leftovers<ThinkingDots /></p>
      ) : (
        <>
          <ul className="mt-3 divide-y divide-[var(--rule)]">
            {side.squad.map((signing, slot) => {
              if (!signing) return null;
              const p = PLAYERS.get(signing.playerId);
              const page = side.pages[slot];
              const now = p ? (valueAt(p, season) ?? 0) : 0;
              const pl = now - signing.boughtPrice;
              const options = swapOptions(game, sideIdx, slot);
              const open = openSlot === slot;
              return (
                <li key={slot} className="py-2.5">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="min-w-0 flex-1">
                      <span className="block font-extrabold leading-snug">
                        Sealed {POS_LABEL[formationOf(game)[slot] ?? "M"].toLowerCase()}
                      </span>
                      <span className="block text-sm text-[var(--dim)]">
                        Bought {seasonLabel(signing.boughtSeason)} for {money(signing.boughtPrice)} ·
                        now {money(now)}
                        {p && isEstimated(p, season) ? " est." : ""}{" "}
                        <span className={`font-bold ${pl >= 0 ? "text-[var(--profit)]" : "text-[var(--loss)]"}`}>
                          {signedMoney(pl)}
                        </span>
                      </span>
                    </span>
                    <button
                      type="button"
                      disabled={!options.length}
                      aria-expanded={open}
                      aria-label={`Show leftovers for sealed ${POS_LABEL[formationOf(game)[slot] ?? "M"].toLowerCase()}`}
                      onClick={() => setOpenSlot(open ? null : slot)}
                      className="btn-hard btn-ghost px-3 py-1.5 disabled:opacity-40"
                    >
                      {options.length ? `${open ? "Hide" : "See"} ${options.length} leftover${options.length === 1 ? "" : "s"}` : "No leftovers"}
                    </button>
                  </div>
                  {open && page && (
                    <div className="mt-3">
                      <p className="text-sm text-[var(--dim)]">
                        The rest of his original page from {seasonLabel(page.season)} — same
                        clues you saw then, priced today. Swapping sells yours for {money(now)} first.
                      </p>
                      <div className="mt-2 grid grid-cols-2 gap-3 lg:grid-cols-4">
                        {options.map((option, i) => {
                          const incoming = PLAYERS.get(option.playerId);
                          const net = now * (1 - SALE_FEE) - option.price;
                          const affordable = side.cash + now * (1 - SALE_FEE) >= option.price;
                          return (
                            <article
                              key={option.playerId}
                              className="pc pc-sm deal-in"
                              style={{ animationDelay: `${i * 80}ms`, "--tone": CARD_TONES[i % CARD_TONES.length] } as CSSProperties}
                            >
                              <header className="pc-head">
                                <span className="pc-no">Leftover {i + 1}</span>
                                <span className="pc-role">{POS_LABEL[formationOf(game)[slot] ?? "M"]}</span>
                              </header>
                              <div className="pc-priceline">
                                <span className="pc-stamp stamp-in">{money(option.price)}</span>
                                {incoming && isEstimated(incoming, season) && <span className="pc-est">EST.</span>}
                              </div>
                              <ClueRows
                                clues={(page.clueKeysById?.[option.playerId] ?? page.statKeys).map((key) => [STAT_LABEL[key] ?? key, incoming ? statValue(game.leagues.includes("LU") ? leedsView(incoming, page.season) : incoming, page.season, key) : "—"] as [string, string])}
                              />
                              {game.swapClue && game.swapClue.slot === slot && game.swapClue.playerId === option.playerId && (
                                <dl className="pc-rows">
                                  <div className="pc-row pc-row-hot">
                                    <dt>{STAT_LABEL[game.swapClue.key] ?? game.swapClue.key}</dt>
                                    <dd>{incoming ? statValue(game.leagues.includes("LU") ? leedsView(incoming, page.season) : incoming, page.season, game.swapClue.key) : "—"}</dd>
                                  </div>
                                </dl>
                              )}
                              <footer className="pc-stub">
                                <p className="mb-2 text-sm font-bold">
                                  <span className={`pl-pill ${net >= 0 ? "pl-up" : "pl-down"}`}>Swap net {signedMoney(net)}</span>
                                </p>
                                {!game.swapClue && side.cash >= clueCost(game) && (
                                  <button
                                    type="button"
                                    disabled={props.disabled}
                                    aria-label={`Buy an extra clue on leftover ${i + 1} for ${money(clueCost(game))}`}
                                    onClick={() => props.onBuySwapClue(slot, option.playerId)}
                                    className="pc-clue mb-2"
                                  >
                                    + Extra clue · {money(clueCost(game))}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={props.disabled || !affordable}
                                  aria-label={`Swap sealed ${POS_LABEL[formationOf(game)[slot] ?? "M"].toLowerCase()} for leftover ${i + 1} at ${money(option.price)}`}
                                  onClick={() => { play("sign"); props.onConfirm(slot, option.playerId); }}
                                  className="btn-hard btn-sign pc-sign"
                                >
                                  {affordable ? "Swap him in →" : "Can't afford"}
                                </button>
                              </footer>
                            </article>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {side.manager && (
            <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[var(--rule)] pt-3">
              <p className="min-w-0 flex-1 text-sm">
                <strong>Sealed manager</strong> · bonuses banked{" "}
                {money(side.manager.bonuses.reduce((a, b) => a + b.amount, 0))} · wages
                paid {money(side.manager.wagesPaid)}. Sack him for one year's wages in
                compensation and draft a sealed replacement.
              </p>
              <button
                type="button"
                disabled={props.disabled}
                onClick={props.onSack}
                className="btn-hard btn-ghost px-4 py-2"
              >
                Sack sealed manager
              </button>
            </div>
          )}
          <button
            type="button"
            disabled={props.disabled}
            onClick={() => props.onConfirm(null, null)}
            className="btn-hard btn-navy mt-3 w-full px-4 py-3 text-lg sm:w-auto sm:px-8"
          >
            {(game.swapsUsed?.[sideIdx] ?? 0) > 0
              ? "Done swapping — hold the rest"
              : "Hold everyone — no swap"}
          </button>
        </>
      )}
    </section>
  );
}

function FinalBoard(props: { game: GameState; onRematch: () => void; onExit: () => void }) {
  const { game } = props;
  const finals: [ReturnType<typeof finalSide>, ReturnType<typeof finalSide>] = [finalSide(game, 0), finalSide(game, 1)];
  const winner = finals[0].total === finals[1].total ? null : finals[0].total > finals[1].total ? 0 : 1;
  const margin = Math.abs(finals[0].total - finals[1].total);
  const deals = game.sides.flatMap((side) =>
    [...side.soldHistory, ...side.squad.filter(Boolean)].map((signing) => {
      const s = signing as NonNullable<typeof signing>;
      const p = PLAYERS.get(s.playerId);
      const end = s.soldPrice ?? (p ? (valueAt(p, game.spanStart + 7) ?? 0) : 0);
      return { side: side.name, name: p?.n ?? "?", pl: end - s.boughtPrice, bought: s.boughtPrice, boughtSeason: s.boughtSeason, soldSeason: s.soldSeason };
    }),
  );
  const best = [...deals].sort((a, b) => b.pl - a.pl)[0];
  const worst = [...deals].sort((a, b) => a.pl - b.pl)[0];
  const rows: [string, (f: (typeof finals)[0]) => string][] = [
    ["Cash left", (f) => money(f.cash)],
    ["Team value", (f) => money(f.team)],
    ["Player trading", (f) => signedMoney(f.playerPL)],
    ["Manager (bonus − wages)", (f) => signedMoney(f.managerPL)],
  ];
  return (
    <section aria-label="Final result" className="rise-in mt-5">
      <div className="fin-banner">
        <p className="fin-kicker">FULL TIME · {seasonLabel(game.spanStart)} – {seasonLabel(game.spanStart + 6)}{game.mode === "progressive" ? " · THE SEALS COME OFF" : ""}</p>
        <div className="fin-ball"><Ball size={44} /></div>
        <h2 className="headline fin-headline stamp-in">{winner == null ? "Dead heat." : `${game.sides[winner]?.name} wins the money.`}</h2>
        {winner != null && (
          <p className="fin-margin">
            by <b><CountUp value={margin} /></b>
          </p>
        )}
      </div>

      <div className="fin-cols">
        {finals.map((f, i) => (
          <div key={i} className={`fin-col ${i === 0 ? "sb-red" : "sb-navy"} ${winner === i ? "fin-win" : ""}`}>
            <p className="fin-name">{winner === i && <span aria-hidden>★ </span>}{game.sides[i]?.name}</p>
            <p className="headline fin-total"><CountUp value={f.total} /></p>
            <p className="mt-1"><span className={`pl-pill ${f.profit >= 0 ? "pl-up" : "pl-down"}`}><CountUp value={f.profit} signed /></span></p>
            <p className="fin-sub">on a {money(game.budget)} budget</p>
          </div>
        ))}
      </div>

      <dl className="fin-table">
        {rows.map(([label, fn]) => (
          <div key={label}>
            <dd>{fn(finals[0])}</dd>
            <dt>{label}</dt>
            <dd>{fn(finals[1])}</dd>
          </div>
        ))}
      </dl>

      {best && worst && (
        <div className="fin-deals">
          <p><strong className="text-[var(--profit)]">Deal of the span.</strong> {best.side} bought {best.name} for {money(best.bought)} in {seasonLabel(best.boughtSeason)}{best.soldSeason ? `, sold ${seasonLabel(best.soldSeason)}` : ", still holding"}: {signedMoney(best.pl)}.</p>
          <p><strong className="text-[var(--loss)]">Money pit.</strong> {worst.side} bought {worst.name} for {money(worst.bought)} in {seasonLabel(worst.boughtSeason)}{worst.soldSeason ? `, sold ${seasonLabel(worst.soldSeason)}` : ", still holding"}: {signedMoney(worst.pl)}.</p>
        </div>
      )}

      <div className="ticket mt-4 p-3"><ValueChart game={game} /></div>

      <details className="fin-fold">
        <summary>{game.mode === "progressive" ? "Who you actually bought" : "The final squads"}</summary>
        <div className="mt-2 grid gap-3 lg:grid-cols-2">
          {[0, 1].map((i) => {
            const side = game.sides[i] as Side;
            return (
              <div key={i}>
                <p className="font-extrabold">{side.name}</p>
                <ul className="mt-1 divide-y divide-[var(--rule)] text-sm">
                  {side.squad.map((signing, slot) => {
                    if (!signing) return null;
                    const p = PLAYERS.get(signing.playerId);
                    const end = p ? (valueAt(p, game.spanStart + 7) ?? 0) : 0;
                    const pl = end - signing.boughtPrice;
                    const club = p?.s[String(signing.boughtSeason)]?.[1];
                    return (
                      <li key={slot} className="flex items-center justify-between gap-2 py-1.5">
                        {club && <ClubBadge club={club} size={18} />}
                        <span className="min-w-0 flex-1">
                          <span className="font-extrabold">{p?.n}</span>{" "}
                          <span className="text-[var(--dim)]">{POS_LABEL[formationOf(game)[slot] ?? "M"]} · bought {seasonLabel(signing.boughtSeason)} {money(signing.boughtPrice)}</span>
                        </span>
                        {p && (
                          <ValueSparkline width={64}
                            points={Array.from(
                              { length: game.spanStart + 8 - signing.boughtSeason },
                              (_, k) => valueAt(p, signing.boughtSeason + k) ?? 0)}
                            label={`${p.n} value since ${seasonLabel(signing.boughtSeason)}`}
                            format={money} />
                        )}
                        <span className="shrink-0 text-right">
                          <span className="font-extrabold">{money(end)}</span>{" "}
                          <span className={`font-bold ${pl >= 0 ? "text-[var(--profit)]" : "text-[var(--loss)]"}`}>{signedMoney(pl)}</span>
                        </span>
                      </li>
                    );
                  })}
                  {side.soldHistory.map((signing, j) => {
                    const p = PLAYERS.get(signing.playerId);
                    const pl = (signing.soldPrice ?? 0) - signing.boughtPrice;
                    return (
                      <li key={`sold-${j}`} className="flex items-baseline justify-between gap-2 py-1.5 opacity-75">
                        <span className="min-w-0">
                          <span className="font-bold">{p?.n}</span>{" "}
                          <span className="text-[var(--dim)]">sold {signing.soldSeason ? seasonLabel(signing.soldSeason) : ""} · bought {money(signing.boughtPrice)}</span>
                        </span>
                        <span className={`shrink-0 font-bold ${pl >= 0 ? "text-[var(--profit)]" : "text-[var(--loss)]"}`}>{signedMoney(pl)}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      </details>
      <details className="fin-fold">
        <summary>Transfer log</summary>
        <ul className="mt-2 space-y-1 text-sm">
          {[...game.log].reverse().map((entry, i) => (
            <li key={i} className="border-b border-[var(--rule)] pb-1 last:border-0">
              <span className="font-bold text-[var(--dim)]">{seasonLabel(entry.season)}</span> {entry.text}
            </li>
          ))}
        </ul>
      </details>

      <DuelShareCard game={game} finals={finals} winner={winner} best={best} worst={worst} />
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={props.onRematch} className="btn-hard btn-kickoff px-6 py-3 text-lg">Rematch — new random span</button>
        <button type="button" onClick={props.onExit} className="btn-hard btn-ghost px-6 py-3 text-lg">Back to the hub</button>
      </div>
    </section>
  );
}

/** Copy-ready full-time share card, matching Draft Cup / Guess Who. */
function DuelShareCard(props: {
  game: GameState;
  finals: [ReturnType<typeof finalSide>, ReturnType<typeof finalSide>];
  winner: 0 | 1 | null;
  best?: { side: string; name: string; pl: number };
  worst?: { side: string; name: string; pl: number };
}) {
  const { game, finals, winner, best, worst } = props;
  const [copied, setCopied] = useState(false);
  const mode = game.mode === "progressive" ? "One a season" : "Classic";
  const lines = [
    ...(game.daily ? [dailyShareHeader(game.daily, "duel", loadRecord())] : []),
    `TIGHT MARGINS · ${mode} · ${game.teamSize ?? 7}-a-side`,
    `${seasonLabel(game.spanStart)}–${seasonLabel(game.spanStart + 6)} · ${money(game.budget)} budget each`,
    `${game.sides[0]?.name} ${money(finals[0].total)} — ${money(finals[1].total)} ${game.sides[1]?.name}`,
    winner == null ? "Dead heat at full time." : `${game.sides[winner]?.name} wins the money by ${money(Math.abs(finals[0].total - finals[1].total))}.`,
    best ? `Deal of the span: ${best.name} (${signedMoney(best.pl)}) for ${best.side}.` : "",
    worst ? `Money pit: ${worst.name} (${signedMoney(worst.pl)}) for ${worst.side}.` : "",
    TAGLINE,
  ].filter(Boolean);
  const text = lines.join("\n");
  return (
    <div className="ticket mt-4 p-3">
      <pre className="whitespace-pre-wrap text-sm font-bold" aria-label="Share card text">{text}</pre>
      <button
        type="button"
        className="btn-hard btn-navy mt-2 px-5 py-2.5"
        aria-label="Copy share card to clipboard"
        onClick={async () => {
          try { await navigator.clipboard.writeText(text); setCopied(true); } catch { setCopied(false); }
        }}
      >
        {copied ? "Copied" : "Copy share card"}
      </button>
    </div>
  );
}

function ValueChart({ game }: { game: GameState }) {
  const points = game.history;
  if (points.length < 2) return null;
  const w = 640;
  const h = 180;
  const pad = 34;
  const all = points.flatMap((p) => p.net);
  const min = Math.min(...all, game.budget) * 0.92;
  const max = Math.max(...all, game.budget) * 1.05;
  const x = (i: number) => pad + (i * (w - pad * 2)) / Math.max(1, points.length - 1);
  const y = (v: number) => h - 24 - ((v - min) / Math.max(1, max - min)) * (h - 48);
  const line = (side: 0 | 1) =>
    points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.net[side]).toFixed(1)}`).join(" ");
  return (
    <figure className="mt-3">
      <figcaption className="text-sm font-bold text-[var(--dim)]">
        Net worth by season — {game.sides[0].name} (red) v {game.sides[1].name} (navy).
        Dashed line is the starting budget.
      </figcaption>
      <svg viewBox={`0 0 ${w} ${h}`} className="mt-1 w-full" role="img" aria-label="Net worth chart">
        <line x1={pad} x2={w - pad} y1={y(game.budget)} y2={y(game.budget)} stroke="#f0b429" strokeDasharray="4 4" opacity={0.7} />
        <path d={line(0)} fill="none" stroke="#ff3d57" strokeWidth={3.5} strokeLinecap="round" className="chart-line" />
        <path d={line(1)} fill="none" stroke="#3d7cff" strokeWidth={3.5} strokeLinecap="round" className="chart-line" />
        {points.map((pt, i) => (
          <g key={`dots-${pt.season}`}>
            <circle cx={x(i)} cy={y(pt.net[0])} r={4} fill="#ff3d57" stroke="#fff" strokeWidth={1.5} className="chart-dot" style={{ animationDelay: `${i * 140}ms` }} />
            <circle cx={x(i)} cy={y(pt.net[1])} r={4} fill="#3d7cff" stroke="#fff" strokeWidth={1.5} className="chart-dot" style={{ animationDelay: `${i * 140 + 70}ms` }} />
          </g>
        ))}
        {points.map((p, i) => (
          <text key={p.season} x={x(i)} y={h - 6} textAnchor="middle" fontSize={11} fill="currentColor" opacity={0.7}>
            {seasonLabel(p.season)}
          </text>
        ))}
        {[0, 1].map((side) => {
          const last = points[points.length - 1];
          return last ? (
            <text
              key={side}
              x={x(points.length - 1) + 4}
              y={y(last.net[side as 0 | 1])}
              fontSize={12}
              fontWeight={800}
              fill={side === 0 ? "#ff3d57" : "#3d7cff"}
            >
              {money(last.net[side as 0 | 1])}
            </text>
          ) : null;
        })}
      </svg>
    </figure>
  );
}
