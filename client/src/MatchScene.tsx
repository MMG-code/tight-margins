// Live match screen for The Long Haul: stadium crowd, scoreboard, pitch,
// feed and the sticky dock. Flat inline SVG, no gradients.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import * as M from "./career";
import { ClubBadge, clubStyle } from "./Badge";
import { crowdEnabled, play, setCrowd, setCrowdEnabled, startCrowd, stopCrowd } from "./sound";
import type { Career, LiveEvent, LiveMatch, Mentality, MPlayer, Pos, Pressing } from "./career";
import "./match.css";

type Act = (fn: (c: Career) => string | void) => void;
const POS_LABEL: Record<Pos, string> = { G: "GK", D: "DEF", M: "MID", F: "FWD" };
const INK = "#1a1d21";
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

/* ---------- stadium scene ---------- */

export interface SceneEv { key: number; kind: "goal" | "roar"; side: "home" | "away" | "all"; user?: boolean; scorer?: string }

const SKIN = ["#f1c9a5", "#d9a066", "#8d5a3b", "#5a3a28"];
const ROW_DX = [0, 9, 4, 13, 7, 2];
const SEGS: { x: number; w: number; team: "home" | "away" }[] = [
  { x: 0, w: 152, team: "home" }, { x: 150, w: 152, team: "home" }, { x: 300, w: 90, team: "away" },
];

function Tile(props: { id: string; pal: string[]; raised: boolean }) {
  const xs = [3.5, 10, 16.5, 23.5];
  const { pal, raised } = props;
  return (
    <pattern id={props.id} width="30" height="15" patternUnits="userSpaceOnUse">
      {xs.map((x, i) => {
        const body = pal[i % pal.length] as string;
        const hy = raised ? 3.2 : 4.4, by = raised ? 5.6 : 6.6;
        return (
          <g key={x}>
            {raised && <rect x={x - 4.8} y={0} width={1.6} height={7} fill={body} />}
            {raised && <rect x={x + 3.2} y={0} width={1.6} height={7} fill={body} />}
            <rect x={x - 3.3} y={by} width={6.6} height={15 - by} rx={2.6} fill={body} />
            <circle cx={x} cy={hy} r={2.4} fill={SKIN[(i + (raised ? 1 : 0)) % SKIN.length]} />
          </g>
        );
      })}
      {raised && <rect x={3} y={0.2} width={7.2} height={1.8} fill={pal[1]} />}
    </pattern>
  );
}

export function StadiumScene(props: {
  home: string; away: string; attendance: number; volume: number;
  ev: SceneEv | null; quiet: boolean; ribbon?: { text: string; sub?: string; tone: "good" | "bad" | "neutral" } | null;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const hs = clubStyle(props.home);
  let as = clubStyle(props.away);
  if (as.primary.toLowerCase() === hs.primary.toLowerCase()) as = { ...as, primary: as.secondary, secondary: as.primary };
  const pal = (s: { primary: string; secondary: string; text: string }) => [s.primary, s.secondary, s.primary, s.text];
  const ev = props.ev;
  const cls = `ms-svg${ev ? ` ev-${ev.kind}-${ev.side}` : ""}${props.quiet && !ev ? " quiet" : ""}`;
  const ids = { hb: `${uid}hb`, ha: `${uid}ha`, ab: `${uid}ab`, aa: `${uid}aa` };
  const flags: { x: number; y: number; team: "home" | "away"; c: string; d: number }[] = [
    { x: 34, y: 60, team: "home", c: hs.primary, d: 0 }, { x: 92, y: 74, team: "home", c: hs.secondary, d: 0.6 },
    { x: 178, y: 58, team: "home", c: hs.secondary, d: 1.1 }, { x: 250, y: 72, team: "home", c: hs.primary, d: 0.3 },
    { x: 322, y: 62, team: "away", c: as.primary, d: 0.8 }, { x: 366, y: 76, team: "away", c: as.secondary, d: 0.2 },
  ];
  return (
    <div className="ms-stage">
      <svg key={ev?.key ?? 0} className={cls} viewBox="0 0 390 164" role="img"
        aria-label={`${props.home} ground, ${fmtNum(props.attendance)} in attendance`}>
        <defs>
          <Tile id={ids.hb} pal={pal(hs)} raised={false} />
          <Tile id={ids.ha} pal={pal(hs)} raised />
          <Tile id={ids.ab} pal={pal(as)} raised={false} />
          <Tile id={ids.aa} pal={pal(as)} raised />
        </defs>
        <rect width="390" height="164" fill="#1f3358" />
        <rect y="0" width="390" height="16" fill="#243d68" />
        {/* floodlights */}
        {[22, 368].map((x) => (
          <g key={x}>
            <rect x={x - 2} y={30} width={4} height={96} fill="#11141a" />
            <rect x={x - 15} y={8} width={30} height={24} rx={2} fill="#11141a" />
            {[0, 1, 2].map((i) => [0, 1].map((j) => (
              <rect key={`${i}${j}`} x={x - 12 + i * 8.5} y={11 + j * 10} width={7} height={8} fill="#fff3b0" />
            )))}
          </g>
        ))}
        {/* roof + stand */}
        <rect x="0" y="38" width="390" height="9" fill="#11141a" />
        <rect x="0" y="47" width="390" height="3" fill={hs.primary} />
        <rect x="0" y="50" width="390" height="97" fill="#707782" />
        {[0, 1, 2, 3, 4, 5].map((k) => {
          const y = 53 + k * 15, dx = ROW_DX[k] as number;
          return (
            <g key={k} transform={`translate(${dx} ${y})`}>
              {SEGS.map((s, ci) => {
                const home = s.team === "home";
                const d = ((home ? ci : 2.4) * 0.22 + (5 - k) * 0.07).toFixed(2);
                return (
                  <g key={ci} className={`ms-seg ${home ? "seg-home" : "seg-away"}`} style={{ "--d": `${d}s` } as React.CSSProperties}>
                    <rect x={s.x - dx} width={s.w} height={15} fill={`url(#${home ? ids.hb : ids.ab})`} />
                    <rect className="arms" x={s.x - dx} width={s.w} height={15} fill={`url(#${home ? ids.ha : ids.aa})`} />
                    <rect className="ms-dim" x={s.x - dx} width={s.w} height={15} fill="#11141a" />
                  </g>
                );
              })}
              <rect x={-dx} y={13} width={390} height={2} fill="#4d535c" />
            </g>
          );
        })}
        <rect x="298" y="50" width="3" height="97" fill="#11141a" />
        {/* flags and camera flashes */}
        {flags.map((f, i) => (
          <g key={i} className={`flag-${f.team}`} transform={`translate(${f.x} ${f.y})`}>
            <g className="ms-flag-in" style={{ animationDelay: `${-f.d * 2}s` }}>
              <rect x={0} y={-14} width={1.8} height={22} fill="#11141a" />
              <rect x={1.8} y={-14} width={15} height={10} fill={f.c} stroke="#11141a" strokeWidth={0.8} />
            </g>
          </g>
        ))}
        {[[60, 66], [130, 96], [210, 80], [275, 112], [340, 94]].map(([x, y], i) => (
          <rect key={i} className="ms-flash" style={{ "--d": `${i * 0.11}s` } as React.CSSProperties}
            x={x} y={y} width={3} height={3} fill="#fff" />
        ))}
        {/* hoardings and touchline */}
        {Array.from({ length: 8 }, (_, i) => (
          <g key={i}>
            <rect x={i * 49} y={147} width={49} height={12} fill={[hs.primary, INK, hs.secondary, INK][i % 4]} />
            <rect x={i * 49 + 8} y={151} width={22} height={2} fill="#fffdf4" opacity={0.8} />
            <rect x={i * 49 + 8} y={154.5} width={13} height={1.6} fill="#fffdf4" opacity={0.5} />
          </g>
        ))}
        <rect y="159" width="390" height="5" fill="#1e7a46" />
        <rect y="162" width="390" height="2" fill="#17653a" />
      </svg>
      {props.ribbon && (
        <div key={props.ribbon.text} className={`ms-ribbon ${props.ribbon.tone}`}>
          {props.ribbon.text}
          {props.ribbon.sub && <small>{props.ribbon.sub}</small>}
        </div>
      )}
      <div className="ms-strip">
        <span>Att <b>{fmtNum(props.attendance)}</b></span>
        <CrowdSwitch />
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
  const side = (club: string, mine: boolean, align: "left" | "right") => (
    <div className={`flex min-w-0 flex-1 flex-col items-center gap-1 text-center ${align === "left" ? "" : ""}`}>
      <ClubBadge club={club} size={44} className="drop-shadow-[2px_2px_0_rgba(0,0,0,0.5)]" />
      <p className="headline w-full truncate text-lg leading-5 text-[#fffdf4]">{club}</p>
      {mine && <span className="tag bg-[var(--mustard)] text-[#1a1d21]">You</span>}
    </div>
  );
  const pips = [0, 1, 2, 3, 4, 5].map((i) => {
    const done = lm.minute >= (i + 1) * 15;
    const cur = !done && lm.minute >= i * 15;
    return <span key={i} className={`ms-pip ${done ? "on" : cur ? "cur" : ""}`} />;
  });
  return (
    <div className="masthead p-3 text-center">
      <p className="text-xs font-bold uppercase tracking-widest opacity-80">
        {lm.cup ? lm.cup.label : `${M.LEAGUE_NAMES[props.league]} · Matchweek ${props.week + 1}`}
      </p>
      <div className="mt-2 flex items-start gap-1">
        {side(lm.home, lm.userHome, "left")}
        <div className="flex shrink-0 flex-col items-center px-1 pt-1" style={{ minWidth: 112 }}>
          <p className="flex items-center gap-2" aria-label={`Score ${lm.hg} ${lm.ag}`}>
            <Digit n={lm.hg} /><span className="ms-score opacity-60">–</span><Digit n={lm.ag} />
          </p>
          <p className="mt-1 inline-block rounded-sm bg-[#fffdf4] px-2 font-condensed text-lg font-extrabold leading-6 text-[#1a1d21]">
            {Math.min(90, lm.minute)}&prime;
          </p>
          <p className="mt-1 text-[11px] font-bold uppercase tracking-widest text-[var(--mustard)]">{phaseLabel(lm.minute, props.ft)}</p>
        </div>
        {side(lm.away, !lm.userHome, "right")}
      </div>
      <div className="mt-2 flex gap-1" aria-hidden>{pips}</div>
    </div>
  );
}

/* ---------- event icons + feed ---------- */

type IconKind = LiveEvent["kind"] | "card";
function EventIcon(props: { kind: IconKind; size?: number }) {
  const s = props.size ?? 18;
  const common = { width: s, height: s, viewBox: "0 0 20 20", "aria-hidden": true } as const;
  switch (props.kind) {
    case "goal": return (
      <svg {...common}><circle cx="10" cy="10" r="8" fill="#fffdf4" stroke={INK} strokeWidth="1.6" />
        <path d="M10 5.5l3.3 2.4-1.3 3.9H8L6.7 7.9z" fill={INK} />
        <path d="M10 5.5V2M13.3 7.9l3.4-1M12 11.8l2 3M8 11.8l-2 3M6.7 7.9l-3.4-1" stroke={INK} strokeWidth="1.2" /></svg>);
    case "chance": return (
      <svg {...common}><circle cx="10" cy="10" r="7.5" fill="none" stroke={INK} strokeWidth="1.6" />
        <circle cx="10" cy="10" r="3.8" fill="none" stroke={INK} strokeWidth="1.6" /><circle cx="10" cy="10" r="1.3" fill="#c8102e" /></svg>);
    case "injury": return (
      <svg {...common}><rect x="2" y="2" width="16" height="16" rx="3" fill="#c8102e" stroke={INK} strokeWidth="1.4" />
        <path d="M10 5v10M5 10h10" stroke="#fff" strokeWidth="3" /></svg>);
    case "sub": return (
      <svg {...common}><path d="M3 7h11l-3-3.5M17 13H6l3 3.5" fill="none" stroke={INK} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        </svg>);
    case "card": return (
      <svg {...common}><rect x="5" y="2" width="10" height="16" rx="1.5" fill="#f2b705" stroke={INK} strokeWidth="1.5" /></svg>);
    default: return (
      <svg {...common}><circle cx="10" cy="10" r="7.5" fill="none" stroke={INK} strokeWidth="1.6" /><path d="M10 5.5V10l3 2" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" /></svg>);
  }
}

const iconKind = (e: LiveEvent): IconKind => /yellow|red card|booked|sent off/i.test(e.text) ? "card" : e.kind;
const evBg = (e: LiveEvent) =>
  e.kind === "goal" ? (e.side === "user" ? "#d9ecd9" : "#f6d7dc")
  : e.kind === "injury" ? "#f6d7dc" : e.kind === "sub" ? "#f7e8c8" : "var(--surface)";
const stripMin = (t: string) => t.replace(/^\d+'\s*/, "");

export function EventPin(props: { e: LiveEvent }) {
  const { e } = props;
  const title = e.kind === "goal" ? (e.side === "user" ? "Goal for you" : "Goal against") : e.kind === "chance" ? (e.side === "user" ? "Chance" : "They threaten")
    : e.kind === "injury" ? "Injury" : e.kind === "sub" ? "Substitution" : "Latest";
  return (
    <div className="ms-pin ticker-in" style={{ background: evBg(e) }} aria-live="polite">
      <span className="ms-ico" style={{ width: 40, height: 40, background: "#fffdf4" }}><EventIcon kind={iconKind(e)} size={26} /></span>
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

function slotCoords(slots: Pos[], formation: string): { x: number; y: number }[] {
  const idx = (p: Pos) => slots.map((s, i) => (s === p ? i : -1)).filter((i) => i >= 0);
  const out: { x: number; y: number }[] = new Array(slots.length);
  const line = (ids: number[], y: number) => ids.forEach((id, i) => { out[id] = { x: ((i + 1) / (ids.length + 1)) * 100, y }; });
  line(idx("G"), 88);
  line(idx("D"), 68);
  const mids = idx("M");
  if (formation === "4-2-3-1" && mids.length === 5) { line(mids.slice(0, 2), 50); line(mids.slice(2), 34); }
  else line(mids, 44);
  line(idx("F"), formation === "4-2-3-1" ? 15 : 17);
  return out;
}

function ballSpot(lm: LiveMatch): { x: number; y: number } {
  if (lm.minute === 0) return { x: 50, y: 50 };
  const last = lm.events[lm.events.length - 1];
  const jitter = 30 + ((lm.minute * 37 + lm.hg * 11) % 41);
  if (last && last.minute >= lm.minute - 1 && (last.kind === "goal" || last.kind === "chance"))
    return { x: jitter, y: last.side === "user" ? (last.kind === "goal" ? 6 : 13) : (last.kind === "goal" ? 95 : 87) };
  let bal = 0;
  for (const e of lm.events) if (e.minute > lm.minute - 16 && e.kind === "chance") bal += e.side === "user" ? 1 : -1;
  return { x: jitter, y: Math.max(26, Math.min(74, 50 - bal * 10)) };
}

export function PitchView(props: {
  career: Career; lm: LiveMatch; xi: MPlayer[]; selectedId: string | null; selectedOnPitch: boolean;
  canSub: boolean; onTap: (p: MPlayer, onPitch: boolean) => void;
}) {
  const { career: c, lm } = props;
  const st = clubStyle(c.userClub);
  const coords = useMemo(() => slotCoords(M.formationSlots(c.formation), c.formation), [c.formation]);
  const ball = ballSpot(lm);
  const last = [...lm.events].reverse().find((e) => e.kind !== "info");
  const hlId = last && last.side === "user" && last.minute >= lm.minute - 1 && last.kind !== "sub"
    ? props.xi.find((p) => last.text.includes(p.name))?.id : undefined;
  const stripes = Array.from({ length: 10 }, (_, i) => i);
  return (
    <div className="ms-pitch" role="group" aria-label="Your XI">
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
      </svg>
      <span className="ms-pitch-lbl">{c.formation}</span>
      {props.xi.map((p, i) => {
        const pos = coords[i] ?? { x: 50, y: 50 };
        const e = lm.energy[p.id] ?? p.fitness;
        const state: SwapState = !props.selectedId ? null : p.id === props.selectedId ? "selected" : !props.selectedOnPitch ? "target" : "dim";
        const hurt = lm.injuredIds.includes(p.id);
        const cls = `ms-pl ${state === "selected" ? "sel" : state === "target" ? "tgt" : state === "dim" ? "dim" : ""} ${hlId === p.id ? "hl" : ""}`;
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
              {hurt && <span className="ms-hurt" aria-label="injured">+</span>}
            </span>
            <span className="ms-name">{surname(p.name)}</span>
            <span className="ms-en"><i style={{ width: `${Math.round(e)}%`, background: e >= 82 ? "#4fb97f" : e >= 70 ? "#f2b705" : "#e0405a" }} /></span>
          </button>
        );
      })}
      <span className="ms-ball" style={{ left: `${ball.x}%`, top: `${ball.y}%` }} />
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
};

function Dock(props: {
  c: Career; lm: LiveMatch; act: Act; busy: boolean; auto: boolean; setAuto: (b: boolean) => void;
  go: (mins: number) => void; sim: () => void; swap: React.ReactNode;
}) {
  const { c, lm, act, busy } = props;
  const [open, setOpen] = useState(false);
  const playLabel = lm.minute === 0 ? "Kick off" : lm.minute === 45 ? "Second half" : lm.minute >= 89 ? "Full-time whistle" : "Play next 15′";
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
      <div className="flex gap-1.5 pb-safe">
        <button type="button" disabled={busy} className="btn-hard btn-kickoff ms-dbtn play" onClick={() => props.go(15)}>
          {Ico.play}<span>{playLabel}</span>
        </button>
        <button type="button" aria-pressed={props.auto} disabled={busy}
          className={`btn-hard ms-dbtn ${props.auto ? "btn-navy" : "btn-ghost"}`}
          onClick={() => props.setAuto(!props.auto)}>
          {props.auto ? Ico.pause : Ico.auto}<span>{props.auto ? "Pause" : "Auto"}</span>
        </button>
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
  const actRef = useRef(act);
  actRef.current = act;
  const evKey = useRef(0);
  const evTimer = useRef<number | null>(null);
  const ftTimer = useRef<number | null>(null);
  const seen = useRef<{ hg: number; ag: number; inj: number } | null>(null);

  const fire = (e: Omit<SceneEv, "key">, ms = 3600) => {
    if (evTimer.current) window.clearTimeout(evTimer.current);
    setEv({ ...e, key: ++evKey.current });
    evTimer.current = window.setTimeout(() => setEv(null), ms);
  };
  useEffect(() => () => {
    if (evTimer.current) window.clearTimeout(evTimer.current);
    if (ftTimer.current) window.clearTimeout(ftTimer.current);
  }, []);

  // Crowd murmur under the match. It follows the noise level and is silenced by the mute switch.
  const bedVol = lm ? (crowdVolume(lm) - (lm.minute - lastGoalMinute(lm) >= 30 && lm.minute > 0 ? 12 : 0)) : 0;
  useEffect(() => { startCrowd(0.3); return () => stopCrowd(); }, []);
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

  // Auto-play: 15 minutes every few seconds, pausing at half-time.
  const goRef = useRef<(m: number) => void>(() => {});
  useEffect(() => {
    if (!auto) return;
    const t = window.setInterval(() => {
      goRef.current(15);
      if (c.liveMatch?.minute === 45) setAuto(false);
    }, 2800);
    return () => window.clearInterval(t);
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
    if (ft) return;
    if (lm.minute === 0) play("kickoff");
    if (lm.minute >= 89) { finish(); return; }
    if (lm.minute + mins >= 90) {
      act((cc) => M.advanceLiveMatch(cc, 89 - (cc.liveMatch?.minute ?? 0)));
      beat();
    } else act((cc) => M.advanceLiveMatch(cc, mins));
  };
  const finish = () => { setAuto(false); setFt(true); play("fulltime"); fire({ kind: "roar", side: "all" }, 2600);
    ftTimer.current = window.setTimeout(() => actRef.current((cc) => M.advanceLiveMatch(cc, 1)), 1800); };
  const beat = finish;
  goRef.current = go;
  const sim = () => { setAuto(false); play("fulltime"); act((cc) => M.advanceLiveMatch(cc, 90)); };

  let ribbon: { text: string; sub?: string; tone: "good" | "bad" | "neutral" } | null = null;
  if (ft) ribbon = { text: "Full time", sub: `${lm.home} ${lm.hg}–${lm.ag} ${lm.away}`, tone: "neutral" };
  else if (ev?.kind === "goal") ribbon = ev.user ? { text: "Goal!", sub: ev.scorer, tone: "good" } : { text: "They score", sub: ev.scorer, tone: "bad" };
  else if (lm.minute === 0) ribbon = { text: "Teams out", sub: "Kick-off when you are ready", tone: "neutral" };
  else if (lm.minute === 45 && !ev) ribbon = { text: "Half-time", tone: "neutral" };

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
    <section className="mt-4 space-y-3" aria-label="Live match">
      <ScoreBoard lm={lm} league={league} week={c.week} userClub={c.userClub} ft={ft} />
      <div className="ms-card">
        <StadiumScene home={lm.home} away={lm.away} attendance={attendance} volume={volume} ev={ev} quiet={quiet} ribbon={ribbon} />
      </div>
      {pinned && <EventPin e={pinned} />}
      {lm.minute === 45 && !ft && <HalfTimePanel c={c} lm={lm} />}

      <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
        <span className="pill">{c.formation}</span>
        <span className="pill">{c.mentality}</span>
        <span className="pill">{c.pressing} press</span>
        <span className="pill">{subsLeft}/{lm.maxSubs} subs</span>
      </div>
      <div ref={pitchRef}><PitchView career={c} lm={lm} xi={xi} selectedId={selectedId} selectedOnPitch={selectedOnPitch} canSub={canSub} onTap={tap} /></div>
      <div ref={benchRef}>
        <h3 className="headline text-xl">Bench</h3>
        <p className="mb-1.5 text-sm text-[var(--dim)]">
          {canSub ? "Tap a player on the pitch, then a bench player to swap." : "No substitutions left."}
        </p>
        <BenchRow bench={bench} lm={lm} selectedId={selectedId} selectedOnPitch={selectedOnPitch} canSub={canSub} onTap={tap} />
      </div>
      <div>
        <h3 className="headline text-xl">Match feed</h3>
        <div className="mt-1.5"><EventFeed events={events.slice(1)} /></div>
      </div>
      <Dock c={c} lm={lm} act={act} busy={ft} auto={auto} setAuto={setAuto} go={go} sim={sim} swap={swap} />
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
        ribbon={{ text: userHome ? "At home" : "Away day", sub: `${f.home} v ${f.away}`, tone: "neutral" }} />
    </div>
  );
}
