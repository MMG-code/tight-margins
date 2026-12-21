import { lazy, Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { AchievementToaster } from "./AchievementToaster";
import { SoundToggle } from "./SoundToggle";
import { play } from "./sound";
import { MysteryArt } from "./GuessArt";
import { BoardArt, HeroScene, MedalArt, ScreenSkeleton, TicketsArt, TrophyArt } from "./Art";
import { HEADLINE, LEAGUE_NAME, LEAGUE_SHORT, LEAGUE_TONES, seasonLabel } from "./lib";
import { DAILY_MODES, DAILY_MODE_LABEL, dailyShareText, dailyStats, loadRecord, todayIso, type DailyMode } from "./daily";

// Every heavy screen is its own chunk. The hub imports no engine and no dataset.
const loaders = {
  duel: () => import("./Duel"),
  cup: () => import("./DraftCup"),
  career: () => import("./Manager"),
  trophies: () => import("./AchievementsScreen"),
  guess: () => import("./GuessWho"),
  info: () => import("./Info"),
};
const Duel = lazy(() => loaders.duel().then((m) => ({ default: m.DuelMode })));
const DraftCup = lazy(() => loaders.cup().then((m) => ({ default: m.DraftCupMode })));
const Manager = lazy(() => loaders.career().then((m) => ({ default: m.ManagerMode })));
const Trophies = lazy(() => loaders.trophies().then((m) => ({ default: m.AchievementsScreen })));
const GuessWho = lazy(() => loaders.guess().then((m) => ({ default: m.GuessWhoMode })));
const Info = lazy(loaders.info);

type View = "hub" | "duel" | "draftcup" | "guesswho" | "manager" | "achievements" | "rules" | "data";

export function App() {
  // A shared Draft Cup link (#cup=...) opens the cup screen straight away.
  const [view, setView] = useState<View>(() => (location.hash.startsWith("#cup=") ? "draftcup" : "hub"));
  const [duelResume, setDuelResume] = useState<number | null>(null);
  const [careerResume, setCareerResume] = useState<number | null>(null);

  // Browser/Android back returns to the hub instead of leaving the game.
  useEffect(() => {
    const onPop = () => setView((history.state?.v as View | undefined) ?? "hub");
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const go = useCallback((v: View) => {
    history.pushState({ v }, "");
    setView(v);
    window.scrollTo({ top: 0 });
  }, []);
  const back = useCallback(() => {
    if (history.state?.v) history.back();
    else setView("hub");
  }, []);

  const fallback = (label: string) => <ScreenSkeleton label={label} />;
  let body: ReactNode;
  switch (view) {
    case "duel":
      body = (
        <Suspense fallback={fallback("Shuffling the sealed cards")}>
          <Duel onBack={back} resumeId={duelResume} />
        </Suspense>
      );
      break;
    case "draftcup":
      body = (
        <Suspense fallback={fallback("Laying the cup draw")}>
          <DraftCup onBack={back} />
        </Suspense>
      );
      break;
    case "guesswho":
      body = (
        <Suspense fallback={fallback("Hiding the name tags")}>
          <GuessWho onBack={back} />
        </Suspense>
      );
      break;
    case "manager":
      body = (
        <Suspense fallback={fallback("Opening the manager's office")}>
          <Manager onBack={back} autoResumeId={careerResume} />
        </Suspense>
      );
      break;
    case "achievements":
      body = (
        <Suspense fallback={fallback("Polishing the trophy cabinet")}>
          <Trophies onBack={back} />
        </Suspense>
      );
      break;
    case "rules":
    case "data":
      body = (
        <Suspense fallback={fallback("Opening the programme")}>
          <Info page={view} onBack={back} />
        </Suspense>
      );
      break;
    default:
      body = (
        <Hub
          onDuel={(id) => { setDuelResume(id ?? null); go("duel"); }}
          onCup={() => go("draftcup")}
          onGuess={() => go("guesswho")}
          onCareer={(id) => { setCareerResume(id ?? null); go("manager"); }}
          onTrophies={() => go("achievements")}
          onRules={() => go("rules")}
          onData={() => go("data")}
        />
      );
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <main className="mx-auto w-full max-w-3xl px-4 pb-16 sm:px-6">{body}</main>
      <AchievementToaster />
    </div>
  );
}

// ------------------------------------------------------------------ hub
function Hub(props: {
  onDuel: (resumeId?: number) => void;
  onCup: () => void;
  onGuess: () => void;
  onCareer: (id?: number) => void;
  onTrophies: () => void;
  onRules: () => void;
  onData: () => void;
}) {
  const matches = useQuery({ queryKey: ["matches"], queryFn: () => api.listMatches({ limit: 50 }) });
  const careers = useQuery({ queryKey: ["careers"], queryFn: () => api.listCareers({ limit: 5 }) });

  const cont = useMemo(() => {
    const m = matches.data?.matches.find((x) => x.status === "playing");
    const c = careers.data?.careers[0];
    if (m && (!c || m.updatedAt >= c.updatedAt)) {
      const detail = `${seasonLabel(m.spanStart)} span · ${m.mode === "progressive" ? "One a season" : "Classic"} · ${m.teamSize === 11 ? "11" : "7"}-a-side`;
      return { kind: "duel" as const, id: m.id, title: `${m.player1} v ${m.player2}`, detail, label: "Sealed-card duel" };
    }
    if (c) {
      return { kind: "career" as const, id: c.id, title: `${c.managerName} at ${c.club}`, detail: `Season ${seasonLabel(c.season)}`, label: "The Long Haul" };
    }
    return null;
  }, [matches.data, careers.data]);

  const warm = (k: keyof typeof loaders) => () => { void loaders[k](); };

  return (
    <div className="hub">
      <header className="hb-top">
        <span className="hb-wordmark">
          <i aria-hidden /> Tight Margins
        </span>
        <SoundToggle />
      </header>

      <section className="hb-hero" aria-label="Tight Margins">
        <div className="hb-hero-meta">
          <span>OFFICIAL PROGRAMME</span>
          <span>EST. 1992/93</span>
        </div>
        <div className="masthead-rule mx-4" aria-hidden />
        <div className="hb-hero-copy">
          <h1 className="headline hb-title">
            Tight
            <br />
            Margins<span className="text-[var(--mustard)]">.</span>
          </h1>
          <p className="headline hb-tag">
            Buy low. Sell high. <em>Don&rsquo;t blink.</em>
          </p>
        </div>
        <HeroScene />
        <div className="hb-stats">
          <span><b>{HEADLINE.players.toLocaleString("en-GB")}</b> real players</span>
          <span><b>{HEADLINE.rows.toLocaleString("en-GB")}</b> player-seasons</span>
          <span><b>1992/93</b> to <b>2025/26</b></span>
        </div>
        <div className="hb-leagues" aria-hidden>
          {Object.keys(LEAGUE_TONES).slice(0, 5).map((lg) => (
            <span key={lg} style={{ background: LEAGUE_TONES[lg] }}>{LEAGUE_NAME[lg]?.toUpperCase()}</span>
          ))}
        </div>
        <div className="hb-leagues hb-more" aria-hidden>
          {Object.keys(LEAGUE_SHORT).map((lg) => (
            <span key={lg} style={{ background: LEAGUE_TONES[lg] }}>{LEAGUE_SHORT[lg]?.toUpperCase()}</span>
          ))}
        </div>
      </section>

      {cont && (
        <button
          type="button"
          className="hb-continue rise-in"
          onClick={() => { play("tap"); cont.kind === "duel" ? props.onDuel(cont.id) : props.onCareer(cont.id); }}
          onPointerEnter={warm(cont.kind === "duel" ? "duel" : "career")}
        >
          <span className="hb-continue-main">
            <span className="hb-kicker">CONTINUE · {cont.label.toUpperCase()}</span>
            <span className="headline hb-continue-title">{cont.title}</span>
            <span className="hb-continue-detail">{cont.detail}</span>
          </span>
          <span className="hb-continue-go" aria-hidden>Resume<br />→</span>
        </button>
      )}

      <DailyStrip onDuel={() => props.onDuel()} onCup={props.onCup} onGuess={props.onGuess} warm={warm} />

      <h2 className="hb-section">Choose your game</h2>
      <div className="hb-cards">
        <ModeCard
          tone="red" no="01" tag="2 PLAYERS · VS CPU" title="Tight Margins"
          body="The sealed-card duel. Five cards, one price, no name. Out-invest your rival over seven seasons."
          art={<TicketsArt />} onClick={() => props.onDuel()} onWarm={warm("duel")}
        />
        <ModeCard
          tone="green" no="02" tag="NEW" isNew title="Draft Cup"
          body="Draft a side from any era, then fight a knockout cup against AI of every difficulty."
          art={<TrophyArt />} onClick={props.onCup} onWarm={warm("cup")}
        />
        <ModeCard
          tone="red" no="03" tag="NEW · QUIZ" isNew title="Who Am I?"
          body="Name the mystery player from the clues. Fewer clues, more points. Daily puzzle and two-player mode."
          art={<MysteryArt />} onClick={props.onGuess} onWarm={warm("guess")}
        />
        <ModeCard
          tone="navy" no="04" tag="SOLO · 25 SEASONS" title="The Long Haul"
          body="Take over a real club and manage it for up to 25 seasons. Transfers, youth, the board."
          art={<BoardArt />} onClick={() => props.onCareer()} onWarm={warm("career")}
        />
        <ModeCard
          tone="mustard" cta="Open" no="05" tag="YOUR CABINET" title="Achievements"
          body="Badges and boosts earned across every mode. See what is locked and how to get it."
          art={<MedalArt />} onClick={props.onTrophies} onWarm={warm("trophies")}
        />
      </div>

      <div className="hb-foot">
        <button type="button" className="btn-hard btn-ghost px-4 py-2" onClick={props.onRules} onPointerEnter={warm("info")}>How to play</button>
        <button type="button" className="btn-hard btn-ghost px-4 py-2" onClick={props.onData} onPointerEnter={warm("info")}>Data Lab</button>
      </div>
      <p className="hb-fine">Works offline. Games and careers autosave on this device.</p>
    </div>
  );
}

/**
 * Today's three dailies at a glance: same seeded duel/cup/mystery player
 * for everyone, local streak, spoiler-free combined share card. Data comes
 * from daily.ts only (no engine chunk); the look reuses hub ticket styling
 * and is Gamer's to restyle/animate.
 */
function DailyStrip(props: { onDuel: () => void; onCup: () => void; onGuess: () => void; warm: (k: "duel" | "cup" | "guess") => () => void }) {
  const today = todayIso();
  const rec = useMemo(loadRecord, []);
  const stats = dailyStats(rec, today);
  const day = rec.days[today] ?? {};
  const [copied, setCopied] = useState(false);
  const go: Record<DailyMode, () => void> = { duel: props.onDuel, cup: props.onCup, guess: props.onGuess };
  const anyDone = DAILY_MODES.some((m) => day[m]);
  return (
    <section aria-label="Today's daily challenge" style={{ margin: "14px 0 4px" }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
        <h2 className="hb-section" style={{ margin: 0 }}>Daily challenge</h2>
        <span style={{ fontSize: 13, opacity: 0.75 }}>
          {today}{stats.streak > 0 ? ` · ${stats.streak}-day streak` : ""}{stats.bestStreak > stats.streak ? ` · best ${stats.bestStreak}` : ""}
        </span>
      </div>
      <p style={{ margin: "4px 0 10px", fontSize: 14 }}>
        Same cards, same cup, same mystery player for everyone today. Your first result in each counts.
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 8 }}>
        {DAILY_MODES.map((m) => {
          const r = day[m];
          return (
            <button key={m} type="button" className="ticket" onClick={() => { play("tap"); go[m](); }}
              onPointerEnter={props.warm(m === "duel" ? "duel" : m === "cup" ? "cup" : "guess")}
              aria-label={r ? `${DAILY_MODE_LABEL[m]} done today: ${r.label}. Play again` : `Play ${DAILY_MODE_LABEL[m]}`}
              style={{ textAlign: "left", padding: "10px 12px" }}>
              <span aria-hidden>{!r ? "⬜" : r.won === true ? "🟩" : r.won === false ? "🟥" : "🟨"}</span>{" "}
              <b className="headline" style={{ fontSize: 16 }}>{DAILY_MODE_LABEL[m]}</b>
              <span style={{ display: "block", fontSize: 13, marginTop: 2 }}>{r ? r.label : "Not played yet"}</span>
            </button>
          );
        })}
      </div>
      {anyDone && (
        <button type="button" className="btn-hard btn-navy" style={{ marginTop: 10, padding: "8px 16px" }}
          aria-label="Copy today's combined daily share card"
          onClick={async () => {
            try { await navigator.clipboard.writeText(dailyShareText(today, rec)); setCopied(true); play("sign"); }
            catch { setCopied(false); play("error"); }
          }}>
          {copied ? "Copied" : "Copy today's share card"}
        </button>
      )}
    </section>
  );
}

function ModeCard(props: {
  tone: "red" | "green" | "navy" | "mustard";
  no: string;
  tag: string;
  isNew?: boolean;
  cta?: string;
  title: string;
  body: string;
  art: ReactNode;
  onClick: () => void;
  onWarm: () => void;
}) {
  return (
    <button
      type="button"
      className={`hb-card hb-${props.tone}`}
      onClick={() => { play("tap"); props.onClick(); }}
      onPointerEnter={props.onWarm}
      onTouchStart={props.onWarm}
    >
      <span className="hb-card-body">
        <span className="hb-card-top">
          <span className="hb-no">{props.no}</span>
          <span className={`hb-pill ${props.isNew ? "hb-pill-new" : ""}`}>{props.tag}</span>
        </span>
        <span className="headline hb-card-title">{props.title}</span>
        <span className="hb-card-text">{props.body}</span>
        <span className="hb-card-go">{props.cta ?? "Play"} &rarr;</span>
      </span>
      <span className="hb-card-art" aria-hidden>{props.art}</span>
    </button>
  );
}
