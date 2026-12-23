// Live match screen for The Long Haul: cinematic stadium art, scoreboard, pitch,
// feed and the sticky dock.
import { useEffect, useMemo, useRef, useState } from "react";
import * as M from "./career";
import { ClubBadge, clubStyle } from "./Badge";
import { LeagueBadge } from "./Crest";
import { commentaryEnabled, crowdEnabled, holdMusic, play, readyLines, say, setCommentaryEnabled, setCrowd, setCrowdEnabled, startCrowd, stopCrowd } from "./sound";
import { MATCH_LINES, callFor } from "./commentary";
import { ART } from "./art";
import type { Career, LiveEvent, LiveMatch, Mentality, MPlayer, Pos, Pressing } from "./career";
import { START, ballAt, balanceOf, hashStr, nextPlay, place, rng, shapeOf, shotTarget } from "./matchmotion";
import type { PlayState, Script, Side, Spot } from "./matchmotion";
import "./match.css";

type Act = (fn: (c: Career) => string | void) => void;
const POS_LABEL: Record<Pos, string> = { G: "GK", D: "DEF", M: "MID", F: "FWD" };
const INK = "#d7e2f2";
const surname = (n: string) => n.split(" ").slice(-1)[0] ?? n;
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

/* ---------- attendance + crowd volume ---------- */

/** Stable per club, season and matchweek: league prestige sets the
 * ground size, the club's name sets how big its ground is within that. */
export function attendanceFor(club: string, league: M.LeagueId, season: number, week: number): number {
  const tier = M.LEAGUE_TIER[league] ?? 3;
  const base = 6000 * Math.exp((tier - 2) * 0.62);
  const size = 0.72 + (hash(club) % 1000) / 1000 * 0.62;
  const night = 0.97 + (hash(`${club}${season}${week}`) % 1000) / 1000 * 0.06;
  return Math.round(base * size * night);
}
const fmtNum = (n: number) => n.toLocaleString("en-GB");

/** Noise level 0..100: goals and chances in the last quarter hour lift it. */
export function crowdVolume(lm: LiveMatch): number {
  let v = 34 + 5 * (lm.hg + lm.ag);
  for (const e of lm.events) {
    if (e.minute <= lm.minute - 16) continue;
    v += e.kind === "goal" ? 14 : e.kind === "chance" ? 7 : e.kind === "injury" ? 4 : 0;
  }
  if (lm.minute === 0) v = 70;
  return Math.max(8, Math.min(98, v));
}
const volLabel = (v: number) => v < 28 ? "Hushed" : v < 48 ? "Murmuring" : v < 70 ? "Buzzing" : "Roaring";

export function lastGoalMinute(lm: LiveMatch): number {
  return lm.scorers.reduce((m, s) => Math.max(m, s.minute), 0);
}

/** Turns the crowd murmur on or off without touching the other sounds. */
function CrowdSwitch() {
  const [on, setOn] = useState(crowdEnabled());
  return (
    <button type="button" className="ms-crowdsw" aria-pressed={on} aria-label={on ? "Turn crowd sound off" : "Turn crowd sound on"}
      onClick={() => { const n = !on; setOn(n); setCrowdEnabled(n); }}>
      Crowd sound {on ? "on" : "off"}
    </button>
  );
}

function VoiceSwitch() {
  const [on, setOn] = useState(commentaryEnabled());
  return (
    <button type="button" className="ms-crowdsw" aria-pressed={on} aria-label={on ? "Turn commentary off" : "Turn commentary on"}
      onClick={() => { const n = !on; setOn(n); setCommentaryEnabled(n); }}>
      Commentary {on ? "on" : "off"}
    </button>
  );
}

/* ---------- stadium scene ---------- */

export interface SceneEv { key: number; kind: "goal" | "roar"; side: "home" | "away" | "all"; user?: boolean; scorer?: string }

export function StadiumScene(props: {
  home: string; away: string; attendance: number; volume: number;
  ev: SceneEv | null; quiet: boolean; ribbon?: { text: string; sub?: string; tone: "good" | "bad" | "neutral" } | null;
  art?: string; compact?: boolean;
}) {
  const art = props.art ?? ART.hero;
  const pulse = props.ev ? ` ev-${props.ev.kind}-${props.ev.side}` : "";
  return (
    <div className={`ms-stage${pulse}${props.quiet && !props.ev ? " quiet" : ""}${props.compact ? " compact" : ""}`}>
      <div className="ms-photo" role="img" aria-label={`${props.home} ground, ${fmtNum(props.attendance)} in attendance`}>
        <img src={art} alt="" className="ms-photo-img" />
        <div className="ms-photo-scrim" />
      </div>
      {props.ribbon && (
        <div key={props.ribbon.text} className={`ms-ribbon ${props.ribbon.tone}`}>
          {props.ribbon.text}
          {props.ribbon.sub && <small>{props.ribbon.sub}</small>}
        </div>
      )}
      <div className="ms-strip">
        <span>Att <b>{fmtNum(props.attendance)}</b></span>
        <CrowdSwitch />
        <VoiceSwitch />
        <span className="ms-vol" aria-label={`Crowd ${volLabel(props.volume)}`}>
          <span>Crowd</span>
          <span className="ms-vol-bar"><span className="ms-vol-fill" style={{ transform: `scaleX(${props.volume / 100})` }} /></span>
          <span style={{ minWidth: 78, textAlign: "right" }}>{volLabel(props.volume)}</span>
        </span>
      </div>
    </div>
  );
}

/* ---------- scoreboard ---------- */

function phaseLabel(minute: number, ft: boolean): string {
  if (ft || minute >= 90) return "Full time";
  if (minute === 0) return "Kick-off";
  if (minute === 45) return "Half-time";
  return minute < 45 ? "First half" : "Second half";
}

function Digit(props: { n: number }) {
  const first = useRef(true);
  const [pop, setPop] = useState(false);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setPop(true);
    const t = window.setTimeout(() => setPop(false), 600);
    return () => window.clearTimeout(t);
  }, [props.n]);
  return <span className={`ms-score ${pop ? "pop" : ""}`}>{props.n}</span>;
}

export function ScoreBoard(props: { lm: LiveMatch; league: M.LeagueId; week: number; userClub: string; ft: boolean }) {
  const { lm } = props;
  const side = (club: string, mine: boolean, right: boolean) => (
    <div className={`ms-bug-side${right ? " right" : ""}`}>
      <ClubBadge club={club} size={30} />
      <div className="min-w-0">
        <p className="ms-bug-name">{club}</p>
        {mine && <span className="ms-bug-you">You</span>}
      </div>
    </div>
  );
  const pips = [0, 1, 2, 3, 4, 5].map((i) => {
    const done = lm.minute >= (i + 1) * 15;
    const cur = !done && lm.minute >= i * 15;
    return <span key={i} className={`ms-pip ${done ? "on" : cur ? "cur" : ""}`} />;
  });
  return (
    <div className="ms-bug">
      <p className="ms-bug-comp">
        {lm.cup ? lm.cup.label : <><LeagueBadge league={props.league} size={14} />{M.LEAGUE_NAMES[props.league]} · Matchweek {props.week + 1}</>}
      </p>
      <div className="ms-bug-row">
        {side(lm.home, lm.userHome, false)}
        <p className="ms-bug-score" aria-label={`Score ${lm.hg} ${lm.ag}`}>
          <Digit n={lm.hg} /><span className="ms-score dash">–</span><Digit n={lm.ag} />
        </p>
        {side(lm.away, !lm.userHome, true)}
      </div>
      <div className="ms-bug-clock">
        <span className="ms-minute ms-clock">{Math.min(90, lm.minute)}&prime;</span>
        <span className="ms-bug-phase">{phaseLabel(lm.minute, props.ft)}</span>
        <span className="ms-bug-pips" aria-hidden>{pips}</span>
      </div>
    </div>
  );
}

/* ---------- event icons + feed ---------- */

type IconKind = LiveEvent["kind"];
function EventIcon(props: { kind: IconKind; size?: number }) {
  const s = props.size ?? 18;
  const common = { width: s, height: s, viewBox: "0 0 20 20", "aria-hidden": true } as const;
  switch (props.kind) {
    case "goal": return (
      <svg {...common}><circle cx="10" cy="10" r="8" fill="#eef3fb" stroke="#0c1424" strokeWidth="1.6" />
        <path d="M10 5.5l3.3 2.4-1.3 3.9H8L6.7 7.9z" fill="#0c1424" />
        <path d="M10 5.5V2M13.3 7.9l3.4-1M12 11.8l2 3M8 11.8l-2 3M6.7 7.9l-3.4-1" stroke="#0c1424" strokeWidth="1.2" /></svg>);
    case "chance": return (
      <svg {...common}><circle cx="10" cy="10" r="7.5" fill="none" stroke={INK} strokeWidth="1.6" />
        <circle cx="10" cy="10" r="3.8" fill="none" stroke={INK} strokeWidth="1.6" /><circle cx="10" cy="10" r="1.3" fill="#c8102e" /></svg>);
    case "injury": return (
      <svg {...common}><rect x="2" y="2" width="16" height="16" rx="3" fill="#c8102e" stroke={INK} strokeWidth="1.4" />
        <path d="M10 5v10M5 10h10" stroke="#fff" strokeWidth="3" /></svg>);
    case "sub": return (
      <svg {...common}><path d="M3 7h11l-3-3.5M17 13H6l3 3.5" fill="none" stroke={INK} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        </svg>);
    case "tackle": return (
      <svg {...common}><path d="M10 2l6.5 2.4v4.8c0 4-2.7 7-6.5 8.8-3.8-1.8-6.5-4.8-6.5-8.8V4.4z" fill="none" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M6.8 9.8l2.3 2.3 4.2-4.4" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>);
    case "card": return (
      <svg {...common}><rect x="5" y="2" width="10" height="16" rx="1.5" fill="#f2b705" stroke={INK} strokeWidth="1.5" /></svg>);
    default: return (
      <svg {...common}><circle cx="10" cy="10" r="7.5" fill="none" stroke={INK} strokeWidth="1.6" /><path d="M10 5.5V10l3 2" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" /></svg>);
  }
}

const iconKind = (e: LiveEvent): IconKind => /yellow|red card|booked|sent off/i.test(e.text) ? "card" : e.kind;
const evBg = (e: LiveEvent) =>
  e.kind === "goal" ? (e.side === "user" ? "rgba(61, 214, 140, 0.16)" : "rgba(255, 93, 108, 0.16)")
  : e.kind === "injury" ? "rgba(255, 93, 108, 0.16)" : e.kind === "sub" ? "rgba(240, 180, 41, 0.14)" : "var(--surface)";
const stripMin = (t: string) => t.replace(/^\d+'\s*/, "");

export function EventPin(props: { e: LiveEvent }) {
  const { e } = props;
  const title = e.kind === "goal" ? (e.side === "user" ? "Goal for you" : "Goal against") : e.kind === "chance" ? (e.side === "user" ? "Chance" : "They threaten")
    : e.kind === "injury" ? "Injury" : e.kind === "sub" ? "Substitution" : e.kind === "card" ? "Yellow card" : e.kind === "tackle" ? "Great tackle" : "Latest";
  return (
    <div className="ms-pin ticker-in" style={{ background: evBg(e) }} aria-live="polite">
      <span className="ms-ico" style={{ width: 40, height: 40, background: "var(--surface2)" }}><EventIcon kind={iconKind(e)} size={26} /></span>
      <div className="min-w-0 flex-1">
        <p className="big">{title} · {e.minute}&prime;</p>
        <p className="line-clamp-2 text-sm font-semibold leading-5">{stripMin(e.text)}</p>
      </div>
    </div>
  );
}

export function EventFeed(props: { events: LiveEvent[] }) {
  return (
    <ul className="space-y-1.5" aria-label="Match feed">
      {props.events.map((e, i) => (
        <li key={`${e.minute}-${i}-${e.kind}`} className={`ms-feed-row ticker-in ${e.kind === "goal" ? "font-bold" : ""}`} style={{ background: evBg(e) }}>
          <span className="min">{e.minute}&prime;</span>
          <span className="mt-0.5 shrink-0"><EventIcon kind={iconKind(e)} size={18} /></span>
          <span className="min-w-0 flex-1 text-sm leading-5">{stripMin(e.text)}</span>
        </li>
      ))}
    </ul>
  );
}

/* ---------- pitch ---------- */

type SwapState = "selected" | "target" | "dim" | null;

export interface PitchBanner { text: string; sub?: string; tone: "good" | "bad" | "neutral" }

/** How long the viewer lingers on a shot or a goal, in ms. */
const SHOT_MS = 1500, GOAL_MS = 2800, RESTART_MS = 1700, TICK_MS = 700;

function MatchPitch(props: {
  career: Career; lm: LiveMatch; xi: MPlayer[]; opp: MPlayer[]; selectedId: string | null; selectedOnPitch: boolean;
  canSub: boolean; onTap: (p: MPlayer, onPitch: boolean) => void; live: boolean; banner: PitchBanner | null;
}) {
  const { career: c, lm } = props;
  const st = clubStyle(c.userClub);
  const oppClub = lm.userHome ? lm.away : lm.home;
  const ost = clubStyle(oppClub);
  const userSlots = useMemo(() => M.formationSlots(c.formation), [c.formation]);
  const oppSlots = useMemo(() => props.opp.map((p) => p.pos), [props.opp]);
  const userShape = useMemo(() => shapeOf(userSlots), [userSlots]);
  const oppShape = useMemo(() => shapeOf(oppSlots), [oppSlots]);
  const seed = useMemo(() => hashStr(`${lm.home}|${lm.away}`), [lm.home, lm.away]);

  const [tick, setTick] = useState(0);
  const [play, setPlay] = useState<PlayState>(START);
  const [script, setScript] = useState<Script | null>(null);
  const rRef = useRef(rng(seed));
  const ballRef = useRef<Spot>({ x: 50, y: 50 });
  const posRef = useRef<{ user: Spot[]; opp: Spot[] }>({ user: [], opp: [] });
  const live = useRef(props.live);
  const frozen = useRef(false);
  const ctx = useRef({ lm, c, userSlots, oppSlots });
  live.current = props.live;
  frozen.current = !!props.selectedId;
  ctx.current = { lm, c, userSlots, oppSlots };

  // The ticker: everyone drifts a little; when the clock is running the ball moves on too.
  useEffect(() => {
    const id = window.setInterval(() => {
      if (frozen.current || document.hidden) return;
      setTick((t) => t + 1);
      if (!live.current) return;
      setPlay((prev) => {
        const x = ctx.current;
        const bal = balanceOf(x.lm.events, x.lm.minute);
        return nextPlay(prev, {
          r: rRef.current, balance: bal, userSlots: x.userSlots, oppSlots: x.oppSlots,
          userPos: posRef.current.user, oppPos: posRef.current.opp,
          attackBias: x.c.mentality === "attacking" ? 0.05 : x.c.mentality === "defensive" ? -0.05 : 0,
        });
      });
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, []);

  // New chances and goals from the engine become short bursts of action on the pitch.
  const seen = useRef(lm.events.length);
  const timers = useRef<number[]>([]);
  useEffect(() => () => { timers.current.forEach((t) => window.clearTimeout(t)); }, []);
  useEffect(() => {
    const fresh = lm.events.slice(seen.current);
    seen.current = lm.events.length;
    const goal = [...fresh].reverse().find((e) => e.kind === "goal");
    const shot = goal ?? [...fresh].reverse().find((e) => e.kind === "chance");
    if (!shot) return;
    const side: Side = shot.side === "opp" ? "opp" : "user";
    const r = rRef.current;
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    if (goal) {
      setScript({ kind: "goal", side, target: shotTarget(side, true, r), until: 0 });
      timers.current.push(window.setTimeout(() => setScript({ kind: "restart", until: 0 }), GOAL_MS));
      timers.current.push(window.setTimeout(() => {
        setScript(null);
        setPlay((p) => ({ poss: side === "user" ? "opp" : "user", carrier: Math.max(0, (side === "user" ? ctx.current.oppSlots : ctx.current.userSlots).findIndex((s) => s === "M")), moves: p.moves + 1, from: { x: 50, y: 50 } }));
      }, GOAL_MS + RESTART_MS));
    } else {
      setScript({ kind: "shot", side, target: shotTarget(side, false, r), until: 0 });
      timers.current.push(window.setTimeout(() => setScript(null), SHOT_MS));
    }
  }, [lm.events.length]);

  // ---- placement for this render
  const bal = balanceOf(lm.events, lm.minute);
  const restart = script?.kind === "restart";
  const anchor: Spot = script && script.kind !== "restart" ? script.target : restart ? { x: 50, y: 50 } : ballRef.current;
  const calm = !props.live && !script;
  const keeperTo = script && script.kind !== "restart" ? script.target.x : undefined;
  const userPos = place({ side: "user", shape: userShape, ball: anchor, push: restart ? 0 : bal, tick, seed, calm,
    keeperTo: script && script.kind !== "restart" && script.side === "opp" ? keeperTo : undefined });
  const oppPos = place({ side: "opp", shape: oppShape, ball: anchor, push: restart ? 0 : -bal, tick, seed, calm,
    keeperTo: script && script.kind !== "restart" && script.side === "user" ? keeperTo : undefined });
  posRef.current = { user: userPos, opp: oppPos };
  const carrierPos = (play.poss === "user" ? userPos : oppPos)[play.carrier];
  const ball: Spot = script && script.kind !== "restart" ? script.target
    : restart || (lm.minute === 0 && play.moves === 0) ? { x: 50, y: 50 } : ballAt(carrierPos, play.poss);
  const prevBall = useRef<Spot>(ball);
  const trail = prevBall.current;
  if (Math.hypot(prevBall.current.x - ball.x, prevBall.current.y - ball.y) > 0.5) prevBall.current = ball;
  ballRef.current = ball;

  const carrierPlayer = !script && !restart && lm.minute > 0 ? (play.poss === "user" ? props.xi : props.opp)[play.carrier] : undefined;
  const hurt = (id: string) => lm.injuredIds.includes(id);
  const goalSide = script?.kind === "goal" ? script.side : null;
  const hlId = (() => {
    const last = [...lm.events].reverse().find((e) => e.kind === "goal" || e.kind === "chance");
    if (!goalSide || !last) return undefined;
    return (goalSide === "user" ? props.xi : props.opp).find((p) => last.text.includes(p.name))?.id;
  })();
  const stripes = Array.from({ length: 10 }, (_, i) => i);
  const inBoxTop = ball.y < 22, inBoxBottom = ball.y > 78;

  return (
    <div className={`ms-pitch${goalSide ? ` goal-${goalSide}` : ""}${script?.kind === "shot" ? ` shot-${script.side}` : ""}`} role="group" aria-label="The match">
      <svg viewBox="0 0 100 118" preserveAspectRatio="none" aria-hidden>
        {stripes.map((i) => <rect key={i} x="0" y={i * 11.8} width="100" height="11.8" fill={i % 2 ? "#1e7a46" : "#17653a"} />)}
        <g fill="none" stroke="#fff" strokeWidth="0.6" opacity="0.85">
          <rect x="3" y="3" width="94" height="112" />
          <path d="M3 59H97" /><circle cx="50" cy="59" r="10" />
          <rect x="24" y="3" width="52" height="19" /><rect x="38" y="3" width="24" height="7" />
          <rect x="24" y="96" width="52" height="19" /><rect x="38" y="108" width="24" height="7" />
          <path d="M40 22a10 10 0 0 0 20 0M40 96a10 10 0 0 1 20 0" />
        </g>
        <rect x="42" y="0.5" width="16" height="2.5" fill="#fff" opacity="0.9" />
        <rect x="42" y="115" width="16" height="2.5" fill="#fff" opacity="0.9" />
        {(inBoxTop || inBoxBottom) && <rect x="24" y={inBoxTop ? 3 : 96} width="52" height="19" fill="rgba(255,255,255,.07)" />}
        <line key={play.moves + (script ? 1000 : 0)} className="ms-trail" x1={trail.x} y1={trail.y * 1.18} x2={ball.x} y2={ball.y * 1.18}
          stroke="#fff" strokeWidth="0.9" strokeLinecap="round" strokeDasharray="1.6 1.4" />
      </svg>
      <span className={`ms-net top${goalSide === "user" ? " on" : ""}`} aria-hidden />
      <span className={`ms-net bottom${goalSide === "opp" ? " on" : ""}`} aria-hidden />
      <span className="ms-pitch-lbl">{c.formation}</span>

      {props.opp.map((p, i) => {
        const pos = oppPos[i] ?? { x: 50, y: 30 };
        const on = play.poss === "opp" && play.carrier === i && !script;
        return (
          <span key={p.id} aria-hidden
            className={`ms-opp${p.pos === "G" ? " gk" : ""}${on ? " ball" : ""}${hlId === p.id ? " hl" : ""}${hurt(p.id) ? " down" : ""}`}
            style={{ left: `${pos.x}%`, top: `${pos.y}%`, "--pri": ost.primary, "--sec": ost.secondary, "--txt": ost.text } as React.CSSProperties} />
        );
      })}

      {props.xi.map((p, i) => {
        const pos = userPos[i] ?? { x: 50, y: 70 };
        const e = lm.energy[p.id] ?? p.fitness;
        const state: SwapState = !props.selectedId ? null : p.id === props.selectedId ? "selected" : !props.selectedOnPitch ? "target" : "dim";
        const on = play.poss === "user" && play.carrier === i && !script;
        const cls = `ms-pl ${state === "selected" ? "sel" : state === "target" ? "tgt" : state === "dim" ? "dim" : ""} ${hlId === p.id ? "hl" : ""} ${on ? "ball" : ""}`;
        return (
          <button key={p.id} type="button" disabled={!props.canSub} className={cls}
            style={{ left: `${pos.x}%`, top: `${pos.y}%` } as React.CSSProperties}
            aria-pressed={state === "selected"}
            aria-label={props.selectedId && !props.selectedOnPitch ? `Replace ${p.name}` : `Select ${p.name} to substitute off`}
            onClick={() => props.onTap(p, true)}>
            <span className={`ms-dot ${p.pos === "G" ? "gk" : ""}`}
              style={{ "--pri": st.primary, "--sec": st.secondary, "--txt": st.text } as React.CSSProperties}>
              {Math.round(p.rating)}
              <span className={`ms-posb ${p.pos}`}>{POS_LABEL[p.pos]}</span>
              {hurt(p.id) && <span className="ms-hurt" aria-label="injured">+</span>}
            </span>
            <span className="ms-name">{surname(p.name)}</span>
            <span className="ms-en"><i style={{ width: `${Math.round(e)}%`, background: e >= 82 ? "#4fb97f" : e >= 70 ? "#f2b705" : "#e0405a" }} /></span>
          </button>
        );
      })}

      <span className={`ms-ball${script ? " fast" : ""}`} style={{ left: `${ball.x}%`, top: `${ball.y}%` }} />
      {carrierPlayer && (
        <span className={`ms-carrier ${play.poss}${ball.y < 14 ? " below" : ""}`} style={{ left: `${ball.x}%`, top: `${ball.y}%` }}>
          {surname(carrierPlayer.name)}
        </span>
      )}
      {props.banner && (
        <div key={props.banner.text + (props.banner.sub ?? "")} className={`ms-banner ${props.banner.tone}`} role="status">
          <b>{props.banner.text}</b>{props.banner.sub && <small>{props.banner.sub}</small>}
        </div>
      )}
    </div>
  );
}

/** Who is on top: the engine's own chances and goals over the last quarter hour. */
function MomentumBar(props: { lm: LiveMatch }) {
  const b = balanceOf(props.lm.events, props.lm.minute);
  const label = props.lm.minute === 0 ? "Not started" : b > 0.34 ? "You are on top" : b < -0.34 ? "They are pressing" : "Evenly poised";
  return (
    <div className="ms-mom" aria-label={`Momentum: ${label}`}>
      <span className="ms-mom-end">You</span>
      <span className="ms-mom-bar" aria-hidden>
        <i className="ms-mom-you" style={{ width: `${50 + b * 50}%` }} />
        <i className="ms-mom-mid" />
      </span>
      <span className="ms-mom-end">Them</span>
      <span className="ms-mom-lbl">{label}</span>
    </div>
  );
}

function BenchRow(props: {
  bench: MPlayer[]; lm: LiveMatch; selectedId: string | null; selectedOnPitch: boolean; canSub: boolean;
  onTap: (p: MPlayer, onPitch: boolean) => void;
}) {
  if (props.bench.length === 0) return <p className="text-sm text-[var(--dim)]">Bench empty.</p>;
  return (
    <div className="ms-bench">
      {props.bench.map((p) => {
        const e = props.lm.energy[p.id] ?? p.fitness;
        const state: SwapState = !props.selectedId ? null : p.id === props.selectedId ? "selected" : props.selectedOnPitch ? "target" : "dim";
        return (
          <button key={p.id} type="button" disabled={!props.canSub}
            className={`ms-bn ${state === "selected" ? "sel" : state === "target" ? "tgt" : state === "dim" ? "dim" : ""}`}
            aria-pressed={state === "selected"}
            aria-label={props.selectedId && props.selectedOnPitch ? `Bring on ${p.name}` : `Select ${p.name} to bring on`}
            onClick={() => props.onTap(p, false)}>
            <span className={`pos-badge pos-${p.pos}`} style={{ minWidth: "2rem", fontSize: "0.7rem", padding: "0.05rem 0.2rem" }}>{POS_LABEL[p.pos]}</span>
            <span className="min-w-0 flex-1">
              <span className="nm">{surname(p.name)}</span>
              <span className="mt-0.5 block h-1.5 overflow-hidden rounded-sm border border-[var(--border)] bg-[var(--surface2)]">
                <span className="block h-full" style={{ width: `${Math.round(e)}%`, background: e >= 82 ? "var(--profit)" : e >= 70 ? "var(--mustard)" : "var(--loss)" }} />
              </span>
            </span>
            <span className="rt">{Math.round(p.rating)}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------- half time ---------- */

function HalfTimePanel(props: { c: Career; lm: LiveMatch }) {
  const { c, lm } = props;
  const mine = (e: LiveEvent) => e.side === "user";
  const ch = (u: boolean) => lm.events.filter((e) => e.kind === "chance" && mine(e) === u).length;
  const scorers = lm.scorers.filter((s) => s.minute <= 45).map((s) => `${surname(c.players[s.playerId]?.name ?? "?")} ${s.minute}′`);
  const tired = lm.userXI.map((id) => c.players[id]).filter((p): p is MPlayer => !!p && (lm.energy[p.id] ?? 80) < 66)
    .sort((a, b) => (lm.energy[a.id] ?? 80) - (lm.energy[b.id] ?? 80));
  return (
    <div className="ms-ht">
      <p className="ms-ht-head">Half-time · {lm.home} {lm.hg}–{lm.ag} {lm.away}</p>
      <div className="grid grid-cols-3 gap-2 p-3 text-center">
        <div><p className="font-condensed text-2xl font-extrabold leading-7">{ch(true)}</p><p className="text-[11px] font-bold uppercase tracking-widest text-[var(--dim)]">Your chances</p></div>
        <div><p className="font-condensed text-2xl font-extrabold leading-7">{ch(false)}</p><p className="text-[11px] font-bold uppercase tracking-widest text-[var(--dim)]">Theirs</p></div>
        <div><p className="font-condensed text-2xl font-extrabold leading-7">{lm.maxSubs - lm.subsUsed}</p><p className="text-[11px] font-bold uppercase tracking-widest text-[var(--dim)]">Subs left</p></div>
      </div>
      <p className="border-t-2 border-dashed border-[var(--rule)] px-3 py-2 text-sm">
        {scorers.length ? <><b>Goals:</b> {`${scorers.join(" · ")}. `}</> : "Goalless so far. "}
        {tired.length > 0
          ? <>Running low: <b>{tired.slice(0, 3).map((p) => `${surname(p.name)} (${Math.round(lm.energy[p.id] ?? p.fitness)}%)`).join(", ")}</b>{tired.length > 3 ? ` and ${tired.length - 3} more` : ""}. Fresh legs on the bench?</>
          : "Legs look fine. Time to reset the shape?"}
      </p>
    </div>
  );
}

/* ---------- dock ---------- */

const MENT: { id: Mentality; label: string }[] = [
  { id: "defensive", label: "Sit deep" }, { id: "balanced", label: "Balanced" }, { id: "attacking", label: "Attack" },
];
const PRESS: { id: Pressing; label: string }[] = [
  { id: "low", label: "Low block" }, { id: "normal", label: "Normal" }, { id: "high", label: "High press" },
];

const Ico = {
  play: <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden><path d="M4 2l12 7-12 7z" fill="currentColor" /></svg>,
  pause: <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden><path d="M4 2h3.5v14H4zM10.5 2H14v14h-3.5z" fill="currentColor" /></svg>,
  auto: <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden><path d="M3 9a6 6 0 0 1 10.5-4M15 9a6 6 0 0 1-10.5 4" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M14 1.5v4h-4M4 16.5v-4h4" fill="none" stroke="currentColor" strokeWidth="2" /></svg>,
  tactics: <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden><path d="M3 5h12M3 9h12M3 13h12" stroke="currentColor" strokeWidth="2" /><circle cx="6" cy="5" r="2" fill="currentColor" /><circle cx="12" cy="9" r="2" fill="currentColor" /><circle cx="8" cy="13" r="2" fill="currentColor" /></svg>,
  sim: <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden><path d="M2 3l8 6-8 6zM9 3l8 6-8 6z" fill="currentColor" /></svg>,
  step: <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden><path d="M3 2l9 7-9 7z" fill="currentColor" /><path d="M14 2v14" stroke="currentColor" strokeWidth="2.4" /></svg>,
};

export type Pace = 1 | 15;
export type Speed = 1 | 2 | 4;
const PACE_KEY = "tm-pace-v1";
export function loadPace(): { pace: Pace; speed: Speed } {
  try {
    const j = JSON.parse(localStorage.getItem(PACE_KEY) ?? "{}") as { pace?: number; speed?: number };
    return { pace: j.pace === 1 ? 1 : 15, speed: j.speed === 2 || j.speed === 4 ? j.speed : 1 };
  } catch { return { pace: 15, speed: 1 }; }
}
function savePace(pace: Pace, speed: Speed) { try { localStorage.setItem(PACE_KEY, JSON.stringify({ pace, speed })); } catch { /* private mode */ } }

function Dock(props: {
  c: Career; lm: LiveMatch; act: Act; busy: boolean; auto: boolean; setAuto: (b: boolean) => void;
  pace: Pace; speed: Speed; setPace: (p: Pace) => void; setSpeed: (s: Speed) => void;
  go: (mins: number) => void; sim: () => void; swap: React.ReactNode;
}) {
  const { c, lm, act, busy, pace } = props;
  const [open, setOpen] = useState(false);
  const label15 = lm.minute === 0 ? "Kick off" : lm.minute === 45 ? "Second half" : lm.minute >= 89 ? "Full-time whistle" : "Play next 15′";
  const label1 = props.auto ? "Pause" : lm.minute === 0 ? "Kick off" : lm.minute === 45 ? "Second half" : lm.minute >= 89 ? "Full-time whistle" : "Play";
  return (
    <div className="ms-dock">
      {open && (
        <div className="ms-tpanel" role="group" aria-label="Tactics">
          <p className="text-xs font-bold uppercase tracking-widest text-[var(--dim)]">Mentality</p>
          <div className="mt-1 flex gap-1.5">
            {MENT.map((m) => (
              <button key={m.id} type="button" aria-pressed={c.mentality === m.id} aria-label={`${m.label} mentality`}
                className={`chip ms-chip ${c.mentality === m.id ? "seg-on" : ""}`}
                onClick={() => act((cc) => M.setTactics(cc, m.id))}>{m.label}</button>
            ))}
          </div>
          <p className="mt-2 text-xs font-bold uppercase tracking-widest text-[var(--dim)]">Pressing</p>
          <div className="mt-1 flex gap-1.5">
            {PRESS.map((m) => (
              <button key={m.id} type="button" aria-pressed={c.pressing === m.id} aria-label={`${m.label} pressing`}
                className={`chip ms-chip ${c.pressing === m.id ? "seg-on" : ""}`}
                onClick={() => act((cc) => M.setTactics(cc, undefined, m.id))}>{m.label}</button>
            ))}
          </div>
        </div>
      )}
      {props.swap}
      <div className="ms-pace" role="group" aria-label="Match pace">
        <button type="button" aria-pressed={pace === 15} className={`ms-seg-btn ${pace === 15 ? "on" : ""}`} onClick={() => props.setPace(15)}>By 15′</button>
        <button type="button" aria-pressed={pace === 1} className={`ms-seg-btn ${pace === 1 ? "on" : ""}`} onClick={() => props.setPace(1)}>By minute</button>
        {pace === 1 && (
          <span className="ms-speed" role="group" aria-label="Speed">
            {([1, 2, 4] as Speed[]).map((s) => (
              <button key={s} type="button" aria-pressed={props.speed === s} aria-label={`Speed ${s}x`}
                className={`ms-seg-btn ${props.speed === s ? "on" : ""}`} onClick={() => props.setSpeed(s)}>{s}×</button>
            ))}
          </span>
        )}
      </div>
      <div className="flex gap-1.5 pb-safe">
        {pace === 15 ? (
          <>
            <button type="button" disabled={busy} className="btn-hard btn-kickoff ms-dbtn play" onClick={() => props.go(15)}>
              {Ico.play}<span>{label15}</span>
            </button>
            <button type="button" aria-pressed={props.auto} disabled={busy}
              className={`btn-hard ms-dbtn ${props.auto ? "btn-navy" : "btn-ghost"}`}
              onClick={() => props.setAuto(!props.auto)}>
              {props.auto ? Ico.pause : Ico.auto}<span>{props.auto ? "Pause" : "Auto"}</span>
            </button>
          </>
        ) : (
          <>
            <button type="button" disabled={busy} aria-pressed={props.auto}
              className={`btn-hard ${props.auto ? "btn-navy" : "btn-kickoff"} ms-dbtn play`}
              onClick={() => { if (props.auto) props.setAuto(false); else { props.setAuto(true); } }}>
              {props.auto ? Ico.pause : Ico.play}<span>{label1}</span>
            </button>
            <button type="button" disabled={busy || props.auto} aria-label="Next minute" className="btn-hard btn-ghost ms-dbtn" onClick={() => props.go(1)}>
              {Ico.step}<span>+1′</span>
            </button>
          </>
        )}
        <button type="button" aria-pressed={open} aria-label="Tactics"
          className={`btn-hard ms-dbtn ${open ? "btn-navy" : "btn-ghost"}`} onClick={() => setOpen(!open)}>
          {Ico.tactics}<span>Tactics</span>
        </button>
        <button type="button" disabled={busy} aria-label="Quick-sim to full time" className="btn-hard btn-ghost ms-dbtn" onClick={props.sim}>
          {Ico.sim}<span>Sim to FT</span>
        </button>
      </div>
    </div>
  );
}

/* ---------- the screen ---------- */

export function LiveMatchScreen(props: { career: Career; act: Act }) {
  const { career: c, act } = props;
  const lm = c.liveMatch;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [auto, setAuto] = useState(false);
  const [ft, setFt] = useState(false);
  const [ev, setEv] = useState<SceneEv | null>(null);
  const [{ pace, speed }, setPaceState] = useState(loadPace);
  const [pulse, setPulse] = useState(false);
  const actRef = useRef(act);
  actRef.current = act;
  const evKey = useRef(0);
  const evTimer = useRef<number | null>(null);
  const ftTimer = useRef<number | null>(null);
  const closing = useRef<number | null>(null); // a late goal is holding up the whistle
  const pulseTimer = useRef<number | null>(null);
  const seen = useRef<{ hg: number; ag: number; inj: number } | null>(null);
  const paceRef = useRef(pace), speedRef = useRef(speed);
  paceRef.current = pace; speedRef.current = speed;
  const setPace = (p: Pace) => { setPaceState({ pace: p, speed }); savePace(p, speed); };
  const setSpeed = (s: Speed) => { setPaceState({ pace, speed: s }); savePace(pace, s); };

  const fire = (e: Omit<SceneEv, "key">, ms = 3600) => {
    if (evTimer.current) window.clearTimeout(evTimer.current);
    setEv({ ...e, key: ++evKey.current });
    evTimer.current = window.setTimeout(() => setEv(null), ms);
  };
  useEffect(() => () => {
    if (evTimer.current) window.clearTimeout(evTimer.current);
    if (ftTimer.current) window.clearTimeout(ftTimer.current);
    if (closing.current) window.clearTimeout(closing.current);
    if (pulseTimer.current) window.clearTimeout(pulseTimer.current);
  }, []);

  // Crowd murmur under the match. It follows the noise level and is silenced by the mute switch.
  const bedVol = lm ? (crowdVolume(lm) - (lm.minute - lastGoalMinute(lm) >= 30 && lm.minute > 0 ? 12 : 0)) : 0;
  useEffect(() => { const back = holdMusic(); startCrowd(0.3); readyLines(MATCH_LINES); return () => { stopCrowd(); back(); }; }, []);
  // The commentator calls the biggest of whatever has just happened.
  const called = useRef(lm?.events.length ?? 0);
  const eventCount = lm?.events.length ?? 0;
  useEffect(() => {
    const line = lm ? callFor(lm.events.slice(called.current)) : null;
    called.current = eventCount;
    if (line) say(line, 0.15);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventCount]);
  useEffect(() => { setCrowd(Math.max(0.05, Math.min(1, bedVol / 100))); }, [bedVol]);
  // The crowd draws breath for new chances.
  const chances = lm ? lm.events.filter((e) => e.kind === "chance").length : 0;
  const chanceSeen = useRef(chances);
  useEffect(() => { if (chances > chanceSeen.current) play("chance"); chanceSeen.current = chances; }, [chances]);

  // React to goals, injuries and kick-off.
  const hg = lm?.hg ?? 0, ag = lm?.ag ?? 0, inj = lm?.injuredIds.length ?? 0;
  useEffect(() => {
    if (!lm) return;
    const s = seen.current;
    seen.current = { hg: lm.hg, ag: lm.ag, inj: lm.injuredIds.length };
    if (!s) { if (lm.minute === 0) fire({ kind: "roar", side: "all" }, 3000); return; }
    const dh = lm.hg - s.hg, da = lm.ag - s.ag;
    if (dh > 0 || da > 0) {
      const homeScored = dh >= da;
      const user = lm.userHome ? homeScored : !homeScored;
      const sc = lm.scorers[lm.scorers.length - 1];
      play(user ? "goal" : "concede");
      fire({ kind: "goal", side: homeScored ? "home" : "away", user, scorer: sc ? surname(c.players[sc.playerId]?.name ?? "") : undefined });
    }
    if (lm.injuredIds.length > s.inj) setAuto(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hg, ag, inj]);

  // Open at the top, with the scoreboard and pitch in view.
  useEffect(() => { window.scrollTo({ top: 0 }); }, []);

  // Picking a player for a substitution stops the clock.
  useEffect(() => { if (selectedId) setAuto(false); }, [selectedId]);

  // Auto-play. By 15: a quarter hour every few seconds. By minute: one minute per beat, held a little
  // longer after a chance and longer again after a goal. Both stop at half-time.
  const goRef = useRef<(m: number) => void>(() => {});
  useEffect(() => {
    if (!auto) return;
    let dead = false;
    let t = 0;
    const loop = () => {
      if (dead) return;
      goRef.current(paceRef.current);
      const l = c.liveMatch;
      if (!l) return;
      if (l.minute === 45) { setAuto(false); return; }
      const last = l.events[l.events.length - 1];
      const hot = paceRef.current === 1 && last && last.minute === l.minute ? (last.kind === "goal" ? 3000 : last.kind === "chance" ? 900 : 0) : 0;
      const beat = paceRef.current === 15 ? 2800 : 1200 / speedRef.current;
      t = window.setTimeout(loop, beat + hot / (speedRef.current === 4 ? 2 : 1));
    };
    t = window.setTimeout(loop, paceRef.current === 15 ? 2800 : 200);
    return () => { dead = true; window.clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto]);

  const benchRef = useRef<HTMLDivElement>(null);
  const pitchRef = useRef<HTMLDivElement>(null);
  const onPitchSel = !!(lm && selectedId && lm.userXI.includes(selectedId));
  useEffect(() => {
    if (!selectedId) return;
    (onPitchSel ? benchRef : pitchRef).current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [selectedId, onPitchSel]);

  if (!lm) return null;
  const xi = lm.userXI.map((id) => c.players[id]).filter(Boolean) as MPlayer[];
  const oppXI = lm.oppXI.map((id) => c.players[id]).filter(Boolean) as MPlayer[];
  const bench = lm.userBench.map((id) => c.players[id]).filter(Boolean) as MPlayer[];
  const home = lm.home;
  const league = lm.league;
  const attendance = attendanceFor(home, league, c.season, c.week);
  const selected = selectedId ? c.players[selectedId] : undefined;
  const selectedOnPitch = selectedId ? lm.userXI.includes(selectedId) : false;
  const subsLeft = lm.maxSubs - lm.subsUsed;
  const canSub = subsLeft > 0 && !ft;
  const events = [...lm.events].reverse();
  const pinned = events[0];
  const quiet = lm.minute - lastGoalMinute(lm) >= 30 && lm.minute > 0;
  const volume = crowdVolume(lm) - (quiet ? 12 : 0);

  const tap = (p: MPlayer, onPitch: boolean) => {
    if (!canSub) return;
    if (!selectedId) { setSelectedId(p.id); return; }
    if (selectedId === p.id) { setSelectedId(null); return; }
    if (onPitch === selectedOnPitch) { setSelectedId(p.id); return; }
    const offId = onPitch ? p.id : selectedId;
    const onId = onPitch ? selectedId : p.id;
    act((cc) => M.makeLiveSub(cc, offId, onId));
    setSelectedId(null);
  };

  // Advance, giving the final whistle its own beat before the result banks.
  const go = (mins: number) => {
    if (ft || closing.current) return;
    if (lm.minute === 0) { play("kickoff"); say("kickoff", 0.9); }
    if (pulseTimer.current) window.clearTimeout(pulseTimer.current);
    setPulse(true);
    pulseTimer.current = window.setTimeout(() => setPulse(false), mins === 1 ? 2200 : 3000);
    if (lm.minute >= 89) { finish(); return; }
    if (lm.minute + mins >= 90) {
      const goals = lm.hg + lm.ag;
      act((cc) => M.advanceLiveMatch(cc, 89 - (cc.liveMatch?.minute ?? 0)));
      // A late goal gets its moment before the whistle goes.
      const end = c.liveMatch;
      if (end && end.hg + end.ag > goals) {
        setAuto(false);
        closing.current = window.setTimeout(finish, 3000);
      } else finish();
    } else act((cc) => M.advanceLiveMatch(cc, mins));
  };
  const finish = () => { setAuto(false); setFt(true); play("fulltime"); say("full", 1.5); fire({ kind: "roar", side: "all" }, 2600);
    ftTimer.current = window.setTimeout(() => {
      const end = c.liveMatch;
      actRef.current((cc) => M.advanceLiveMatch(cc, 1));
      // The verdict, once the whistle has been called and the score is final.
      if (end && end.hg !== end.ag) window.setTimeout(() => say((end.hg > end.ag) === end.userHome ? "win" : "lose"), 1700);
    }, 1800); };
  goRef.current = go;
  const sim = () => { if (closing.current) window.clearTimeout(closing.current); setAuto(false); play("fulltime"); act((cc) => M.advanceLiveMatch(cc, 90)); };

  let banner: PitchBanner | null = null;
  if (ft) banner = { text: "Full time", sub: `${lm.home} ${lm.hg}–${lm.ag} ${lm.away}`, tone: "neutral" };
  else if (ev?.kind === "goal") banner = ev.user ? { text: "Goal!", sub: ev.scorer, tone: "good" } : { text: "They score", sub: ev.scorer, tone: "bad" };
  else if (lm.minute === 0) banner = { text: "Teams out", sub: "Kick-off when you are ready", tone: "neutral" };

  const swap = selected ? (
    <div className="ms-swap" role="status">
      <span className="rounded-sm bg-[var(--navy)] px-1.5 font-condensed text-sm font-extrabold leading-5 text-white">{selectedOnPitch ? "1 OFF" : "1 ON"}</span>
      <p className="min-w-0 flex-1 text-[13px] font-bold leading-4">
        {selectedOnPitch ? `${selected.name} off. Now tap who comes on.` : `${selected.name} on. Now tap who goes off.`}
      </p>
      <button type="button" className="btn-hard btn-ghost px-3 text-sm" style={{ minHeight: 44 }} onClick={() => setSelectedId(null)}>Cancel</button>
    </div>
  ) : null;

  return (
    <section className="ms-live" aria-label="Live match">
      <ScoreBoard lm={lm} league={league} week={c.week} userClub={c.userClub} ft={ft} />
      <div className="space-y-3 pt-3">
        {lm.minute === 45 && !ft && <HalfTimePanel c={c} lm={lm} />}
        <div ref={pitchRef}>
          <MatchPitch career={c} lm={lm} xi={xi} opp={oppXI} selectedId={selectedId} selectedOnPitch={selectedOnPitch}
            canSub={canSub} onTap={tap} live={pulse || auto} banner={banner} />
          <MomentumBar lm={lm} />
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
          <span className="pill">{c.formation}</span>
          <span className="pill">{c.mentality}</span>
          <span className="pill">{c.pressing} press</span>
          <span className="pill">{subsLeft}/{lm.maxSubs} subs</span>
        </div>
        {pinned && <EventPin e={pinned} />}
        <div ref={benchRef}>
          <h3 className="headline text-xl">Bench</h3>
          <p className="mb-1.5 text-sm text-[var(--dim)]">
            {canSub ? "Tap a player on the pitch, then a bench player to swap." : "No substitutions left."}
          </p>
          <BenchRow bench={bench} lm={lm} selectedId={selectedId} selectedOnPitch={selectedOnPitch} canSub={canSub} onTap={tap} />
        </div>
        <div className="ms-card">
          <StadiumScene home={lm.home} away={lm.away} attendance={attendance} volume={volume} ev={ev} quiet={quiet} compact />
        </div>
        <div>
          <h3 className="headline text-xl">Match feed</h3>
          <div className="mt-1.5"><EventFeed events={events.slice(1)} /></div>
        </div>
      </div>
      <Dock c={c} lm={lm} act={act} busy={ft} auto={auto} setAuto={setAuto} pace={pace} speed={speed}
        setPace={setPace} setSpeed={setSpeed} go={go} sim={sim} swap={swap} />
    </section>
  );
}

/** Opponent + venue header for the pre-match plan card. */
export function FixtureHeader(props: { career: Career }) {
  const c = props.career;
  const f = M.userFixture(c);
  const league = (c.clubs[c.userClub]?.league ?? "PL") as M.LeagueId;
  if (!f || league === ("OUT" as string)) return null;
  const userHome = f.home === c.userClub;
  const att = attendanceFor(f.home, league, c.season, c.week);
  return (
    <div className="ms-card mb-3">
      <StadiumScene home={f.home} away={f.away} attendance={att} volume={40} ev={null} quiet={false}
        art={ART.longhaul}
        ribbon={{ text: userHome ? "At home" : "Away day", sub: `${f.home} v ${f.away}`, tone: "neutral" }} />
    </div>
  );
}
