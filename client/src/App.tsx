import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { AchievementToaster } from "./AchievementToaster";
import { SoundToggle } from "./SoundToggle";
import { play, setMusic } from "./sound";
import { SaveHealthBanner } from "./SaveHealth";
import { ScreenSkeleton } from "./Art";
import { ART } from "./art";
import { IntroMontage, introSeen } from "./IntroMontage";
import { COVER_MS, ModeTransition, REVEAL_MS, type TransitionPhase } from "./ModeTransition";
import { TAGLINE, seasonLabel } from "./lib";
import { BrandLogo } from "./BrandLogo";
import { TICKER_LEAGUES, tickerLogoUrl } from "./leagueTicker";
import { ErrorScreen, takeRetryView } from "./ErrorScreen";
import { saveForOffline, useOfflineStatus } from "./offline";
import { DAILY_MODES, DAILY_MODE_LABEL, dailyShareText, dailyStats, loadRecord, todayIso, type DailyMode } from "./daily";

// Every heavy screen is its own chunk. The hub imports no engine and no dataset.
const loaders = {
  duel: () => import("./Duel"),
  cup: () => import("./DraftCup"),
  career: () => import("./Manager"),
  trophies: () => import("./AchievementsScreen"),
  guess: () => import("./GuessWho"),
  info: () => import("./Info"),
  photos: () => import("./PlayerFaces"),
  credits: () => import("./PhotoCredits"),
};
const Duel = lazy(() => loaders.duel().then((m) => ({ default: m.DuelMode })));
const DraftCup = lazy(() => loaders.cup().then((m) => ({ default: m.DraftCupMode })));
const Manager = lazy(() => loaders.career().then((m) => ({ default: m.ManagerMode })));
const Trophies = lazy(() => loaders.trophies().then((m) => ({ default: m.AchievementsScreen })));
const GuessWho = lazy(() => loaders.guess().then((m) => ({ default: m.GuessWhoMode })));
const Info = lazy(loaders.info);
const PlayerFaces = lazy(() => loaders.photos().then((m) => ({ default: m.PlayerFaces })));
const PhotoCredits = lazy(() => loaders.credits().then((m) => ({ default: m.PhotoCredits })));

type View = "hub" | "duel" | "draftcup" | "guesswho" | "manager" | "achievements" | "rules" | "data" | "photos" | "credits";

const ACCENT: Record<View, string> = {
  hub: "#19c37d",
  duel: "#ff3d57",
  draftcup: "#19c37d",
  guesswho: "#f0b429",
  manager: "#3d7cff",
  achievements: "#f5c542",
  rules: "#9aabc4",
  data: "#9aabc4",
  photos: "#9aabc4",
  credits: "#9aabc4",
};

const VIEWS = Object.keys(ACCENT) as View[];

const VIEW_LOAD: Partial<Record<View, () => Promise<unknown>>> = {
  duel: loaders.duel,
  draftcup: loaders.cup,
  guesswho: loaders.guess,
  manager: loaders.career,
  achievements: loaders.trophies,
  rules: loaders.info,
  data: loaders.info,
  photos: loaders.photos,
  credits: loaders.credits,
};

const wait = (ms: number) => new Promise<void>((resolve) => { window.setTimeout(resolve, ms); });
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function App() {
  // A shared Draft Cup link (#cup=...) opens the cup screen straight away.
  const deepCup = location.hash.startsWith("#cup=");
  const deepPhotos = new URLSearchParams(location.search).has("photos");
  const deepCredits = new URLSearchParams(location.search).has("credits");
  const [view, setView] = useState<View>(() => (deepCup ? "draftcup" : deepCredits ? "credits" : deepPhotos ? "photos" : takeRetryView(VIEWS) ?? "hub"));
  const [duelResume, setDuelResume] = useState<number | null>(null);
  const [careerResume, setCareerResume] = useState<number | null>(null);
  const [cupResume, setCupResume] = useState(false);
  const [intro, setIntro] = useState(() => !deepCup && !deepPhotos && !deepCredits && !introSeen());
  const [phase, setPhase] = useState<TransitionPhase>("idle");
  const [accent, setAccent] = useState(ACCENT.hub);
  const viewRef = useRef(view);
  const busyRef = useRef(false);
  const queuedRef = useRef<View | null>(null);
  const runRef = useRef<(next: View, hist: "push" | "replace" | "none") => Promise<void>>(async () => {});

  runRef.current = async (next, hist) => {
    if (busyRef.current) {
      queuedRef.current = next;
      // Extra taps rewrite the in-flight destination instead of stacking history.
      if (hist === "push" || hist === "replace") history.replaceState({ v: next }, "");
      return;
    }
    if (next === viewRef.current) {
      if (hist === "push") history.pushState({ v: next }, "");
      return;
    }
    busyRef.current = true;
    if (hist === "push") history.pushState({ v: next }, "");
    else if (hist === "replace") history.replaceState({ v: next }, "");
    setAccent(ACCENT[next]);
    const skipMotion = reducedMotion();
    if (!skipMotion) {
      setPhase("cover");
      await wait(COVER_MS);
    }
    try { await VIEW_LOAD[next]?.(); } catch { /* the screen itself reports a failed chunk */ }
    viewRef.current = next;
    setView(next);
    window.scrollTo({ top: 0 });
    if (!skipMotion) {
      // Keep the wipe shut until the lazy screen has replaced its skeleton.
      const start = performance.now();
      while (performance.now() - start < 2500) {
        await wait(16);
        if (!document.querySelector("#root main .sk-ball")) break;
      }
      await wait(32);
      setPhase("reveal");
      await wait(REVEAL_MS);
      setPhase("idle");
    }
    busyRef.current = false;
    const queued = queuedRef.current;
    queuedRef.current = null;
    if (queued && queued !== viewRef.current) await runRef.current(queued, "none");
  };

  // Music plays from the first tap: up front on the hub, quieter in the modes, never over the intro.
  useEffect(() => { setMusic(intro ? null : view === "hub" ? "hub" : "mode"); }, [intro, view]);

  // Once the hub is up and the intro is out of the way, quietly save the
  // rest of the game so every mode opens without a connection.
  useEffect(() => {
    if (intro) return;
    const t = window.setTimeout(() => { void saveForOffline(); }, 2500);
    return () => window.clearTimeout(t);
  }, [intro]);

  // Browser/Android back returns to the hub instead of leaving the game.
  useEffect(() => {
    const onPop = () => {
      const next = (history.state?.v as View | undefined) ?? "hub";
      void runRef.current(next, "none");
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const go = useCallback((v: View) => {
    void runRef.current(v, busyRef.current ? "replace" : "push");
  }, []);
  const back = useCallback(() => {
    if (history.state?.v) history.back();
    else void runRef.current("hub", "none");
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
          <DraftCup onBack={back} autoResume={cupResume} onCredits={() => go("credits")} />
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
        <Suspense fallback={fallback("Opening the briefing")}>
          <Info page={view} onBack={back} onCredits={() => go("credits")} />
        </Suspense>
      );
      break;
    case "photos":
      body = (
        <Suspense fallback={fallback("Loading player faces")}>
          <PlayerFaces onBack={back} />
        </Suspense>
      );
      break;
    case "credits":
      body = (
        <Suspense fallback={fallback("Opening photo credits")}>
          <PhotoCredits onBack={back} />
        </Suspense>
      );
      break;
    default:
      body = (
        <Hub
          introReady={!intro}
          onReplay={() => setIntro(true)}
          onDuel={(id) => { setDuelResume(id ?? null); go("duel"); }}
          onCup={(resume) => { setCupResume(!!resume); go("draftcup"); }}
          onGuess={() => go("guesswho")}
          onCareer={(id) => { setCareerResume(id ?? null); go("manager"); }}
          onTrophies={() => go("achievements")}
          onRules={() => go("rules")}
          onData={() => go("data")}
          onPhotos={() => go("photos")}
          onCredits={() => go("credits")}
        />
      );
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      {intro && <IntroMontage onDone={() => setIntro(false)} />}
      <SaveHealthBanner />
      <ModeTransition phase={phase} accent={accent}>
        <main className={view === "hub" ? "hub-shell" : "mx-auto w-full max-w-3xl px-4 pb-16 sm:px-6"}>
          <ErrorScreen key={view} view={view} onHub={back}>{body}</ErrorScreen>
        </main>
      </ModeTransition>
      <AchievementToaster />
    </div>
  );
}

/** Peek at a saved in-progress Draft Cup without loading the cup engine. */
function savedDraftCup(): { title: string; detail: string; at: number } | null {
  try {
    const raw = localStorage.getItem("tm-draftcup-v1");
    if (!raw) return null;
    const s = JSON.parse(raw) as { v?: number; phase?: string; slotIdx?: number; savedAt?: number; cfg?: { size?: number } };
    if (!s || s.v !== 1 || !s.cfg || (s.phase !== "draft" && s.phase !== "bracket")) return null;
    const title = s.phase === "draft" ? `Drafting ${s.slotIdx ?? 0} of 11` : "Knockout rounds";
    const detail = s.cfg.size ? `${s.cfg.size}-team cup` : "Saved cup";
    return { title, detail, at: typeof s.savedAt === "number" ? s.savedAt : 0 };
  } catch { return null; }
}

// ------------------------------------------------------------------ hub
function Hub(props: {
  introReady: boolean;
  onReplay: () => void;
  onDuel: (resumeId?: number) => void;
  onCup: (resume?: boolean) => void;
  onGuess: () => void;
  onCareer: (id?: number) => void;
  onTrophies: () => void;
  onRules: () => void;
  onData: () => void;
  onPhotos: () => void;
  onCredits: () => void;
}) {
  const matches = useQuery({ queryKey: ["matches"], queryFn: () => api.listMatches({ limit: 50 }) });
  const careers = useQuery({ queryKey: ["careers"], queryFn: () => api.listCareers({ limit: 5 }) });
  const savedCup = useMemo(savedDraftCup, []);

  const cont = useMemo(() => {
    const stamp = (v: string | number) => (typeof v === "number" ? v : Date.parse(v) || 0);
    const m = matches.data?.matches.find((x) => x.status === "playing");
    const c = careers.data?.careers[0];
    const picks: { kind: "duel" | "career" | "cup"; id?: number; title: string; detail: string; label: string; at: number }[] = [];
    if (m) {
      const detail = `${seasonLabel(m.spanStart)} span · ${m.mode === "progressive" ? "One a season" : "Classic"} · ${m.teamSize === 11 ? "11" : "7"}-a-side`;
      picks.push({ kind: "duel", id: m.id, title: `${m.player1} v ${m.player2}`, detail, label: "Sealed-card duel", at: stamp(m.updatedAt) });
    }
    if (c) {
      picks.push({ kind: "career", id: c.id, title: `${c.managerName} at ${c.club}`, detail: `Season ${seasonLabel(c.season)}`, label: "The Long Haul", at: stamp(c.updatedAt) });
    }
    if (savedCup) picks.push({ ...savedCup, kind: "cup", label: "Draft Cup", at: savedCup.at });
    picks.sort((a, b) => b.at - a.at);
    return picks[0] ?? null;
  }, [matches.data, careers.data, savedCup]);

  const offline = useOfflineStatus();
  const warm = (k: keyof typeof loaders) => () => { loaders[k]().catch(() => { /* the mode itself reports it */ }); };

  return (
    <div className={`hub ${props.introReady ? "hub-ready" : ""}`}>
      <header className="hb-top">
        <span className="hb-wordmark">
          <BrandLogo variant="bar" />
          <span className="sr-only">Tight Margins</span>
        </span>
        <div className="hb-top-actions">
          <button type="button" className="hb-replay" onClick={props.onReplay}>Replay intro</button>
          <SoundToggle />
        </div>
      </header>

      <section className="hb-hero" aria-label="Tight Margins" style={{ backgroundImage: `url(${ART.hero})` }}>
        <div className="hb-hero-scrim" />
        <div className="hb-hero-copy">
          <p className="hb-hero-kicker">Football simulation</p>
          <h1 className="hb-title">
            <BrandLogo variant="hero" />
            <span className="sr-only">Tight Margins</span>
          </h1>
          <p className="headline hb-tag">{TAGLINE}</p>
        </div>
      </section>

      <div className="hb-ticker" role="region" aria-label="Leagues">
        <div className="hb-ticker-track">
          {[0, 1].map((copy) => (
            <div key={copy} className="hb-ticker-set" aria-hidden={copy === 1}>
              {TICKER_LEAGUES.map((lg) => (
                <span key={lg.code} className="hb-ticker-item">
                  <img
                    className={`hb-ticker-logo${lg.plate ? " hb-ticker-logo-plate" : ""}`}
                    src={tickerLogoUrl(lg.file)}
                    alt={copy === 0 ? lg.name : ""}
                    width={lg.w}
                    height={24}
                    loading="eager"
                    decoding="async"
                    draggable={false}
                  />
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      <DailyStrip onDuel={() => props.onDuel()} onCup={() => props.onCup()} onGuess={props.onGuess} warm={warm} />

      {cont && (
        <button
          type="button"
          className="hb-continue rise-in"
          onClick={() => {
            play("tap");
            if (cont.kind === "duel") props.onDuel(cont.id);
            else if (cont.kind === "career") props.onCareer(cont.id);
            else props.onCup(true);
          }}
          onPointerEnter={warm(cont.kind === "duel" ? "duel" : cont.kind === "career" ? "career" : "cup")}
        >
          <span className="hb-continue-main">
            <span className="hb-kicker">CONTINUE · {cont.label.toUpperCase()}</span>
            <span className="headline hb-continue-title">{cont.title}</span>
            <span className="hb-continue-detail">{cont.detail}</span>
          </span>
          <span className="hb-continue-go" aria-hidden>Resume<br />→</span>
        </button>
      )}

      <h2 className="hb-section">Choose your game</h2>
      <div className="hb-cards">
        <ModeCard
          tone="red" no="01" tag="2 PLAYERS · VS CPU" title="Tight Margins"
          body="The sealed-card duel. Five cards, one price, no name. Out-invest your rival over seven seasons."
          art={ART.duel} onClick={() => props.onDuel()} onWarm={warm("duel")}
        />
        <ModeCard
          tone="green" no="02" tag="NEW" isNew title="Draft Cup"
          body="Draft a side from any era, then fight a knockout cup against AI of every difficulty."
          art={ART.draftcup} onClick={() => props.onCup()} onWarm={warm("cup")}
        />
        <ModeCard
          tone="mustard" no="03" tag="NEW · QUIZ" isNew title="Who Am I?"
          body="Name the mystery player from the clues. Fewer clues, more points. Daily puzzle and two-player mode."
          art={ART.guesswho} onClick={props.onGuess} onWarm={warm("guess")}
        />
        <ModeCard
          tone="navy" no="04" tag="SOLO · 25 SEASONS" title="The Long Haul"
          body="Take over a real club and manage it for up to 25 seasons. Transfers, youth, the board."
          art={ART.longhaul} onClick={() => props.onCareer()} onWarm={warm("career")}
        />
        <ModeCard
          tone="gold" cta="Open" no="05" tag="YOUR CABINET" title="Achievements"
          body="Badges and boosts earned across every mode. See what is locked and how to get it."
          art={ART.achievements} onClick={props.onTrophies} onWarm={warm("trophies")}
        />
      </div>

      <div className="hb-foot">
        <button type="button" className="btn-hard btn-ghost px-4 py-2" onClick={props.onRules} onPointerEnter={warm("info")}>How to play</button>
        <button type="button" className="btn-hard btn-ghost px-4 py-2" onClick={props.onData} onPointerEnter={warm("info")}>Data Lab</button>
        <button type="button" className="btn-hard btn-ghost px-4 py-2" onClick={props.onPhotos}>Player faces</button>
      </div>
      <p className="hb-credits">
        <button type="button" className="hb-credits-link" onClick={props.onData} onPointerEnter={warm("info")}>
          Credits &amp; data
        </button>
        <button type="button" className="hb-credits-link" onClick={props.onCredits} onPointerEnter={warm("credits")}>
          Photo credits
        </button>
        <span>Player records, sources, and season coverage.</span>
      </p>
      <p className="hb-fine">{offline} Games and careers autosave on this device.</p>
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
              <span className={`hb-daily-pip${!r ? "" : r.won === true ? " won" : r.won === false ? " lost" : " draw"}`} aria-hidden />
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
  tone: "red" | "green" | "navy" | "mustard" | "gold";
  no: string;
  tag: string;
  isNew?: boolean;
  cta?: string;
  title: string;
  body: string;
  art: string;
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
      <img className="hb-card-photo" src={props.art} alt="" aria-hidden />
      <span className="hb-card-sheen" aria-hidden />
      <span className="hb-card-body">
        <span className="hb-card-top">
          <span className="hb-no">{props.no}</span>
          <span className={`hb-pill ${props.isNew ? "hb-pill-new" : ""}`}>{props.tag}</span>
        </span>
        <span className="headline hb-card-title">{props.title}</span>
        <span className="hb-card-text">{props.body}</span>
        <span className="hb-card-go">{props.cta ?? "Play"} →</span>
      </span>
    </button>
  );
}
