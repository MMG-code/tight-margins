import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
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
import { MANAGERS, TROPHY_BONUS, TROPHY_LABEL, priorTrophies } from "./data/managers";
import { ManagerMode } from "./Manager";

type View = "home" | "game" | "rules" | "data" | "manager";
const RIG_ROWS = [
  { mode: "Classic · 7-a-side", cpu: "42.0", cheap: "42.7", genius: "100", margin: "£69.1m", locks: 0 },
  { mode: "Classic · 11-a-side", cpu: "37.3", cheap: "44.7", genius: "100", margin: "£96.1m", locks: 0 },
  { mode: "One a season · 7-a-side", cpu: "31.3", cheap: "50.7", genius: "97.3", margin: "£37.1m", locks: 0 },
  { mode: "One a season · 11-a-side", cpu: "33.3", cheap: "48.7", genius: "100", margin: "£55.1m", locks: 0 },
];
const TIERS = [
  { id: "tight", label: "Tight", mult: 0.85 },
  { id: "standard", label: "Standard", mult: 1.3 },
  { id: "splash", label: "Splash the cash", mult: 2.2 },
] as const;

// Flat print colours cycled across the five sealed cards.
const CARD_TONES = ["#c8102e", "#b97d04", "#14613c", "#1d4e89", "#5b3a8e"];
const PACK_TONES = ["#b3540a", "#c8102e", "#1d4e89", "#14613c", "#5b3a8e"];
const LEAGUE_TONES: Record<League, string> = {
  PL: "#5b3a8e",
  ES: "#b3540a",
  DE: "#8f0c22",
  IT: "#1d4e89",
  FR: "#14613c",
};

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

function ThinkingDots() {
  return (
    <span className="thinking-dots" aria-hidden>
      <span />
      <span />
      <span />
    </span>
  );
}

export function App() {
  const [view, setView] = useState<View>("home");
  const [resumeCareerId, setResumeCareerId] = useState<number | null>(null);
  const [game, setGame] = useState<GameState | null>(null);
  const [matchId, setMatchId] = useState<number | null>(null);
  const [saveError, setSaveError] = useState("");
  const queryClient = useQueryClient();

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

  const startGame = (g: GameState) => {
    setMatchId(null);
    setGame(g);
    setView("game");
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-6xl px-4 pb-16 sm:px-6">
        {view === "home" && (
          <Home
            onStart={startGame}
            onResume={(g, id) => {
              setMatchId(id);
              setGame(normalizeGame(g));
              setView("game");
            }}
            onRules={() => setView("rules")}
            onData={() => setView("data")}
            onManager={(careerId) => { setResumeCareerId(careerId ?? null); setView("manager"); }}
          />
        )}
        {view === "game" && game && (
          <GameScreen
            game={game}
            setGame={setGame}
            saveError={saveError}
            onExit={() => setView("home")}
            onRematch={() => {
              const starts = validSpanStarts(game.packs, game.leagues, formationOf(game));
              const spanStart =
                starts[Math.floor(Math.random() * starts.length)] ?? game.spanStart;
              const tierMult =
                game.budget /
                Math.max(1, eraBudget(game.spanStart, game.leagues, formationOf(game)));
              startGame(
                newGame({
                  names: [game.sides[0].name, game.sides[1].name],
                  cpu: game.sides[1].isCpu,
                  mode: game.mode,
                  teamSize: game.teamSize ?? 7,
                  leagues: game.leagues,
                  packs: game.packs,
                  spanStart,
                  budget: Math.max(
                    5,
                    Math.round(
                      (eraBudget(spanStart, game.leagues, formationOf(game)) * tierMult) / 5,
                    ) * 5,
                  ),
                }),
              );
            }}
          />
        )}
        {view === "rules" && <Rules onBack={() => setView(game ? "game" : "home")} />}
        {view === "data" && <DataLab onBack={() => setView("home")} />}
        {view === "manager" && <ManagerMode onBack={() => setView("home")} autoResumeId={resumeCareerId} />}
      </main>
    </div>
  );
}

// ------------------------------------------------------------------ home
function Home(props: {
  onStart: (g: GameState) => void;
  onResume: (g: GameState, id: number) => void;
  onRules: () => void;
  onData: () => void;
  onManager: (careerId?: number) => void;
}) {
  const [name1, setName1] = useState("Player 1");
  const [name2, setName2] = useState("Player 2");
  const [cpu, setCpu] = useState(false);
  const [mode, setMode] = useState<Mode>("classic");
  const [teamSize, setTeamSize] = useState<TeamSize>(7);
  const [leagues, setLeagues] = useState<League[]>(["PL"]);
  const [packs, setPacks] = useState<string[]>([...ALL_PACK_IDS]);
  const [era, setEra] = useState<"random" | "video" | "choose">("random");
  const [startYear, setStartYear] = useState(2016);
  const [tier, setTier] = useState<(typeof TIERS)[number]>(TIERS[1]);
  const queryClient = useQueryClient();
  const matches = useQuery({
    queryKey: ["matches"],
    queryFn: () => api.listMatches({ limit: 50 }),
  });
  const careers = useQuery({
    queryKey: ["careers"],
    queryFn: () => api.listCareers({ limit: 5 }),
  });
  const latestCareer = careers.data?.careers[0];
  const del = useMutation({
    mutationFn: (id: number) => api.deleteMatch({ id }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["matches"] }),
  });
  const [resumeError, setResumeError] = useState("");

  const formation = FORMATIONS[teamSize];
  const starts = useMemo(
    () => validSpanStarts(packs, leagues, formation),
    [packs, leagues, formation],
  );
  const videoOk = starts.includes(2016);
  const chosenStart =
    era === "video" && videoOk ? 2016 : era === "choose" && starts.includes(startYear)
      ? startYear
      : null;
  const previewSpan = chosenStart ?? starts[Math.floor(starts.length / 2)] ?? null;
  const previewBudget = previewSpan
    ? Math.max(
        5,
        Math.round((eraBudget(previewSpan, leagues, formation) * tier.mult) / 5) * 5,
      )
    : null;

  const toggleLeague = (lg: League) =>
    setLeagues((cur) =>
      cur.includes(lg) ? cur.filter((x) => x !== lg) : [...cur, lg],
    );
  const togglePack = (id: string) =>
    setPacks((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const start = () => {
    if (!starts.length) return;
    const spanStart =
      chosenStart ?? starts[Math.floor(Math.random() * starts.length)] ?? 2016;
    const budget = Math.max(
      5,
      Math.round((eraBudget(spanStart, leagues, formation) * tier.mult) / 5) * 5,
    );
    props.onStart(
      newGame({
        names: [name1.trim() || "Player 1", cpu ? "The Gaffer (CPU)" : name2.trim() || "Player 2"],
        cpu,
        mode,
        teamSize,
        leagues,
        packs,
        spanStart,
        budget,
      }),
    );
  };

  const resume = async (id: number) => {
    try {
      const res = await api.getMatch({ id });
      if (!res.state) throw new Error("saved game not found");
      props.onResume(JSON.parse(res.state) as GameState, id);
    } catch (e) {
      setResumeError(`Couldn't reopen that game: ${e instanceof Error ? e.message : e}`);
    }
  };

  const finished = (matches.data?.matches ?? []).filter((m) => m.status === "finished");
  const wins = useMemo(() => {
    const tally = new Map<string, number>();
    for (const m of finished)
      if (m.winner && m.winner !== "Draw") tally.set(m.winner, (tally.get(m.winner) ?? 0) + 1);
    return [...tally.entries()].sort((a, b) => b[1] - a[1]);
  }, [finished]);

  const packPool = (from: number, to: number) =>
    DATA.players.reduce((sum, p) => {
      for (let y = from; y <= to; y++) {
        const row = p.s[String(y)];
        if (row && leagues.includes(row[10] as League)) sum += 1;
      }
      return sum;
    }, 0);

  return (
    <div>
      <header className="pt-5 sm:pt-8">
        <div className="masthead overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4 text-[11px] font-bold tracking-[0.22em] sm:px-7">
            <span>OFFICIAL PROGRAMME</span>
            <span className="hidden sm:inline">SEVEN SEASONS · FIVE LEAGUES</span>
            <span>EST. 1992/93</span>
          </div>
          <div className="masthead-rule mx-5 mt-3 sm:mx-7" aria-hidden />
          <div className="px-5 pb-5 pt-4 sm:px-7 sm:pb-7">
            <h1 className="headline text-6xl font-bold leading-[0.9] sm:text-8xl">
              Tight
              <br />
              Margins<span className="text-[#f2b705]">.</span>
            </h1>
            <p className="headline mt-3 text-2xl font-bold sm:text-3xl">
              Buy low. Sell high. <span className="text-[#ff8a94]">Don&rsquo;t blink.</span>
            </p>
            <div className="mt-5 flex flex-wrap gap-x-6 gap-y-1 border-t border-white/30 pt-3 text-sm font-bold">
              <span>{DATA.meta.playerCount.toLocaleString("en-GB")} real players</span>
              <span>{DATA.meta.poolRows.toLocaleString("en-GB")} player-seasons</span>
              <span>1992/93 &rarr; 2025/26</span>
            </div>
          </div>
          <div className="grid grid-cols-5 text-center text-[8px] font-black tracking-normal text-white min-[420px]:text-[10px] sm:text-xs sm:tracking-wider" aria-hidden>
            {(Object.keys(LEAGUE_TONES) as League[]).map((lg) => (
              <span key={lg} className="whitespace-nowrap px-0.5 py-2" style={{ background: LEAGUE_TONES[lg] }}>
                {LEAGUE_LABEL[lg].toUpperCase()}
              </span>
            ))}
          </div>
        </div>
        <p className="mt-5 max-w-2xl text-base leading-relaxed sm:text-lg">
          Two managers, one era budget each, and a team built from{" "}
          <strong>sealed cards</strong> — seven-a-side or a full eleven, plus a manager.
          You see the price and a handful of real metrics from that season, different
          on every card. You don&rsquo;t see the name. Finish seven seasons later with the
          biggest pile: cash left plus team value.
        </p>
        <p className="ticket mt-4 px-4 py-3">
          <span className="headline text-2xl font-bold">
            Five sealed cards. <span className="text-[var(--gold)]">One price.</span>{" "}
            <span className="text-[var(--accent)]">No name.</span>
          </span>
          <span className="mt-0.5 block text-sm text-[var(--dim)]">
            Premier League, La Liga, Bundesliga, Serie A and Ligue 1 packs — switch
            any of them on or off below, same for the era packs.
          </span>
        </p>
      </header>

      <section aria-label="New game" className="panel mt-5 p-4 sm:p-6">
        <h2 className="headline text-3xl font-bold">Match setup</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">Six quick choices, then the sealed draft begins.</p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="font-condensed text-sm font-bold tracking-widest text-[var(--dim)]">MANAGER ONE</span>
            <input
              aria-label="Manager one name"
              value={name1}
              onChange={(e) => setName1(e.target.value)}
              maxLength={40}
              className="mt-1 w-full rounded-[var(--radius)] border-[1.5px] border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-lg font-bold outline-none"
            />
          </label>
          <label className="block">
            <span className="font-condensed text-sm font-bold tracking-widest text-[var(--dim)]">MANAGER TWO</span>
            <input
              aria-label="Manager two name"
              value={cpu ? "The Gaffer (CPU)" : name2}
              disabled={cpu}
              onChange={(e) => setName2(e.target.value)}
              maxLength={40}
              className="mt-1 w-full rounded-[var(--radius)] border-[1.5px] border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-lg font-bold outline-none disabled:opacity-60"
            />
          </label>
        </div>
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Opponent">
          <SegButton active={!cpu} onClick={() => setCpu(false)} label="Versus a friend (pass & play)" />
          <SegButton active={cpu} onClick={() => setCpu(true)} label="Versus the CPU" />
        </div>

        <h3 className="headline mt-8 text-2xl font-bold">1 · How do you want to play it?</h3>
        <div className="mt-2 grid gap-3 sm:grid-cols-2" role="group" aria-label="Game mode">
          <ModeCard
            active={mode === "classic"}
            onClick={() => setMode("classic")}
            title="Classic: whole team up front"
            body="Draft the whole team and manager in one sitting, names revealed as you sign. Then ride seven seasons with a transfer window every season — sell up to two (three in eleven-a-side) at a 5% agent fee, hold, or sack the manager."
          />
          <ModeCard
            active={mode === "progressive"}
            onClick={() => setMode("progressive")}
            title="One a season"
            body={
              teamSize === 11
                ? "Manager first, then two positions a season early on so the XI completes inside seven seasons — names sealed until full time. Every season you may swap up to two players, but only for leftovers from the pages you bought them from."
                : "Manager first, then one position per season for seven seasons — and nobody's name is revealed until full time. Every season you may swap one player, but only for a leftover from the page you bought him from."
            }
          />
        </div>

        <h3 className="headline mt-8 text-2xl font-bold">2 · Team size</h3>
        <div className="mt-2 grid gap-3 sm:grid-cols-2" role="group" aria-label="Team size">
          <ModeCard
            active={teamSize === 7}
            onClick={() => setTeamSize(7)}
            title="Seven-a-side"
            body="The original: goalkeeper, two defenders, two midfielders, two forwards, plus the manager."
          />
          <ModeCard
            active={teamSize === 11}
            onClick={() => setTeamSize(11)}
            title="Eleven-a-side (test)"
            body="Full 4-4-2: goalkeeper, four defenders, four midfielders, two forwards, plus the manager. Budgets scale up to match."
          />
        </div>

        <h3 className="headline mt-8 text-2xl font-bold">3 · League packs</h3>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="League packs">
          {(Object.keys(LEAGUE_TONES) as League[]).map((lg) => (
            <PackToggle
              key={lg}
              tone={LEAGUE_TONES[lg]}
              active={leagues.includes(lg)}
              onClick={() => toggleLeague(lg)}
              label={`${LEAGUE_LABEL[lg]} · ${DATA.meta.poolRowsByLeague[lg]?.toLocaleString("en-GB")} player-seasons`}
            />
          ))}
        </div>
        <p className="mt-1 text-sm text-[var(--dim)]">
          More than one on means a mixed pool — a sealed card could come from any
          league you&rsquo;ve left switched on, managers included.
        </p>

        <h3 className="headline mt-8 text-2xl font-bold">4 · Era packs</h3>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Era packs">
          {ERA_PACKS.map((pack, pi) => (
            <PackToggle
              key={pack.id}
              tone={PACK_TONES[pi % PACK_TONES.length]}
              active={packs.includes(pack.id)}
              onClick={() => togglePack(pack.id)}
              label={`${pack.label} · ${packPool(pack.from, pack.to).toLocaleString("en-GB")}`}
              title={pack.note}
            />
          ))}
        </div>
        <p className="mt-1 text-sm text-[var(--dim)]">
          A game needs seven straight seasons inside the packs you've left on.{" "}
          {starts.length
            ? `${starts.length} possible span${starts.length === 1 ? "" : "s"} with this setup (${seasonLabel(starts[0] ?? 1992)} to ${seasonLabel((starts[starts.length - 1] ?? 2019) + 6)}).`
            : "No seven-season span fits — switch a neighbouring pack back on."}
        </p>

        <h3 className="headline mt-8 text-2xl font-bold">5 · The span</h3>
        <div className="mt-2 flex flex-wrap items-center gap-2" role="group" aria-label="Era">
          <SegButton active={era === "random"} onClick={() => setEra("random")} label="Random 7-season span" />
          <SegButton
            active={era === "video"}
            onClick={() => setEra("video")}
            label="Video era: 2016/17 →"
            disabled={!videoOk}
          />
          <SegButton active={era === "choose"} onClick={() => setEra("choose")} label="Choose the span" />
          {era === "choose" && (
            <select
              aria-label="Span start season"
              value={starts.includes(startYear) ? startYear : (starts[0] ?? 2016)}
              onChange={(e) => setStartYear(Number(e.target.value))}
              className="rounded-[var(--radius)] border-[1.5px] border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-bold"
            >
              {starts.map((y) => (
                <option key={y} value={y}>
                  {seasonLabel(y)} – {seasonLabel(y + 6)}
                </option>
              ))}
            </select>
          )}
        </div>

        <h3 className="headline mt-8 text-2xl font-bold">6 · Budget</h3>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Budget">
          {TIERS.map((t) => (
            <SegButton
              key={t.id}
              active={tier.id === t.id}
              onClick={() => setTier(t)}
              label={
                previewSpan
                  ? `${t.label} · ${money(Math.max(5, Math.round((eraBudget(previewSpan, leagues, formation) * t.mult) / 5) * 5))}`
                  : t.label
              }
            />
          ))}
        </div>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Budgets scale with the era{previewBudget && previewSpan ? <> — about <strong>{money(previewBudget)}</strong> each around {seasonLabel(previewSpan)}</> : ""}.
          Prices before Oct 2004 are modelled estimates (marked “est.”) — rough
          guesstimates from the transfer values of the day.
        </p>

        <div className="mt-8 border-t border-[var(--rule)] pt-5">
        <button
          type="button"
          onClick={start}
          disabled={!starts.length}
          className="btn-hard btn-kickoff w-full px-4 py-3.5 text-xl sm:w-auto sm:px-12"
        >
          Kick off the draft →
        </button>
        {!starts.length && (
          <p role="alert" className="mt-2 font-bold text-[var(--loss)]">
            No playable span with those packs — turn a league or a neighbouring era back on.
          </p>
        )}
        </div>
      </section>

      <section className="panel mt-4 p-5" aria-label="Manager mode">
        <h2 className="headline text-3xl font-bold">The Long Haul — manager mode</h2>
        <p className="mt-1 max-w-2xl">
          A second game on the same data: take over a club from the Premier
          League down to League Two, or in Spain, Germany, Italy, France, the
          Netherlands or Scotland, from 2000/01. Real players arrive at their
          real clubs in their real years; manage formations, negotiated
          transfers, contracts, the board, youth prospects and loans for up
          to 25 seasons.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {latestCareer && (
            <button type="button" onClick={() => props.onManager(latestCareer.id)} className="btn-hard btn-kickoff px-5 py-3 text-lg">
              Continue career — {latestCareer.club}, {seasonLabel(latestCareer.season)} →
            </button>
          )}
          <button type="button" onClick={() => props.onManager()}
            className={`btn-hard px-5 py-3 text-lg ${latestCareer ? "btn-ghost" : "btn-kickoff"}`}>
            {latestCareer ? "Saved careers & new career" : "Start a career →"}
          </button>
        </div>
        <p className="mt-2 text-sm text-[var(--dim)]">Careers autosave after every action — close the game and pick up where you left off.</p>
      </section>

      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={props.onRules} className="btn-hard btn-ghost px-4 py-2">
          How to play
        </button>
        <button type="button" onClick={props.onData} className="btn-hard btn-ghost px-4 py-2">
          Data Lab — where the numbers come from
        </button>
      </div>

      {(matches.data?.matches.length ?? 0) > 0 && (
        <section aria-label="Saved games" className="mt-8">
          <h2 className="headline text-3xl font-bold">Saved games</h2>
          {wins.length > 0 && (
            <p className="mt-1 text-sm text-[var(--dim)]">
              Head-to-head wins: {wins.map(([n, w]) => `${n} ${w}`).join(" · ")}
            </p>
          )}
          {resumeError && <p role="alert" className="mt-2 text-sm font-bold text-[var(--loss)]">{resumeError}</p>}
          <ul className="panel mt-3 divide-y divide-[var(--rule)]">
            {matches.data?.matches.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-2 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-bold">
                    {m.player1} v {m.player2}
                    <span className="ml-2 font-normal text-[var(--dim)]">
                      {seasonLabel(m.spanStart)}–{seasonLabel(m.spanStart + 6)}
                      {m.mode === "progressive" ? " · One a season" : " · Classic"}
                      {m.teamSize === 11 ? " · 11-a-side" : " · 7-a-side"}
                      {m.leagues ? ` · ${m.leagues.split("+").map((l) => LEAGUE_LABEL[l as League] ?? l).join(" + ")}` : ""}
                    </span>
                  </p>
                  <p className="text-sm text-[var(--dim)]">
                    {m.status === "finished"
                      ? m.winner === "Draw"
                        ? `Draw · ${((m.score1 ?? 0) / 10).toFixed(1)} – ${((m.score2 ?? 0) / 10).toFixed(1)}`
                        : `${m.winner} won · ${((m.score1 ?? 0) / 10).toFixed(1)} – ${((m.score2 ?? 0) / 10).toFixed(1)} (£m)`
                      : "In progress"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => resume(m.id)}
                  aria-label={`Open game ${m.player1} versus ${m.player2}`}
                  className="btn-hard btn-navy px-3 py-1.5"
                >
                  {m.status === "finished" ? "View" : "Resume"}
                </button>
                <button
                  type="button"
                  onClick={() => del.mutate(m.id)}
                  aria-label={`Delete game ${m.player1} versus ${m.player2}`}
                  className="btn-hard btn-ghost px-3 py-1.5"
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function SegButton(props: {
  active: boolean;
  onClick: () => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={props.active}
      disabled={props.disabled}
      onClick={props.onClick}
      className={`chip px-4 py-2 disabled:opacity-40 ${
        props.active ? "seg-on pop-in" : ""
      }`}
    >
      {props.label}
    </button>
  );
}

function PackToggle(props: {
  active: boolean;
  onClick: () => void;
  label: string;
  title?: string;
  tone?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={props.active}
      title={props.title}
      onClick={props.onClick}
      style={
        props.tone ? ({ "--pack-a": props.tone } as CSSProperties) : undefined
      }
      className={`chip px-4 py-2 ${
        props.active
          ? "pack-on pop-in"
          : "text-[var(--dim)] line-through decoration-2"
      }`}
    >
      {props.active ? "▣ " : "▢ "}
      {props.label}
    </button>
  );
}

function ModeCard(props: {
  active: boolean;
  onClick: () => void;
  title: string;
  body: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={props.active}
      onClick={props.onClick}
      className={`ticket relative p-4 text-left ${props.active ? "mode-selected" : ""}`}
    >
      {props.active && (
        <span className="pop-in absolute right-3 top-3 rounded border-[1.5px] border-[var(--border)] bg-[var(--mustard)] px-2 py-0.5 text-[10px] font-black tracking-wider">
          SELECTED
        </span>
      )}
      <span className="headline block pr-20 text-2xl font-bold">{props.title}</span>
      <span className="mt-1 block text-sm leading-relaxed">{props.body}</span>
    </button>
  );
}

// ------------------------------------------------------------------ game
function GameScreen(props: {
  game: GameState;
  setGame: (g: GameState) => void;
  saveError: string;
  onExit: () => void;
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-condensed text-base font-bold tracking-[0.14em]">
          {game.leagues.map((l) => LEAGUE_LABEL[l]).join(" + ").toUpperCase()} ·{" "}
          {game.mode === "classic" ? "CLASSIC" : "ONE A SEASON"} ·{" "}
          {seasonLabel(game.spanStart)} – {seasonLabel(game.spanStart + 6)} · BUDGET{" "}
          {money(game.budget)}
        </p>
        <button type="button" onClick={props.onExit} className="btn-hard btn-ghost px-3 py-1.5">
          Save & exit
        </button>
      </div>
      {props.saveError && <p role="alert" className="mt-2 text-sm font-bold text-[var(--loss)]">{props.saveError}</p>}

      {handoffFor != null && turnSide === handoffFor && (
        <div
          role="dialog"
          aria-label={`Pass the device to ${game.sides[handoffFor]?.name}`}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#1a1d21] p-6 text-center text-[#fffdf4]"
        >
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
      <Ticker game={game} turnSide={turnSide} />
      <SeasonStrip game={game} />

      {game.reveal && (
        <div
          className="reveal-panel flip-in mt-4 rounded-lg p-5"
          role="status"
        >
          <div>
            <p className="font-condensed text-sm font-black tracking-[0.24em]">
              {game.sides[game.reveal.side]?.name.toUpperCase()} SIGNS…
            </p>
            <p className="headline stamp-in mt-1 text-5xl font-bold">{game.reveal.title}</p>
            <p className="mt-1 text-lg font-bold">{game.reveal.detail}</p>
            <button
              type="button"
              onClick={() => setGame({ ...game, reveal: null })}
              className="btn-hard mt-4 bg-[#1a1d21] px-6 py-2.5 text-lg text-[#f2b705]"
            >
              Continue →
            </button>
          </div>
        </div>
      )}

      {(game.phase === "draft" || game.phase === "window-draft") && task && (
        <DraftBoard
          game={game}
          disabled={!!game.reveal || cpuTurn}
          onPick={(i) => setGame(applyPick(game, i))}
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

      <details className="panel mt-6 p-4">
        <summary className="headline cursor-pointer text-2xl font-bold">Transfer log</summary>
        <ul className="mt-2 space-y-1 text-sm">
          {[...game.log].reverse().map((entry, i) => (
            <li key={i} className="border-b border-[var(--rule)] pb-1 last:border-0">
              <span className="font-bold text-[var(--dim)]">{seasonLabel(entry.season)}</span>{" "}
              {entry.text}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

function Ticker({ game, turnSide }: { game: GameState; turnSide?: number }) {
  return (
    <div className="panel mt-4 grid grid-cols-2 divide-x divide-[var(--rule)] overflow-hidden">
      {[0, 1].map((i) => {
        const side = game.sides[i] as Side;
        const team = teamValue(side, valuationYear(game));
        const net = netWorth(game, i);
        const pl = net - game.budget;
        const active = turnSide === i;
        return (
          <div
            key={i}
            className={`ticker-in p-4 ${i === 0 ? "side-red" : "side-cyan"} ${active ? "is-ink" : ""}`}
          >
            <p className="flex items-center gap-2 font-extrabold">
              <span className="min-w-0 truncate">{side.name}</span>
              {active && (
                <span className="pop-in shrink-0 rounded border-[1.5px] border-[var(--border)] bg-[var(--accent)] px-2 py-0.5 text-[10px] font-black tracking-wide text-white">
                  TO MOVE
                </span>
              )}
            </p>
            <p className="headline text-4xl font-bold leading-none">
              <AnimatedMoney value={net} />
            </p>
            <p className="mt-1 text-sm font-bold">
              <span className={`pl-pill ${pl >= 0 ? "pl-up" : "pl-down"}`}>
                <AnimatedMoney value={pl} signed /> vs budget
              </span>
            </p>
            <p className="mt-1 text-sm opacity-85">
              Cash <AnimatedMoney value={side.cash} /> · Team{" "}
              <AnimatedMoney value={team} />
            </p>
          </div>
        );
      })}
    </div>
  );
}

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
  const canBuyClue =
    !props.disabled && !game.extraClue && side.cash >= cost && !side.isCpu;
  const cheapestIdx = game.cards.reduce(
    (best, c, i) => (c.price < (game.cards[best]?.price ?? Infinity) ? i : best),
    0,
  );
  return (
    <section aria-label="Sealed cards" className="mt-5">
      <h2 className="headline text-4xl font-bold">
        {side.name}: pick a{" "}
        <span className="text-[var(--accent)]">
          {role.toLowerCase()}
        </span>
      </h2>
      <p className="mt-1 text-sm text-[var(--dim)]">
        {seasonLabel(season)} · cash {money(side.cash)} ·{" "}
        {isManager
          ? `Wages come out every season. Win the league and you bank ${money(Math.round(TROPHY_BONUS.L * game.budget * 100) / 100)}; a cup pays ${money(Math.round(TROPHY_BONUS.FA * game.budget * 100) / 100)} — only for trophies won while he's yours, inside the span.`
          : game.mode === "progressive"
            ? "Five sealed players, each showing a different draw of metrics. His name stays sealed until full time — you're buying the numbers."
            : "Five sealed players, each showing a different draw of metrics from that season. The price is his market value; names stay hidden until you commit."}{" "}
        {canBuyClue && (
          <strong className="text-[var(--text)]">
            Once this turn, you can pay {money(cost)} for one extra clue on one card —
            choose the category, then tap a card.
          </strong>
        )}
        {game.extraClue && <strong className="text-[var(--text)]">Extra clue bought.</strong>}
      </p>
      {canBuyClue && (
        <div className="mt-2 flex gap-2" role="group" aria-label="Extra clue category">
          <SegButton
            active={clueCategory === "performance"}
            onClick={() => setClueCategory("performance")}
            label={`Performance clue · ${money(cost)}`}
          />
          <SegButton
            active={clueCategory === "identity"}
            onClick={() => setClueCategory("identity")}
            label={`Identity clue · ${money(cost)}`}
          />
        </div>
      )}
      <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        {game.cards.map((card, i) => (
          <SealedCard
            key={i}
            game={game}
            card={card}
            index={i}
            disabled={
              props.disabled ||
              (!isManager && card.price > side.cash && i !== cheapestIdx)
            }
            unaffordable={!isManager && card.price > side.cash && i !== cheapestIdx}
            overdraft={!isManager && card.price > side.cash && i === cheapestIdx}
            canBuyClue={canBuyClue}
            clueCostLabel={money(cost)}
            onPick={() => props.onPick(i)}
            onBuyClue={() => props.onBuyClue(i, clueCategory)}
          />
        ))}
      </div>
      {side.isCpu && <p className="mt-2 font-bold text-[var(--dim)]">The Gaffer is studying the clues<ThinkingDots /></p>}
    </section>
  );
}

function SealedCard(props: {
  game: GameState;
  card: Card;
  index: number;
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
  const extraKey =
    game.extraClue && game.extraClue.cardIdx === props.index ? game.extraClue.key : null;
  let clues: [string, string][] = [];
  let estimated = false;
  if (card.kind === "manager") {
    const m =
      MANAGERS.find((x) => x.name === card.managerName && x.league === card.managerLeague) ??
      MANAGERS.find((x) => x.name === card.managerName);
    if (game.mode === "progressive") {
      // Sealed properly: bands, no club, no exact wage or trophy count.
      const prior = m ? priorTrophies(m, game.spanStart) : 0;
      const priorBand = prior === 0 ? "None yet" : prior <= 2 ? "1–2" : prior <= 5 ? "3–5" : "6+";
      const wageShare = card.price / Math.max(1, game.budget);
      const wageBand =
        wageShare < 0.015 ? "Cheap" : wageShare < 0.03 ? "Mid-range" : wageShare < 0.05 ? "Expensive" : "Top bracket";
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
        extraKey === "mgrWage"
          ? `${money(card.price)}/yr`
          : managerStatValue(m, game.spanStart, extraKey),
      ]);
    }
  } else {
    const p = card.playerId ? PLAYERS.get(card.playerId) : undefined;
    estimated = p ? isEstimated(p, season) : false;
    clues = (card.clueKeys ?? game.statKeys).map((key) => [
      STAT_LABEL[key] ?? key,
      p ? statValue(p, season, key) : "—",
    ]);
    if (extraKey && p) {
      clues.push([STAT_LABEL[extraKey] ?? extraKey, statValue(p, season, extraKey)]);
    }
  }
  const tone = CARD_TONES[props.index % CARD_TONES.length] as string;
  return (
    <div
      className="sealed-card deal-in flex flex-col p-3.5 sm:p-4"
      style={
        {
          animationDelay: `${props.index * 80}ms`,
          "--card-a": tone,
        } as CSSProperties
      }
    >
      <p
        className="font-condensed text-xs font-black tracking-[0.22em]"
        style={{ color: tone }}
      >
        SEALED {card.kind === "manager" ? "MANAGER" : "PLAYER"} {props.index + 1}
      </p>
      <p className="headline mt-0.5 text-4xl font-bold leading-none">
        {card.kind === "manager" && game.mode === "progressive"
          ? "Sealed"
          : money(card.price)}
        {card.kind === "manager" && game.mode !== "progressive" && (
          <span className="text-base font-bold text-[var(--dim)]">/yr</span>
        )}
        {estimated && <span className="ml-1 align-middle text-xs font-black text-[var(--dim)]">EST.</span>}
      </p>
      <dl className="mt-3 flex-1 space-y-1.5">
        {clues.map(([label, value], ci) => (
          <div
            key={`${label}-${ci}`}
            style={{ animationDelay: `${props.index * 80 + ci * 55}ms` }}
            className={`flex items-baseline justify-between gap-2 rounded-lg px-2 py-1 ${
              extraKey && ci === clues.length - 1 ? "metric-hot" : "metric-chip"
            }`}
          >
            <dt className="min-w-0 text-[10px] font-bold uppercase leading-tight tracking-wide opacity-70">{label}</dt>
            <dd className="min-w-0 break-words text-right font-extrabold leading-tight">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="perforation mt-3 pt-2">
        <button
          type="button"
          disabled={props.disabled}
          onClick={props.onPick}
          aria-label={
            card.kind === "manager" && game.mode === "progressive"
              ? `Sign sealed manager ${props.index + 1}`
              : `Sign sealed ${card.kind} ${props.index + 1} for ${money(card.price)}${card.kind === "manager" ? " per year" : ""}`
          }
          className="btn-hard btn-sign w-full px-2 py-2"
        >
          {props.unaffordable
            ? "Can't afford"
            : props.overdraft
              ? "Sign him (overdraft) →"
              : "Sign him →"}
        </button>
        {props.canBuyClue && (
          <button
            type="button"
            onClick={props.onBuyClue}
            aria-label={`Buy an extra clue on sealed ${card.kind} ${props.index + 1} for ${props.clueCostLabel ?? ""}`}
            className="chip mt-2 w-full border-dashed bg-[#f7e8c8] px-2 py-1.5 text-sm font-extrabold"
          >
            + Extra clue · {props.clueCostLabel}
          </button>
        )}
      </div>
    </div>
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
                          className={`pl-pill ${pl >= 0 ? "bg-[#d9ecd9] text-[#0d4d2c]" : "bg-[#f6d7dc] text-[#8f0c22]"}`}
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
            onClick={() => props.onConfirm(selected, sack)}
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
                            <div
                              key={option.playerId}
                              className="sealed-card deal-in p-3"
                              style={
                                {
                                  animationDelay: `${i * 80}ms`,
                                  "--card-a": CARD_TONES[i % CARD_TONES.length],
                                } as CSSProperties
                              }
                            >
                              <p
                                className="font-condensed text-xs font-black tracking-[0.22em]"
                                style={{ color: CARD_TONES[i % CARD_TONES.length] }}
                              >
                                LEFTOVER {i + 1}
                              </p>
                              <p className="headline text-3xl font-bold leading-none">
                                {money(option.price)}
                                {incoming && isEstimated(incoming, season) && (
                                  <span className="ml-1 align-middle text-xs font-black text-[var(--dim)]">EST.</span>
                                )}
                              </p>
                              <dl className="mt-2 space-y-1">
                                {(page.clueKeysById?.[option.playerId] ?? page.statKeys).map((key) => (
                                  <div key={key} className="metric-chip flex items-baseline justify-between gap-2 rounded-lg px-2 py-1">
                                    <dt className="min-w-0 text-[10px] font-bold uppercase leading-tight tracking-wide opacity-70">
                                      {STAT_LABEL[key] ?? key}
                                    </dt>
                                    <dd className="min-w-0 break-words text-right font-extrabold leading-tight">
                                      {incoming ? statValue(incoming, page.season, key) : "—"}
                                    </dd>
                                  </div>
                                ))}
                              </dl>
                              <p className="mt-2 text-sm font-bold">
                                <span className={`pl-pill ${net >= 0 ? "pl-up" : "pl-down"}`}>
                                  Swap net {signedMoney(net)}
                                </span>
                              </p>
                              {game.swapClue &&
                                game.swapClue.slot === slot &&
                                game.swapClue.playerId === option.playerId && (
                                  <p className="metric-hot mt-1 rounded-lg px-2 py-1 text-sm font-extrabold">
                                    {STAT_LABEL[game.swapClue.key] ?? game.swapClue.key}:{" "}
                                    {incoming
                                      ? statValue(incoming, page.season, game.swapClue.key)
                                      : "—"}
                                  </p>
                                )}
                              {!game.swapClue && side.cash >= clueCost(game) && (
                                <button
                                  type="button"
                                  disabled={props.disabled}
                                  aria-label={`Buy an extra clue on leftover ${i + 1} for ${money(clueCost(game))}`}
                                  onClick={() => props.onBuySwapClue(slot, option.playerId)}
                                  className="chip mt-2 w-full border-dashed bg-[#f7e8c8] px-2 py-1.5 text-sm font-extrabold"
                                >
                                  + Extra clue · {money(clueCost(game))}
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={props.disabled || !affordable}
                                aria-label={`Swap sealed ${POS_LABEL[formationOf(game)[slot] ?? "M"].toLowerCase()} for leftover ${i + 1} at ${money(option.price)}`}
                                onClick={() => props.onConfirm(slot, option.playerId)}
                                className="btn-hard btn-sign mt-2 w-full px-2 py-2"
                              >
                                {affordable ? "Swap him in →" : "Can't afford"}
                              </button>
                            </div>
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
  const winner =
    finals[0].total === finals[1].total ? null : finals[0].total > finals[1].total ? 0 : 1;
  const deals = game.sides.flatMap((side, sideIdx) =>
    [...side.soldHistory, ...side.squad.filter(Boolean)].map((signing) => {
      const s = signing as NonNullable<typeof signing>;
      const p = PLAYERS.get(s.playerId);
      const end =
        s.soldPrice ?? (p ? (valueAt(p, game.spanStart + 7) ?? 0) : 0);
      return { side: side.name, sideIdx, name: p?.n ?? "?", pl: end - s.boughtPrice, bought: s.boughtPrice, end, boughtSeason: s.boughtSeason, soldSeason: s.soldSeason };
    }),
  );
  const best = [...deals].sort((a, b) => b.pl - a.pl)[0];
  const worst = [...deals].sort((a, b) => a.pl - b.pl)[0];

  return (
    <section aria-label="Final result" className="panel rise-in mt-5 overflow-hidden p-4 sm:p-6">
      <div className="masthead -mx-4 -mt-4 mb-4 rounded-none border-x-0 border-t-0 px-4 py-3 sm:-mx-6 sm:-mt-6 sm:px-6" aria-hidden>
        <p className="headline text-3xl font-bold">
          Full time<span className="text-[#f2b705]">.</span>{" "}
          <span className="text-base font-bold tracking-[0.2em] text-white/80">
            FINAL VALUATION · SEVEN SEASONS DONE
          </span>
        </p>
      </div>
      <p className="font-condensed text-sm font-bold tracking-[0.22em] text-[var(--accent)]">
        FULL TIME · {seasonLabel(game.spanStart)} – {seasonLabel(game.spanStart + 6)}
        {game.mode === "progressive" ? " · THE SEALS COME OFF" : ""}
      </p>
      <h2 className="headline stamp-in mt-1 text-5xl font-bold sm:text-6xl">
        {winner == null ? "Dead heat." : `${game.sides[winner]?.name} wins the money.`}
      </h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {finals.map((f, i) => (
          <div
            key={i}
            className={`ticket p-4 ${winner === i ? "is-gold reveal-pop" : ""}`}
          >
            <p className="font-extrabold">{game.sides[i]?.name}</p>
            <p className="headline text-5xl font-bold leading-none">
              <AnimatedMoney value={f.total} />
            </p>
            <p className="mt-1 font-bold">
              <span className={`pl-pill ${f.profit >= 0 ? "pl-up" : "pl-down"}`}>
                <AnimatedMoney value={f.profit} signed />
              </span>{" "}
              on a {money(game.budget)} budget
            </p>
            <dl className="mt-2 space-y-1 text-sm">
              <div className="flex justify-between"><dt>Cash left</dt><dd className="font-bold">{money(f.cash)}</dd></div>
              <div className="flex justify-between"><dt>Team value at the end</dt><dd className="font-bold">{money(f.team)}</dd></div>
              <div className="flex justify-between"><dt>Player trading P/L</dt><dd className="font-bold">{signedMoney(f.playerPL)}</dd></div>
              <div className="flex justify-between"><dt>Manager P/L (bonuses − wages)</dt><dd className="font-bold">{signedMoney(f.managerPL)}</dd></div>
            </dl>
            {game.sides[i]?.manager && (
              <p className="mt-2 text-sm opacity-90">
                Manager: <strong>{game.sides[i]?.manager?.name}</strong> ({game.sides[i]?.manager?.club})
                {game.sides[i]?.manager?.bonuses.length
                  ? ` — ${game.sides[i]?.manager?.bonuses.map((b) => `${b.label} ${seasonLabel(b.season)} +${money(b.amount)}`).join(", ")}`
                  : " — no trophies, just wages"}
              </p>
            )}
          </div>
        ))}
      </div>

      <h3 className="headline mt-6 text-3xl font-bold">
        {game.mode === "progressive" ? "Who you actually bought" : "The final squads"}
      </h3>
      <div className="mt-2 grid gap-3 lg:grid-cols-2">
        {[0, 1].map((i) => {
          const side = game.sides[i] as Side;
          return (
            <div key={i} className="ticket p-3">
              <p className="font-extrabold">{side.name}</p>
              <ul className="mt-1 divide-y divide-[var(--rule)] text-sm">
                {side.squad.map((signing, slot) => {
                  if (!signing) return null;
                  const p = PLAYERS.get(signing.playerId);
                  const end = p ? (valueAt(p, game.spanStart + 7) ?? 0) : 0;
                  const pl = end - signing.boughtPrice;
                  return (
                    <li
                      key={slot}
                      className="row-in flex items-baseline justify-between gap-2 py-1.5"
                      style={{ animationDelay: `${slot * 70}ms` }}
                    >
                      <span className="min-w-0">
                        <span className="font-extrabold">{p?.n}</span>{" "}
                        <span className="text-[var(--dim)]">
                          {POS_LABEL[formationOf(game)[slot] ?? "M"]} · bought {seasonLabel(signing.boughtSeason)} {money(signing.boughtPrice)}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="font-extrabold">{money(end)}</span>{" "}
                        <span className={`font-bold ${pl >= 0 ? "text-[var(--profit)]" : "text-[var(--loss)]"}`}>
                          {signedMoney(pl)}
                        </span>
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
                        <span className="text-[var(--dim)]">
                          sold {signing.soldSeason ? seasonLabel(signing.soldSeason) : ""} · bought {money(signing.boughtPrice)}
                        </span>
                      </span>
                      <span className={`shrink-0 font-bold ${pl >= 0 ? "text-[var(--profit)]" : "text-[var(--loss)]"}`}>
                        {signedMoney(pl)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>

      {best && worst && (
        <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <p className="ticket p-3">
            <strong className="text-[var(--profit)]">Deal of the span:</strong> {best.side} bought{" "}
            {best.name} for {money(best.bought)} in {seasonLabel(best.boughtSeason)}
            {best.soldSeason ? `, sold ${seasonLabel(best.soldSeason)}` : ", still holding"} —{" "}
            {signedMoney(best.pl)}.
          </p>
          <p className="ticket p-3">
            <strong className="text-[var(--loss)]">Money pit:</strong> {worst.side} bought{" "}
            {worst.name} for {money(worst.bought)} in {seasonLabel(worst.boughtSeason)}
            {worst.soldSeason ? `, sold ${seasonLabel(worst.soldSeason)}` : ", still holding"} —{" "}
            {signedMoney(worst.pl)}.
          </p>
        </div>
      )}
      <div className="ticket mt-4 p-3">
        <ValueChart game={game} />
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={props.onRematch} className="btn-hard btn-kickoff px-6 py-3 text-lg">
          Rematch — new random span
        </button>
        <button type="button" onClick={props.onExit} className="btn-hard btn-ghost px-6 py-3 text-lg">
          Back home
        </button>
      </div>
    </section>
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
        <line x1={pad} x2={w - pad} y1={y(game.budget)} y2={y(game.budget)} stroke="#9a6a00" strokeDasharray="4 4" opacity={0.7} />
        <path d={line(0)} fill="none" stroke="#c8102e" strokeWidth={3.5} strokeLinecap="round" className="chart-line" />
        <path d={line(1)} fill="none" stroke="#1d4e89" strokeWidth={3.5} strokeLinecap="round" className="chart-line" />
        {points.map((pt, i) => (
          <g key={`dots-${pt.season}`}>
            <circle cx={x(i)} cy={y(pt.net[0])} r={4} fill="#c8102e" stroke="#fff" strokeWidth={1.5} className="chart-dot" style={{ animationDelay: `${i * 140}ms` }} />
            <circle cx={x(i)} cy={y(pt.net[1])} r={4} fill="#1d4e89" stroke="#fff" strokeWidth={1.5} className="chart-dot" style={{ animationDelay: `${i * 140 + 70}ms` }} />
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
              fill={side === 0 ? "#c8102e" : "#1d4e89"}
            >
              {money(last.net[side as 0 | 1])}
            </text>
          ) : null;
        })}
      </svg>
    </figure>
  );
}

// ------------------------------------------------------------------ rules
function Rules({ onBack }: { onBack: () => void }) {
  return (
    <div className="pt-6">
      <button type="button" onClick={onBack} className="btn-hard btn-ghost px-3 py-1.5">
        ← Back
      </button>
      <h2 className="headline mt-4 text-5xl font-bold">How to play</h2>
      <div className="mt-3 max-w-2xl space-y-4 text-base leading-relaxed">
        <p>
          Adapted from GOAL's Front Three game ("We Invested £200M In Footballers Using
          ONLY Their Stats"), rebuilt for two players with five league data packs —
          Premier League, La Liga, Bundesliga, Serie A and Ligue 1 — from{" "}
          {seasonLabel(1992)} to {seasonLabel(2025)}. Toggle era packs
          (1990–95, 1995–99, 2000–10, 2010–20, 2020–26) and league packs on the home
          screen; a game draws a seven-season span from what's switched on, and a
          mixed pool can deal you a sealed card from any league left on.
        </p>
        <h3 className="headline text-3xl font-bold">Team size</h3>
        <p>
          <strong>Seven-a-side</strong> is the original: goalkeeper, two defenders, two
          midfielders, two forwards. <strong>Eleven-a-side</strong> is the test version:
          a full 4-4-2 — goalkeeper, four defenders, four midfielders, two forwards.
          Budgets scale up for the bigger team.
        </p>
        <h3 className="headline text-3xl font-bold">Classic: whole team up front</h3>
        <p>
          Take turns (snake order) drafting the whole team, then a manager. Each pick offers{" "}
          <strong>five sealed cards</strong>: his market value that season plus six
          metrics drawn from a pool of 16–25 data points for his position — goals,
          assists, xG, per-90 rates, shot conversion, clean-sheet rate, tackles and
          interceptions, value trend, career mileage and more. Every card draws a
          different subset, so each player is judged on different metrics.
          The name is revealed once you've paid. A <strong>transfer window</strong>{" "}
          opens at the start of every season after the first: sell up to two players
          (three in eleven-a-side) at that season's value less a 5% agent fee, hold
          the rest, sack the manager if you fancy, then draft sealed replacements.
          The fee and the cap are there so investing beats churning.
        </p>
        <h3 className="headline text-3xl font-bold">One a season</h3>
        <p>
          Manager first, then <strong>one position per season</strong> for seven seasons
          (two a season early on in eleven-a-side, so the XI completes in time), at that
          season's prices. Nobody's name — player or manager — is revealed until
          full time; you only see values move — manager cards show wage and trophy
          bands, player clues show age bands and never the club. Every season a{" "}
          <strong>swap window</strong> opens: swap one player (two in eleven-a-side),
          but only for a leftover sealed card from the original page you bought him
          from, priced today less the 5% fee on your sale. No fresh page of players,
          and the man you swap out sits off his page for a season. You can also sack
          the sealed manager in the window, and both sides bank a small inflation
          grant each season as prices heat up.
        </p>
        <h3 className="headline text-3xl font-bold">The extra clue</h3>
        <p>
          Once per pick turn — and once per swap turn, on a leftover — you can pay for
          one extra clue on one card, choosing the category: a{" "}
          <strong>performance</strong> stat or an <strong>identity</strong> clue. The
          price scales with the game: 1% of your starting budget, minimum £250k, so it
          bites the same in 1992 money as in 2025 money. It's gone whether you sign
          him or not. The CPU will occasionally buy one too.
        </p>
        <h3 className="headline text-3xl font-bold">The manager</h3>
        <p>
          In Classic, manager cards show club, major trophies won before the span, and
          yearly wages; in One a season they show only league, trophy band and wage band.
          Wages come out of your cash every season. When your manager wins a trophy in
          real life <strong>while he's your manager, inside the span</strong>, you bank
          a fixed bonus — a set slice of your starting budget:
        </p>
        <ul className="list-disc space-y-1 pl-6">
          {(Object.keys(TROPHY_LABEL) as (keyof typeof TROPHY_LABEL)[]).map((t) => (
            <li key={t}>
              {TROPHY_LABEL[t]}
              {t === "FA" ? " / Copa del Rey / DFB-Pokal / Coppa Italia / Coupe de France" : ""}
              {t === "L" ? " / Scudetto / Bundesliga & Ligue 1 titles" : ""}:{" "}
              <strong>{Math.round(TROPHY_BONUS[t] * 100)}% of your starting budget</strong>
            </li>
          ))}
        </ul>
        <p>
          A serial winner costs a fortune in wages but pays it back in bonuses; a cheap
          punt costs almost nothing and probably wins nothing. Wages price reputation
          across all five leagues and the size of his club, so a European winner is never
          a bargain-bin punt. You can sack your manager in any window — Classic or
          One a season — for one year's wages in compensation.
        </p>
        <h3 className="headline text-3xl font-bold">Winning</h3>
        <p>
          After season seven, your score is <strong>cash left + your team's value at the
          end</strong>. Highest total wins, and in One a season that's when the seals
          come off and you find out who you actually bought. Player trading profit/loss
          and manager profit/loss (bonuses minus wages) are broken out at full time.
        </p>
        <h3 className="headline text-3xl font-bold">Honest small print</h3>
        <ul className="list-disc space-y-1 pl-6">
          <li>Budgets scale with the era, so 1992/93 money and 2019/20 money both bite. The video's £200m from 2016 is roughly our Splash tier.</li>
          <li>Values from Oct 2004 are real Transfermarkt market values at 1 September, converted at €1 = £0.85. Before that, no market-value history exists anywhere, so prices marked <strong>est.</strong> are modelled guesstimates from that season's performance, age, and the transfer values of the day. Rough by design — it's a game.</li>
          <li>xG and xA clues exist from 2014/15 in all five leagues (Understat); shots, saves, tackles and big chances from 2006/07 in the Premier League pack. Earlier cards lean on goals, assists, clean sheets and appearances.</li>
          <li>Coverage outside England is thin in the early 90s — a few dozen recorded players per league in 1992/93 — so single-league Bundesliga, Serie A, Ligue 1 or La Liga spans start a little later than Premier League ones. Mixing leagues fills the gaps.</li>
          <li>Once a player's real valuations stop (retirement), his game value decays rather than freezing.</li>
          <li>Manager wages are priced off trophies won before the span across all five leagues, plus club size; the bonus table above is our transparent model, since the video's exact figures weren't accessible.</li>
          <li>Cash never drops below zero: if wages or compensation would overdraw you, the club covers the shortfall. Every deal also guarantees at least one affordable card.</li>
          <li>Balance is tuned with a headless test rig that plays hundreds of full games per mode with four strategies — see the Data Lab for the latest run.</li>
        </ul>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ data
function DataLab({ onBack }: { onBack: () => void }) {
  const meta = DATA.meta;
  const downloadScript = async () => {
    const mod = await import("../../scripts/build_dataset.py?raw").catch(() => null);
    const text =
      (mod as { default?: string } | null)?.default ??
      "# The dataset script lives in scripts/build_dataset.py in the project.\n";
    const url = URL.createObjectURL(new Blob([text], { type: "text/x-python" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "build_dataset.py";
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="pt-6">
      <button type="button" onClick={onBack} className="btn-hard btn-ghost px-3 py-1.5">
        ← Back
      </button>
      <h2 className="headline mt-4 text-5xl font-bold">Data Lab</h2>
      <p className="mt-2 max-w-2xl">
        The game runs on <strong>{meta.playerCount.toLocaleString("en-GB")} real
        players</strong> and <strong>{meta.poolRows.toLocaleString("en-GB")}{" "}
        player-seasons</strong> across five leagues —{" "}
        {(Object.keys(LEAGUE_TONES) as League[])
          .map((lg) => `${LEAGUE_LABEL[lg]} ${meta.poolRowsByLeague[lg]?.toLocaleString("en-GB")}`)
          .join(" · ")}{" "}
        — {seasonLabel(1992)}–{seasonLabel(2025)}, built {meta.generated} by a Python
        script you can download and re-run to extend the game.
      </p>
      <button
        type="button"
        onClick={downloadScript}
        className="btn-hard btn-sign mt-3 px-5 py-2.5"
      >
        Download build_dataset.py
      </button>

      <h3 className="headline mt-6 text-3xl font-bold">Sources</h3>
      <ul className="mt-2 list-disc space-y-1 pl-6">
        <li>
          <strong>Official Premier League API</strong> (footballapi.pulselive.com) —
          ranked player stats per season back to 1992/93: appearances, goals, assists,
          clean sheets, yellow/red cards, team wins, position, nationality, date of
          birth, squad lists for club — plus Opta-era extras from 2006/07 (shots,
          saves, tackles, interceptions, big chances created, goals conceded).
        </li>
        <li>
          <strong>salimt/football-datasets</strong> (Transfermarkt scrape) — 92k player
          profiles including retired stars, market-value history, and per-season
          competition performances. The performances table is what makes the{" "}
          <strong>La Liga, Bundesliga, Serie A and Ligue 1 packs</strong> playable:
          appearances, goals, assists, cards, minutes, clean sheets and penalty goals
          per season, back into the 1990s.
        </li>
        <li>
          <strong>dcaribou/transfermarkt-datasets</strong> (CC0) — historical market
          values, profiles, and minutes/club from appearances (2012/13 onwards, all
          five leagues; also the 2025/26 pool outside England).
        </li>
        <li>
          <strong>Understat</strong> (via the rubedawg GitHub mirror) — xG, xA, shots
          and key passes per player-season from 2014/15, all five leagues. xG simply
          doesn't exist before then.
        </li>
        <li>
          <strong>Manager trophies</strong> — curated from published champions and cup
          winners lists for all five leagues (FA Cup and EFL Cup, Copa del Rey,
          DFB-Pokal, Coppa Italia, Coupe de France), plus European trophies won by
          clubs from those leagues.
        </li>
      </ul>

      <h3 className="headline mt-6 text-3xl font-bold">Prices: real and estimated</h3>
      <ul className="mt-2 list-disc space-y-1 pl-6">
        <li>
          <strong>Oct 2004 onwards:</strong> real Transfermarkt market values, last
          valuation on or before 1 September, converted at €1 = £0.85. Values are
          tracked every year to 2026 even after a player leaves the five leagues, so
          signings can always be sold or revalued.
        </li>
        <li>
          <strong>Before Oct 2004:</strong> no market-value history exists in any
          source — Transfermarkt introduced values then. Prices marked{" "}
          <strong>est.</strong> are modelled: the player's performance percentile
          within his position, league and season, an age curve, and an era scale
          anchored to the real 2004 distribution and deflated backwards in line with
          1990s transfer fees (Shearer £3.6m record in 1992, £15m in 1996, Figo £37m
          in 2000). Where a first real value arrives within a few years, the estimate
          is part-anchored to it. Rough guesstimates, labelled as such.
        </li>
        <li>A player-season enters the draft pool at {meta.minApps}+ appearances. Each deal of five is stratified across price bands — there's always a punt and always a premium option.</li>
        <li>Each card draws six metrics from a 16–25 point pool for the position (raw stats plus derived rates: per-90s, conversion, clean-sheet %, value trend, career apps). A metric only appears when that player has the data, so xG never shows as a blank — and no two cards are judged on quite the same numbers.</li>
      </ul>

      <h3 className="headline mt-6 text-3xl font-bold">Known gaps</h3>
      <ul className="mt-2 list-disc space-y-1 pl-6">
        <li><strong>1990–92:</strong> the Premier League starts in 1992/93 and player records elsewhere before then are a handful of names, so the 1990–95 pack's data begins in 1992/93.</li>
        <li><strong>Early-90s coverage outside England</strong> is thin — a few dozen players per league in the 1992/93 pool — so single-league Bundesliga, Serie A, Ligue 1 or La Liga spans need a few seasons of runway; mixing leagues fills the gaps.</li>
        <li><strong>xG</strong> starts 2014/15; <strong>minutes</strong> are patchy before 2012/13; team wins are only recorded in the Premier League pack, so that clue only appears on English cards.</li>
        <li>Some players never join cleanly across sources; where possible they're kept with modelled values rather than dropped.</li>
      </ul>

      <h3 className="headline mt-6 text-3xl font-bold">The test rig</h3>
      <p className="mt-2 max-w-2xl">
        Balance is tuned headlessly: <strong>scripts/test_rig.ts</strong> plays full
        games through the same pure engine the app uses, 300 games per mode
        (Classic and One a season, seven- and eleven-a-side), split across single-league
        pools for all five leagues and the full five-league mix, era packs and budget tiers. Four strategies
        rotate through the fixtures: the shipped CPU, a random picker, a cheap-young
        value hunter, and a "genius" who can identify every card and see future
        values — the exploit ceiling. Latest run, 21 Dec 2026, with the Bundesliga,
        Serie A and Ligue 1 packs in the rotation alongside the Premier League and
        La Liga (1,200 games, zero soft-locks, zero negative-cash games):
      </p>
      <div className="panel mt-2 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b-2 border-[var(--border)]">
              <th className="px-3 py-2">Mode (300 games)</th>
              <th className="px-3 py-2">CPU win %</th>
              <th className="px-3 py-2">Cheap-young win %</th>
              <th className="px-3 py-2">Genius win %</th>
              <th className="px-3 py-2">Avg margin</th>
              <th className="px-3 py-2">Soft-locks</th>
            </tr>
          </thead>
          <tbody>
            {RIG_ROWS.map((row) => (
              <tr key={row.mode} className="border-b border-[var(--rule)] last:border-0">
                <td className="px-3 py-1.5 font-bold">{row.mode}</td>
                <td className="px-3 py-1.5">{row.cpu}%</td>
                <td className="px-3 py-1.5">{row.cheap}%</td>
                <td className="px-3 py-1.5">{row.genius}%</td>
                <td className="px-3 py-1.5">{row.margin}</td>
                <td className="px-3 py-1.5">{row.locks}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 max-w-2xl text-sm text-[var(--dim)]">
        The genius still wins almost everything — he is literally reading the future —
        but the fee and caps cut his Classic sales from ~16–26 a game to the capped
        maximum and shrank his margins. The CPU now beats random comfortably and
        holds its own against cheap-young instead of being farmed by it.
      </p>

      <h3 className="headline mt-6 text-3xl font-bold">Built like an app</h3>
      <ul className="mt-2 list-disc space-y-1 pl-6">
        <li><strong>Pure engine:</strong> all rules live in one dependency-free module (game.ts) — the same code the test rig drives headlessly, ready to wrap in a native shell.</li>
        <li><strong>Offline-first data:</strong> the full 1992–2026 five-league dataset ships in the bundle; no network needed mid-game.</li>
        <li><strong>Saves & history:</strong> every game autosaves, resumes where you left it, and feeds the head-to-head record.</li>
        <li><strong>Mobile-first:</strong> touch-sized targets, pass-and-play privacy handoff, reduced-motion support, printed-programme edition.</li>
      </ul>

      <h3 className="headline mt-6 text-3xl font-bold">The Long Haul — manager mode, phase 3</h3>
      <div className="mt-2 max-w-2xl space-y-3">
        <p>
          Built and playable from the home screen: take over a club in the Premier
          League, Championship, League One or League Two, or in La Liga, the
          Bundesliga, Serie A, Ligue 1, the Eredivisie or the Scottish Premiership,
          in any season from 2000/01 to 2024/25, and manage up to 25 seasons.
          All ten leagues simulate with tables, promotion and relegation in
          England, and AI clubs trading across all of them. Real players enter the game at the club they really joined,
          in the year they really joined it — Ben White at Brighton, Raphinha at
          Leeds — and retire when their recorded careers end. From the moment you
          take over, careers diverge: minutes, team quality, injuries and form move
          ratings and transfer values, so a would-be world-beater rotting in a poor
          side may never become one.
        </p>
        <ul className="list-disc space-y-1 pl-6">
          <li><strong>Squads:</strong> Premier League from the official API and performances data; Championship from the performances table (GB2), 2004/05 onwards in full. For 2000/01–2003/04 the Division One team lists come from published final tables and squads are partly reconstructed from FA Cup team records, topped up with generated squad players — labelled modelling, per the house rules of this game.</li>
          <li><strong>Ratings</strong> are a derived model, not a scouting database: market value (real from Oct 2004, modelled before) as a quality prior, adjusted for appearances and goals, with potential hinted by a player&rsquo;s real future peak. What he becomes is up to the career.</li>
          <li><strong>The world moves:</strong> other clubs buy and sell among themselves, foreign clubs poach stars and bid for yours, players refuse moves and demand exits, contracts expire, play-offs decide the third promotion spot.</li>
          <li><strong>Academy:</strong> each pre-season you pick one of three sealed prospects from scout reports; the two you pass on are scattered to other clubs and may come back to haunt you. Loans out are capped at three.</li>
          <li><strong>League One/Two, Eredivisie, Scotland:</strong> Eredivisie and Scottish squads are real from 2000/01; League One and Two records start 2004/05, so earlier seasons seed those clubs from the 2004 lists with generated squads. Foreign leagues below the top flight are not simulated — their bottom clubs rotate with next season&rsquo;s real entrants.</li>
          <li><strong>Negotiations take time:</strong> bids carry a fee, wage offer and contract length and are answered a week later; clubs counter, players refuse, transfer-listed players are cheaper to prise away, free agents sign for wages only, and renewals work the same way.</li>
          <li><strong>The English ladder, linked 100%:</strong> Premier League bottom three down; Championship top two up plus 3rd–6th play-offs, bottom three down; League One top two up plus play-offs, bottom four down; League Two top three up plus 4th–7th play-offs, bottom two out of the league. Verified in the rig over consecutive seasons at 20/24/24/24 clubs with exact movement counts.</li>
          <li><strong>Live matchday:</strong> watch your match in 15-minute phases with a minute-by-minute feed, change mentality (sit deep / balanced / all-out attack) and pressing from the touchline, and make substitutions (three before 2020, five after). Energy drains by position, age and pressing; tired players concede chances and get injured, fresh legs against jaded defenders decide late games. Fitness, form and morale bend every player's effective rating, recover between matches at different rates for starters and rested men, and weekly training intensity trades recovery against development and injury risk. Mid-match saves resume exactly where you left them.</li>
          <li><strong>Later phases:</strong> cup competitions, second tiers abroad, and scouting reports on transfer targets.</li>
          <li><strong>Playthrough audit (Dec 2026):</strong> 360 random careers across all ten leagues, two seasons each, six manager styles (spender, wheeler-dealer, youth developer, high-presser, pragmatist, chaos), exercising every action — 480 bids, 216 counter-offers, 240 free-agent offers, 466 renewals, 765 loans, 720 youth picks, 1,440 swaps, 4,619 live matches with substitutions. Zero structural issues: tables always complete, pyramid always 20/24/24/24, no soft-locks, no negative balances. Tracked stars diverged believably: Ronaldo averaged 82 rated across 309 careers (Real Madrid most common, Man Utd second), Messi 81 at Barcelona in 233 of 318, Rooney 77.5, Mbappé anywhere from 48 to 89 depending on the career he landed in. Deliberately ruining Steven Gerrard — frozen out at Liverpool for three seasons, 24 runs — cost him 5.3 rating points and two-thirds of his value versus nurturing him (72.5 and £5.3m against 77.8 and £15.3m). Yes, you can ruin a great player.</li>
          <li><strong>What the playthrough changed:</strong> money was ballooning (+£40–50m over two seasons for most styles) so weekly income and prize money were trimmed; mentality and pressing only affected live matches, so they now shape quick-sim results and leg drain too; transfer values are soft-capped (Mbappé averaged £167m); frozen-out players now lose morale and eventually demand a move. Duel modes were re-run 200 games per configuration (800 total): zero soft-locks, zero negative cash; cheap-and-young remains the strongest simple strategy and manager wages still run at a loss for everyone but the genius — both worth a future balance pass.</li>
          <li><strong>Suggested next improvements:</strong> cup competitions for fixture congestion and rotation pressure; a proper wage bill / financial fair play pressure so the trimmed money still bites; board sackings are rare (12 in 360 careers) and could be firmer; scouting reports to make transfer targets less of a ratings list; and player-of-the-match / season awards to give form a face.</li>
        </ul>
      </div>

      <h3 className="headline mt-6 text-3xl font-bold">Pool size by season</h3>
      <div className="panel mt-2 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b-2 border-[var(--border)]">
              <th className="px-3 py-2">Season</th>
              {(Object.keys(LEAGUE_TONES) as League[]).map((lg) => (
                <th key={lg} className="px-3 py-2">{LEAGUE_LABEL[lg]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {meta.seasons.map((season) => (
              <tr key={season} className="border-b border-[var(--rule)] last:border-0">
                <td className="px-3 py-1.5 font-bold">{seasonLabel(season)}</td>
                {(Object.keys(LEAGUE_TONES) as League[]).map((lg) => (
                  <td key={lg} className="px-3 py-1.5">
                    {meta.coverage[lg]?.[String(season)]?.pool ?? "—"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
