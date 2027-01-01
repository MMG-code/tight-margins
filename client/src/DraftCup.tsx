import { PlayerPhoto } from "./PlayerPhoto";
import { CardReveal } from "./CardReveal";
import { CountUp } from "./Motion";
import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ClubBadge } from "./Badge";
import { CORE_LEAGUES, ERA_PACKS, extraReady, loadExtraLeagues } from "./game";
import { LeaguePicker, sameLeagues, useLeagueData, useLeaguePool } from "./LeaguePicker";
import {
  BOOSTS, FORMATIONS, LEVELS, TOTAL_ROUNDS, boostById, chemistryOf, newCup, packSize, pickCard, playRound, rand, rateTeam,
  leaguesOf, reroll, roundName, seedFromString, startingRerolls, usesExtraLeagues, userGoals, userMatches, userOpponent,
  type Boost, type Card, type CupConfig, type CupState, type FormationId, type Level, type Lines, type MatchLog, type MatchResult, type Pos, type Team, decodeCup, encodeCup } from "./draftcup";
import { awardMany, evaluateCup, recordCupMetrics, recordMetric, unlockedIds } from "./achievements";
import { holdMusic, play, readyLines, say, startCrowd, stopCrowd } from "./sound";
import { SoundToggle } from "./SoundToggle";
import { ART } from "./art";
import { cupBeat } from "./beats";
import "./draftcup.css";
import { cupNarrative, type CupMatchBeat } from "./cupnarrative";
import { dailyShareHeader, dailyStats, loadRecord, recordDaily } from "./daily";

const DraftCup2P = lazy(() => import("./DraftCup2P"));
const TWOP_KEY = "tm-draftcup-2p-v1";
/** A saved two-player game that is not finished, for the resume card. */
function twoPSummary(): { label: string } | null {
  try {
    const raw = localStorage.getItem(TWOP_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as { v?: number; phase?: string; cfg?: { names?: string[] }; teams?: unknown[][] };
    if (!s || s.v !== 1 || !s.cfg?.names || s.phase === "done") return null;
    const n = (s.teams?.[0]?.length ?? 0) + (s.teams?.[1]?.length ?? 0);
    return { label: `${s.cfg.names[0]} v ${s.cfg.names[1]} \u00B7 ${s.phase === "draft" ? `${n} of 22 picks` : "match time"}` };
  } catch { return null; }
}

// ------------------------------------------------------------------ helpers
const SAVE_KEY = "tm-draftcup-v1";
const HIST_KEY = "tm-draftcup-history-v1";
const POSL: Record<Pos, string> = { G: "GK", D: "DEF", M: "MID", F: "ATT" };
export const POSFULL: Record<Pos, string> = { G: "goalkeeper", D: "defender", M: "midfielder", F: "forward" };
const LINES: [keyof Lines, string][] = [["G", "GK"], ["D", "DEF"], ["M", "MID"], ["F", "ATT"]];
const TIER_LABEL = { common: "Common", rare: "Rare", star: "Star", icon: "Icon" } as const;
export const ERA_LABEL = (id: string) => (id === "all" ? "All eras" : ERA_PACKS.find((p) => p.id === id)?.label ?? id);
const LEVEL_IDS: Level[] = [1, 2, 3, 4, 5];
const FORMATION_IDS = Object.keys(FORMATIONS) as FormationId[];
export const vars = (o: Record<string, string | number>) => o as CSSProperties;
export const seasonLabel = (n: number) => `${n}/${String((n + 1) % 100).padStart(2, "0")}`;
const PARTICLES = new Set(["de", "van", "von", "da", "di", "dos", "le", "el", "al", "ter", "ten", "der", "du", "la", "del"]);
export function surname(n: string): string {
  const w = n.trim().split(/\s+/);
  if (w.length <= 1) return n;
  let i = w.length - 1;
  while (i > 0 && PARTICLES.has(w[i - 1]!.toLowerCase())) i--;
  return w.slice(i).join(" ");
}
export const rnd = (n: number) => Math.round(n);
const todayIso = () => new Date().toISOString().slice(0, 10);

function loadSave(): CupState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as CupState;
    if (!s || s.v !== 1 || !s.cfg || !Array.isArray(s.team) || !s.phase) return null;
    return s;
  } catch { return null; }
}
function writeSave(s: CupState | null) {
  try {
    if (s) localStorage.setItem(SAVE_KEY, JSON.stringify({ ...s, savedAt: Date.now() }));
    else localStorage.removeItem(SAVE_KEY);
  } catch { /* storage full or blocked */ }
}
interface HistItem { id: string; at: string; level: Level; size: number; result: string; won: boolean }
function loadHist(): HistItem[] {
  try { const a = JSON.parse(localStorage.getItem(HIST_KEY) ?? "[]"); return Array.isArray(a) ? (a as HistItem[]) : []; } catch { return []; }
}
function pushHist(it: HistItem) {
  try {
    const list = loadHist();
    if (list.some((x) => x.id === it.id)) return;
    localStorage.setItem(HIST_KEY, JSON.stringify([it, ...list].slice(0, 20)));
  } catch { /* ignore */ }
}

function dailyConfig(date: string): CupConfig {
  const seed = seedFromString(`draftcup-${date}`);
  const r = { r: seed };
  const ids = ERA_PACKS.map((p) => p.id);
  const cupEra = ["all", ...ids][Math.floor(rand(r) * (ids.length + 1))]!;
  const n = 1 + Math.floor(rand(r) * 3);
  const bag = [...ids];
  const draftEras: string[] = [];
  for (let i = 0; i < n; i++) draftEras.push(bag.splice(Math.floor(rand(r) * bag.length), 1)[0]!);
  const level = (2 + Math.floor(rand(r) * 3)) as Level;
  const formation = FORMATION_IDS[Math.floor(rand(r) * FORMATION_IDS.length)]!;
  return { seed, cupEra, draftEras, level, size: 8, formation, daily: date, fair: true };
}

function resultLabel(s: CupState): string {
  return s.champion ? "Champions" : `Out in the ${roundName(s.cfg.size, s.eliminatedIn ?? 0)}`;
}
function squaresOf(s: CupState): ("w" | "p" | "l" | "n")[] {
  const ms = userMatches(s);
  return Array.from({ length: TOTAL_ROUNDS(s.cfg.size) }, (_, i) => {
    const m = ms[i];
    return !m ? "n" : m.winner === "you" ? (m.pens ? "p" : "w") : "l";
  });
}
function narrativeOf(s: CupState) {
  const beats: CupMatchBeat[] = userMatches(s).map((m) => {
    const side = m.home === "you" ? 0 : 1;
    const oppId = side === 0 ? m.away : m.home;
    const [gf, ga] = userGoals(m);
    const scorers = new Map<string, number>();
    for (const e of m.goalEvents) if (e.side === side) scorers.set(e.scorer, (scorers.get(e.scorer) ?? 0) + 1);
    const top = [...scorers.entries()].sort((a, b) => b[1] - a[1])[0];
    // Match logs store boost and strength from the home/away sides, not
    // from the user's seat. Flip both when the player is the away team.
    const userBoostId = side === 0 ? m.boost : m.oppBoost;
    const userStr = side === 0 ? m.userStrength : m.oppStrength;
    const oppStr = side === 0 ? m.oppStrength : m.userStrength;
    return {
      roundName: roundName(s.cfg.size, m.round),
      opponent: s.teams[oppId]?.name ?? "the opposition",
      gf, ga,
      pens: m.pens ? (side === 0 ? m.pens : [m.pens[1], m.pens[0]]) : undefined,
      extraTime: m.extraTime,
      goalOrder: [...m.goalEvents].sort((a, b) => a.min - b.min).map((e) => (e.side === side ? 0 : 1) as 0 | 1),
      topScorer: top?.[0], topScorerGoals: top?.[1],
      boostLabel: userBoostId ? boostById(userBoostId)?.label : undefined,
      strengthGap: oppStr !== undefined && userStr !== undefined ? oppStr - userStr : undefined,
    };
  });
  return cupNarrative({
    size: s.cfg.size, levelLabel: LEVELS[s.cfg.level].label,
    champion: s.champion === "you",
    eliminatedIn: s.eliminatedIn !== undefined ? roundName(s.cfg.size, s.eliminatedIn) : undefined,
    matches: beats,
    boostsUsed: s.userBoostsUsed.map((b) => boostById(b)?.label ?? b),
    daily: s.cfg.daily,
  });
}
function shareText(s: CupState): string {
  const sq = squaresOf(s).map((x) => (x === "w" ? "\u{1F7E9}" : x === "p" ? "\u{1F7E8}" : x === "l" ? "\u{1F7E5}" : "\u2B1C")).join("");
  const head = s.cfg.daily ? `${dailyShareHeader(s.cfg.daily, "cup", loadRecord())}\n` : "";
  return `${head}Tight Margins Draft Cup \u00B7 ${LEVELS[s.cfg.level].label} \u00B7 ${resultLabel(s)} \u00B7 ${sq}\n${narrativeOf(s).shareLine}`;
}
export async function copyText(t: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(t); return true; } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = t; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch { return false; }
  }
}

export function boostedLines(team: Team, b: Boost): Lines {
  const l: Lines = { ...team.rating.lines };
  for (const k of Object.keys(b.mod) as (keyof Lines)[]) l[k] += b.mod[k] ?? 0;
  if (b.fx === "captain") {
    const best = [...team.cards].sort((x, y) => y.rating - x.rating)[0];
    if (best) l[best.pos] += 4;
  }
  return l;
}

// ------------------------------------------------------------------ small pieces
export const FormationDots = memo(function FormationDots({ id, size = 56 }: { id: FormationId; size?: number }) {
  const slots = FORMATIONS[id]!.slots;
  const rows: Record<Pos, number> = { G: 0, D: 0, M: 0, F: 0 };
  slots.forEach((p) => { rows[p]++; });
  const idx: Record<Pos, number> = { G: 0, D: 0, M: 0, F: 0 };
  const Y: Record<Pos, number> = { F: 7, M: 19, D: 31, G: 41 };
  return (
    <svg width={size} height={size * 0.78} viewBox="0 0 60 47" aria-hidden="true">
      <rect x="0.75" y="0.75" width="58.5" height="45.5" rx="3" fill="none" stroke="currentColor" strokeWidth="1.5" opacity="0.5" />
      {slots.map((p, i) => {
        const k = idx[p]++;
        return <circle key={i} cx={((k + 1) / (rows[p] + 1)) * 60} cy={Y[p]} r="3.1" fill="currentColor" />;
      })}
    </svg>
  );
});

const TIER_FILL = {
  common: { f: "#fffdf4", t: "#1a1d21" },
  rare: { f: "#1d4e89", t: "#ffffff" },
  star: { f: "#f2b705", t: "#1a1d21" },
  icon: { f: "#c8102e", t: "#ffffff" },
} as const;

function layoutFor(f: FormationId) {
  const slots = FORMATIONS[f]!.slots;
  const rows: Record<Pos, number[]> = { G: [], D: [], M: [], F: [] };
  slots.forEach((p, i) => rows[p].push(i));
  const Y: Record<Pos, number> = { F: 12, M: 31, D: 50, G: 70 };
  return slots.map((p, i) => ({ x: ((rows[p].indexOf(i) + 1) / (rows[p].length + 1)) * 100, y: Y[p], pos: p }));
}

export const Pitch = memo(function Pitch(props: { team: Card[]; formation: FormationId; active?: number; preview?: Card }) {
  const spots = useMemo(() => layoutFor(props.formation), [props.formation]);
  return (
    <svg className="dc-pitch" viewBox="0 0 100 86" role="img" aria-label={`Pitch, ${props.team.length} of 11 signed, formation ${props.formation}`}>
      {Array.from({ length: 8 }, (_, i) => <rect key={i} x="0" y={i * 10.75} width="100" height="10.75" fill={i % 2 ? "#1a6d3e" : "#1e7a46"} />)}
      <g fill="none" stroke="#fffdf4" strokeOpacity="0.55" strokeWidth="0.5">
        <rect x="3" y="3" width="94" height="80" />
        <rect x="24" y="63" width="52" height="20" />
        <rect x="38" y="75" width="24" height="8" />
        <path d="M38 3 A12 12 0 0 0 62 3" />
        <line x1="3" y1="3" x2="97" y2="3" />
      </g>
      {spots.map((s, i) => {
        const c = props.team[i];
        const isActive = props.active === i;
        const pv = isActive ? props.preview : undefined;
        const shown = c ?? pv;
        const col = shown ? TIER_FILL[shown.tier] : null;
        return (
          <g key={i} transform={`translate(${s.x} ${s.y})`}>
            {isActive && <circle className="dc-ring" r="7.4" fill="none" stroke="#f2b705" strokeWidth="1.3" />}
            <circle r="5.6" fill={col ? col.f : "rgba(10,40,24,0.55)"} stroke={col ? "#1a1d21" : "#fffdf4"} strokeWidth={col ? 0.9 : 0.6}
              strokeDasharray={col ? undefined : "1.6 1.2"} opacity={c ? 1 : pv ? 0.8 : 1} />
            {shown ? (
              <>
                <text y="1.9" textAnchor="middle" fontSize="5.6" fontWeight="800" fill={col!.t} fontFamily="'Barlow Condensed', sans-serif">{shown.rating}</text>
                <text y="10.8" textAnchor="middle" fontSize="4.6" fontWeight="700" fill="#fffdf4" stroke="#10351f" strokeWidth="1.05" paintOrder="stroke" fontFamily="'Barlow', sans-serif">
                  {surname(shown.name).slice(0, 11)}
                </text>
              </>
            ) : (
              <text y="1.3" textAnchor="middle" fontSize="4.2" fontWeight="800" fill="#fffdf4" fontFamily="'Barlow Condensed', sans-serif">{POSL[s.pos]}</text>
            )}
          </g>
        );
      })}
    </svg>
  );
});

export const PlayerCard = memo(function PlayerCard(props: { card: Card; i: number; selected: boolean; chem: number; wide: boolean; onSelect: (i: number) => void }) {
  const { card: c } = props;
  return (
    <button type="button" aria-pressed={props.selected}
      aria-label={`Open ${c.name}, rated ${c.rating}, ${TIER_LABEL[c.tier]} ${POSFULL[c.pos]} from ${c.club}, ${seasonLabel(c.season)}, age ${c.age}`}
      className={`dc-card tier-${c.tier}${props.selected ? " is-sel" : ""}${props.wide ? " wide" : ""}`}
      style={vars({ "--i": props.i })} onClick={() => props.onSelect(props.i)}>
      <span className="dc-card-top">
        <span className="dc-rate dc-condensed">{c.rating}</span>
        <PlayerPhoto name={c.name} id={c.pid} pos={c.pos} club={c.club} variant="avatar" size={40} />
        <span className="dc-card-side">
          <span className="dc-pos dc-condensed">{POSL[c.pos]}</span>
          <span className="dc-tier">{TIER_LABEL[c.tier]}</span>
        </span>
      </span>
      <span className="dc-name dc-condensed">{c.name}</span>
      <span className="dc-club"><ClubBadge club={c.club} size={16} /><span>{c.club}</span></span>
      <span className="dc-sub">{seasonLabel(c.season)} &middot; Age {c.age} &middot; {c.nat}</span>
      {props.chem > 0 && <span className="dc-chemup">+{props.chem.toFixed(1)} chem</span>}
    </button>
  );
});

export function Section(props: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="panel dc-pad">
      <h3 className="dc-card-h headline">{props.title}</h3>
      {props.hint && <p className="dc-hint" style={{ marginBottom: 8 }}>{props.hint}</p>}
      {props.children}
    </section>
  );
}

export function TopBar(props: { title: string; onBack: () => void; right?: ReactNode; back?: string }) {
  return (
    <div className="dc-top">
      <button type="button" className="chip dc-iconbtn" onClick={props.onBack} aria-label={props.back ?? "Back"}>&lsaquo; {props.back ?? "Back"}</button>
      <h1 className="headline">{props.title}</h1>
      {props.right}
      <SoundToggle />
    </div>
  );
}

export function ModeToggle(props: { mode: "solo" | "two"; onSolo: () => void; onTwo: () => void }) {
  return (
    <div className="dc-grid2" role="group" aria-label="Game mode">
      <button type="button" className="chip dc-chip" aria-pressed={props.mode === "solo"} onClick={props.onSolo}>Solo cup</button>
      <button type="button" className="chip dc-chip" aria-pressed={props.mode === "two"} onClick={props.onTwo}>Two players</button>
    </div>
  );
}

export function LinesRow({ lines, has = true }: { lines: Lines; has?: boolean }) {
  return (
    <div className="dc-lines">
      {LINES.map(([k, l]) => <div key={k}><b className="dc-condensed">{has ? rnd(lines[k]) : "-"}</b><span>{l}</span></div>)}
    </div>
  );
}

// ------------------------------------------------------------------ setup
function Setup(props: {
  challenge?: CupConfig; onDismissChallenge?: () => void;
  saved: CupState | null; hist: HistItem[]; onStart: (cfg: CupConfig) => void; onResume: () => void; onBack: () => void;
  onTwo: () => void; twoSaved: { label: string } | null; busy: string | null;
  onCredits?: () => void;
}) {
  const [step, setStep] = useState(0);
  const [cupEra, setCupEra] = useState("all");
  const [draftEras, setDraftEras] = useState<string[]>(ERA_PACKS.map((p) => p.id));
  const [level, setLevel] = useState<Level>(3);
  const [size, setSize] = useState<8 | 16>(8);
  const [formation, setFormation] = useState<FormationId>("4-4-2");
  const [leagues, setLeaguesRaw] = useState<string[]>([...CORE_LEAGUES]);
  const data = useLeagueData(leagues, setLeaguesRaw);
  const setLeagues = (l: string[]) => { data.clearFailed(); setLeaguesRaw(l); };
  const oppEras = useMemo(() => (cupEra === "all" ? ERA_PACKS.map((p) => p.id) : [cupEra]), [cupEra]);
  const pool = useLeaguePool(draftEras, leagues, data.status, oppEras);
  const daily = useMemo(() => dailyConfig(todayIso()), []);
  const dailyRecord = useMemo(loadRecord, []);
  const dailyDone = dailyRecord.days[todayIso()]?.cup;
  const dailyStreak = dailyStats(dailyRecord, todayIso()).streak;
  const probe = { draftEras } as CupConfig;
  const big = draftEras.length >= 3;
  const toggleEra = (id: string) => setDraftEras((cur) => cur.includes(id) ? (cur.length > 1 ? cur.filter((x) => x !== id) : cur) : [...cur, id]);
  const start = () => props.onStart({
    seed: (Math.random() * 4294967296) >>> 0, cupEra, draftEras, level, size, formation,
    ...(sameLeagues(leagues, CORE_LEAGUES) ? {} : { leagues }),
  });
  const steps = ["Eras", "Level", "Shape"];
  const sv = props.saved;
  return (
    <div className="dc-stack">
      <TopBar title="Draft Cup" onBack={props.onBack} back="Menu" />
      <div className="dc-hero">
        <h2 className="headline dc-condensed">Draft it. Win it.</h2>
        <p>Pick an XI from packs of cards across the eras, then beat a knockout cup of AI sides. Or draft against a friend.</p>
      </div>
      <ModeToggle mode="solo" onSolo={() => undefined} onTwo={props.onTwo} />
      {props.twoSaved && (
        <button type="button" className="ticket dc-resume" onClick={props.onTwo} aria-label="Resume your saved two-player game">
          <span style={{ flex: 1, minWidth: 0 }}>
            <span className="dc-cap">Resume two players</span><br />
            <b className="dc-condensed" style={{ fontSize: 20 }}>{props.twoSaved.label}</b>
          </span>
          <span className="tag tag-mustard">Continue</span>
        </button>
      )}
      {sv && sv.phase !== "done" && (
        <button type="button" className="ticket dc-resume" onClick={props.onResume} aria-label="Resume your saved cup">
          <span style={{ flex: 1, minWidth: 0 }}>
            <span className="dc-cap">Resume</span><br />
            <b className="dc-condensed" style={{ fontSize: 20 }}>
              {sv.phase === "draft" ? `Drafting ${sv.slotIdx} of 11` : roundName(sv.cfg.size, sv.round)} &middot; {LEVELS[sv.cfg.level].label}
            </b>
          </span>
          <span className="tag tag-mustard">{props.busy ?? "Continue"}</span>
        </button>
      )}
      {props.challenge && (
        <section className="panel dc-pad" aria-label="Cup challenge from a link" style={{ background: "linear-gradient(180deg, rgba(240,180,41,0.18), var(--surface))" }}>
          <p className="dc-cap" style={{ margin: 0 }}>Cup challenge</p>
          <b className="dc-condensed" style={{ fontSize: 22 }}>
            {LEVELS[props.challenge.level].label} &middot; {props.challenge.size} teams &middot; {props.challenge.formation}
          </b>
          <p style={{ margin: "4px 0 8px", fontSize: 14 }}>
            {props.challenge.draftEras.map(ERA_LABEL).join(", ")}. Same packs and opponents as whoever sent it.
            {props.saved && props.saved.phase !== "done" ? " Starting it replaces your saved cup." : ""}
          </p>
          <div className="dc-row">
            <button type="button" className="btn-hard btn-sign dc-btn" onClick={() => { props.onStart(props.challenge!); props.onDismissChallenge?.(); }}>Play this cup</button>
            <button type="button" className="btn-hard btn-ghost dc-btn" onClick={props.onDismissChallenge}>Not now</button>
          </div>
        </section>
      )}
      <button type="button" className="ticket dc-resume" onClick={() => props.onStart(daily)} aria-label="Play today's Daily Cup">
        <span style={{ flex: 1, minWidth: 0 }}>
          <span className="dc-cap">Daily Cup &middot; {todayIso()}{dailyStreak > 1 ? ` \u00B7 ${dailyStreak}-day streak` : ""}</span><br />
          <b className="dc-condensed" style={{ fontSize: 18 }}>
            {LEVELS[daily.level].label} &middot; {daily.formation} &middot;{" "}
            {daily.draftEras.map((id, i) => (
              <span key={id} className="dc-nowrap">{i ? ", " : ""}{ERA_LABEL(id)}</span>
            ))}
          </b><br />
          <span style={{ fontSize: 13 }}>{dailyDone ? `Done today: ${dailyDone.label}. Replay for fun — your first result counts.` : "Same packs and opponents for everyone today. One result counts."}</span>
        </span>
        <span className="tag tag-mustard">{dailyDone ? "Replay" : "Play"}</span>
      </button>

      <div className="dc-steps" role="tablist" aria-label="Cup setup steps">
        {steps.map((s, i) => (
          <button key={s} type="button" role="tab" className="chip dc-step" aria-current={i === step ? "step" : undefined}
            aria-selected={i === step} aria-label={`Step ${i + 1}, ${s}`} onClick={() => setStep(i)}>{i + 1}. {s}</button>
        ))}
      </div>

      {step === 0 && (
        <>
          <Section title="Opponents come from" hint="The era the AI clubs draft from.">
            <div className="dc-grid3">
              {["all", ...ERA_PACKS.map((p) => p.id)].map((id) => (
                <button key={id} type="button" className="chip dc-chip" aria-pressed={cupEra === id} onClick={() => setCupEra(id)}>{ERA_LABEL(id)}</button>
              ))}
            </div>
          </Section>
          <Section title="You draft from" hint="Pick one or more eras. Mix them freely.">
            <div className="dc-grid3">
              {ERA_PACKS.map((p) => (
                <button key={p.id} type="button" className="chip dc-chip" aria-pressed={draftEras.includes(p.id)} onClick={() => toggleEra(p.id)}>{p.label}</button>
              ))}
              <button type="button" className="chip dc-chip" aria-pressed={draftEras.length === ERA_PACKS.length}
                onClick={() => setDraftEras(ERA_PACKS.map((p) => p.id))}>All eras</button>
            </div>
            <div className={`dc-note${big ? " on" : ""}`} aria-live="polite">
              {packSize(probe)}-card packs and {startingRerolls(probe)} rerolls{big ? ". Three or more eras earns the bonus." : ". Pick 3 or more eras for 6 cards and 1 extra reroll."}
            </div>
          </Section>
          <Section title="Leagues" hint="Tap to include or leave out. At least one stays on.">
            <LeaguePicker leagues={leagues} onChange={setLeagues} status={data.status} failed={data.failed} total={pool.total} warning={pool.warning} />
          </Section>
        </>
      )}

      {step === 1 && (
        <Section title="Difficulty" hint="How sharp the AI drafters are.">
          <div className="dc-stack" style={{ gap: 10 }}>
            {LEVEL_IDS.map((l) => (
              <button key={l} type="button" className="dc-level" aria-pressed={level === l} onClick={() => setLevel(l)} aria-label={`Level ${l}, ${LEVELS[l].label}`}>
                <span className="num dc-condensed">{l}</span>
                <span><span className="lab dc-condensed">{LEVELS[l].label}</span><br /><span className="blu">{LEVELS[l].blurb}</span></span>
                <span className="dc-pips" aria-hidden="true">{LEVEL_IDS.map((p) => <i key={p} className={p <= l ? "on" : ""} />)}</span>
              </button>
            ))}
          </div>
          <h3 className="dc-card-h headline" style={{ marginTop: 14 }}>Cup size</h3>
          <div className="dc-grid2">
            {([8, 16] as const).map((n) => (
              <button key={n} type="button" className="chip dc-chip" aria-pressed={size === n} onClick={() => setSize(n)}>{n} teams &middot; {Math.log2(n)} rounds</button>
            ))}
          </div>
        </Section>
      )}

      {step === 2 && (
        <Section title="Formation" hint="Your shape sets the slots you draft.">
          <div className="dc-grid3">
            {FORMATION_IDS.map((f) => (
              <button key={f} type="button" className="chip dc-chip dc-form" aria-pressed={formation === f} onClick={() => setFormation(f)} aria-label={`Formation ${f}`}>
                <FormationDots id={f} /><b className="dc-condensed">{f}</b>
              </button>
            ))}
          </div>
          <div className="dc-note" style={{ marginTop: 12 }}>
            {LEVELS[level].label} &middot; {size} teams &middot; {formation} &middot; vs {ERA_LABEL(cupEra)}
          </div>
        </Section>
      )}

      <div className="dc-row">
        {step > 0 && <button type="button" className="btn-hard btn-ghost dc-btn" onClick={() => setStep(step - 1)} aria-label="Previous step">Back</button>}
        {step < 2
          ? <button type="button" className="btn-hard btn-navy dc-btn" onClick={() => setStep(step + 1)} aria-label="Next step">Next</button>
          : <button type="button" className="btn-hard btn-sign dc-btn" onClick={start} disabled={!pool.ok} aria-label="Start the draft">
            {pool.counting ? "Loading leagues" : "Start draft"}
          </button>}
      </div>
      {step === 2 && pool.warning && <div className="dc-note warn" role="alert">{pool.warning}</div>}

      {props.onCredits && (
        <p className="dc-photo-credits">
          <button type="button" className="hb-credits-link" onClick={props.onCredits}>Photo credits</button>
          <span> Player face photos, authors and licences.</span>
        </p>
      )}

      {props.hist.length > 0 && (
        <section className="panel dc-pad">
          <h3 className="dc-card-h headline">Recent cups</h3>
          {props.hist.slice(0, 5).map((h) => (
            <div key={h.id} className="dc-hist"><span>{LEVELS[h.level].label} &middot; {h.size} teams</span><b style={{ color: h.won ? "var(--profit)" : "var(--loss)" }}>{h.result}</b></div>
          ))}
        </section>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ draft
/** What the draft screen needs. A CupState fits, and so does a two-player turn. */
export interface DraftView { cfg: { formation: FormationId }; team: Card[]; pack: Card[]; slotIdx: number; rerolls: number }
export function Draft(props: { cup: DraftView; onPick: (i: number) => void; onReroll: () => void; onMenu: () => void; title?: string; badge?: string; menuLabel?: string }) {
  const { cup } = props;
  const pos = FORMATIONS[cup.cfg.formation]!.slots[cup.slotIdx]!;
  const packKey = `${props.badge ?? ""}:${cup.slotIdx}:${cup.rerolls}`;
  const [selState, setSel] = useState<{ k: string; i: number } | null>(null);
  const [revealState, setReveal] = useState<{ k: string; i: number } | null>(null);
  const sel = selState?.k === packKey ? selState.i : null;
  const reveal = revealState?.k === packKey ? revealState.i : null;
  const onSelect = useCallback((i: number) => {
    play("flip");
    setSel({ k: packKey, i });
    setReveal({ k: packKey, i });
  }, [packKey]);
  const cur = useMemo(() => rateTeam(cup.team), [cup.team]);
  const curBonus = chemistryOf(cup.team).bonus;
  const chems = useMemo(() => cup.pack.map((c) => Math.max(0, Math.round((chemistryOf([...cup.team, c]).bonus - curBonus) * 10) / 10)), [cup.pack, cup.team, curBonus]);
  const selCard = sel != null ? cup.pack[sel] : undefined;
  const prevBonus = selCard ? chemistryOf([...cup.team, selCard]).bonus : curBonus;
  const has = cup.team.length > 0;
  const lastStart = cup.pack.length % 2 === 1;
  return (
    <div className="dc-stack">
      <TopBar title={props.title ?? `Pick ${cup.slotIdx + 1} of 11`} onBack={props.onMenu} back={props.menuLabel ?? "Menu"}
        right={<span className="tag tag-mustard" style={{ fontSize: 13, lineHeight: "26px" }}>{props.badge ?? LEVELS[(cup as unknown as CupState).cfg.level].label}</span>} />
      <Pitch team={cup.team} formation={cup.cfg.formation} active={cup.slotIdx} preview={selCard} />
      <section className="panel dc-pad" aria-label="Chemistry and lines">
        <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
          <span className="dc-cap">Chemistry</span>
          <b className="dc-condensed" style={{ fontSize: 22 }}>+{cur.chemistry.toFixed(1)}</b>
          {selCard && prevBonus > curBonus && <b className="tag tag-mustard">+{(prevBonus - curBonus).toFixed(1)} with pick</b>}
          <span style={{ marginLeft: "auto" }} className="dc-cap">Team {has ? rnd(cur.overall) : "-"}</span>
        </div>
        <div className="dc-meter" style={{ marginTop: 6 }} aria-label={`Chemistry ${cur.chemistry} of 6`}>
          {Array.from({ length: 6 }, (_, i) => <i key={i} className={cur.chemistry >= i + 1 ? "on" : prevBonus >= i + 1 ? "pre" : ""} />)}
        </div>
        {cur.chemNotes.length > 0 && <div>{cur.chemNotes.map((n) => <span key={n} className="dc-chem-tag">{n}</span>)}</div>}
        <LinesRow lines={cur.lines} has={has} />
      </section>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <h2 className="headline dc-condensed" style={{ margin: 0, fontSize: 26, flex: 1 }}>Sign a {POSFULL[pos]}</h2>
        <button type="button" className="btn-hard btn-navy dc-btn dc-sm" disabled={cup.rerolls <= 0} onClick={() => { play("flip"); props.onReroll(); }}
          aria-label={`Reroll the pack, ${cup.rerolls} left`}>Reroll &middot; {cup.rerolls}</button>
      </div>
      <div className="dc-pack" key={packKey}>
        {cup.pack.map((c, i) => (
          <PlayerCard key={c.id} card={c} i={i} selected={sel === i} chem={chems[i] ?? 0} wide={lastStart && i === cup.pack.length - 1} onSelect={onSelect} />
        ))}
      </div>
      <div className="dc-bar">
        <button type="button" className="btn-hard btn-sign dc-btn" disabled={sel == null} onClick={() => sel != null && props.onPick(sel)}
          aria-label={selCard ? `Sign ${selCard.name}` : "Select a player to sign"}>
          {selCard ? `Sign ${surname(selCard.name)}` : "Tap a card to open it"}
        </button>
      </div>
      {reveal != null && cup.pack[reveal] && (
        <CardReveal
          card={cup.pack[reveal]!}
          chem={chems[reveal] ?? 0}
          onDismiss={() => setReveal(null)}
          onSign={() => { const i = reveal; setReveal(null); props.onPick(i); }}
        />
      )}
    </div>
  );
}

// ------------------------------------------------------------------ bracket
const Bracket = memo(function Bracket({ cup }: { cup: CupState }) {
  const total = TOTAL_ROUNDS(cup.cfg.size);
  const scroller = useRef<HTMLDivElement>(null);
  const resMap = useMemo(() => {
    const m = new Map<string, MatchResult>();
    for (const r of cup.results) m.set(`${r.round}:${r.home}:${r.away}`, r);
    return m;
  }, [cup.results]);
  useEffect(() => {
    const el = scroller.current;
    const col = el?.querySelector<HTMLElement>(`[data-round="${cup.round}"]`);
    if (el && col) el.scrollLeft = Math.max(0, col.offsetLeft - 14);
  }, [cup.round, cup.phase]);
  const cols = [];
  for (let r = 0; r < total; r++) {
    const ids = cup.bracket[r];
    const matches = cup.cfg.size / Math.pow(2, r + 1);
    const ties = [];
    for (let m = 0; m < matches; m++) {
      const a = ids?.[2 * m], b = ids?.[2 * m + 1];
      const res = a && b ? resMap.get(`${r}:${a}:${b}`) : undefined;
      const row = (id: string | undefined, side: 0 | 1) => {
        if (!id) return <div key={side} className="dc-team tbd"><span className="nm">To be decided</span></div>;
        const t = cup.teams[id]!;
        const goals = res ? res.goals[side] : undefined;
        const won = res ? res.winner === id : false;
        return (
          <div key={side} className={`dc-team${t.user ? " me" : ""}${res ? (won ? " won" : " lost") : ""}`}>
            <ClubBadge club={t.name} size={14} /><span className="nm">{t.name}</span>
            {goals != null && <span className="sc">{goals}{res?.pens ? <small>({res.pens[side]})</small> : null}</span>}
          </div>
        );
      };
      ties.push(<div key={m} className="dc-tie">{row(a, 0)}{row(b, 1)}</div>);
    }
    cols.push(
      <div key={r} className={`dc-bcol${r === total - 1 ? " last" : ""}`} data-round={r}>
        <div className={`dc-bhead${r === cup.round && cup.phase === "bracket" ? " now" : ""}`}>{roundName(cup.cfg.size, r)}</div>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-around", gap: 6 }}>{ties}</div>
      </div>,
    );
  }
  return (
    <div className="dc-bwrap" ref={scroller} role="group" aria-label="Cup bracket, scrolls sideways">
      <div className="dc-bcols">{cols}</div>
    </div>
  );
});

function Scout({ me, opp }: { me: Team; opp: Team }) {
  const groups: Pos[] = ["F", "M", "D", "G"];
  const diff = (k: keyof Lines) => rnd(me.rating.lines[k] - opp.rating.lines[k]);
  return (
    <section className="panel dc-pad" aria-label={`Scouting report on ${opp.name}`}>
      <div className="dc-vs">
        <div className="side"><ClubBadge club={me.name} size={40} /><b className="dc-condensed">{me.name}</b></div>
        <div className="mid dc-condensed">v</div>
        <div className="side"><ClubBadge club={opp.name} size={40} /><b className="dc-condensed">{opp.name}</b></div>
      </div>
      <table className="dc-cmp">
        <tbody>
          <tr><td className="dc-condensed"><b>{rnd(me.rating.overall)}</b></td><td className="lb">TEAM</td><td className="dc-condensed"><b>{rnd(opp.rating.overall)}</b></td></tr>
          {LINES.map(([k, l]) => {
            const d = diff(k);
            return (
              <tr key={k}>
                <td className={d > 0 ? "up" : ""}>{rnd(me.rating.lines[k])}</td><td className="lb">{l}</td>
                <td className={d < 0 ? "dn" : ""}>{rnd(opp.rating.lines[k])}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="dc-cap" style={{ margin: "8px 0 0" }}>Their XI &middot; {opp.formation}</p>
      {groups.map((g) => (
        <div key={g} className="dc-xi">
          {opp.cards.filter((c) => c.pos === g).map((c) => <span key={c.id} className={`tier-${c.tier}`}>{surname(c.name)} {c.rating}</span>)}
        </div>
      ))}
    </section>
  );
}

function BracketScreen(props: { cup: CupState; onBoost: () => void; onMenu: () => void }) {
  const { cup } = props;
  const oppId = userOpponent(cup);
  const opp = oppId ? cup.teams[oppId] : undefined;
  const me = cup.teams.you!;
  return (
    <div className="dc-stack">
      <TopBar title={roundName(cup.cfg.size, cup.round)} onBack={props.onMenu} back="Menu"
        right={<span className="tag tag-mustard" style={{ fontSize: 13, lineHeight: "26px" }}>{LEVELS[cup.cfg.level].label}</span>} />
      <Bracket cup={cup} />
      {opp && <Scout me={me} opp={opp} />}
      <div className="dc-bar">
        <button type="button" className="btn-hard btn-sign dc-btn" onClick={props.onBoost} aria-label="Choose a boost for this match">Choose boost</button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ boost
export function BoostScreen(props: { me: Team; offer: string[]; onKickoff: (id: string) => void; onBack: () => void; title?: string; backLabel?: string; cta?: string; hint?: string }) {
  const { me } = props;
  const [pick, setPick] = useState<string | null>(null);
  const offers = props.offer.map((id) => boostById(id)).filter((b): b is Boost => !!b);
  return (
    <div className="dc-stack">
      <TopBar title={props.title ?? "Pick a boost"} onBack={props.onBack} back={props.backLabel ?? "Scout"} />
      {props.hint && <p className="dc-hint" style={{ margin: 0, fontWeight: 700 }}>{props.hint}</p>}
      <p className="dc-hint" style={{ margin: 0 }}>One boost for this match only. Your lines now: GK {rnd(me.rating.lines.G)}, DEF {rnd(me.rating.lines.D)}, MID {rnd(me.rating.lines.M)}, ATT {rnd(me.rating.lines.F)}.</p>
      {offers.map((b, i) => {
        const after = boostedLines(me, b);
        const special = b.fx === "secondWind" ? "Adds +9 attack from minute 60 if you trail." : b.fx === "shootout" ? "Better odds from the spot if it goes to penalties." : null;
        return (
          <button key={b.id} type="button" className="dc-boost" style={vars({ "--i": i })} aria-pressed={pick === b.id}
            aria-label={`${b.label}. ${b.blurb}`} onClick={() => { play("tap"); setPick(b.id); }}>
            <h3 className="dc-condensed">{b.label}{b.unlock && <span className="tag tag-mustard dc-lock">Unlocked</span>}</h3>
            <p>{b.blurb}</p>
            {special && <p style={{ fontWeight: 700 }}>{special}</p>}
            {!special && (
              <div className="dc-delta">
                {LINES.map(([k, l]) => {
                  const d = rnd(after[k]) - rnd(me.rating.lines[k]);
                  return <div key={k} className={d > 0 ? "up" : d < 0 ? "dn" : ""}><span>{l}</span><b className="dc-condensed">{rnd(after[k])}{d !== 0 && <small> {d > 0 ? `+${d}` : d}</small>}</b></div>;
                })}
              </div>
            )}
          </button>
        );
      })}
      <div className="dc-bar">
        <button type="button" className="btn-hard btn-sign dc-btn" disabled={!pick} onClick={() => pick && props.onKickoff(pick)}
          aria-label={props.cta ?? "Kick off the match"}>{pick ? (props.cta ?? "Kick off") : "Choose a boost"}</button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ match
const T_REG = 5400, T_ET = 1200, T_PEN = 2200;
function timeOf(l: MatchLog, hasEt: boolean): number {
  if (l.text.startsWith("Level after")) return T_REG + 400;
  if (l.text.startsWith("Still level")) return T_REG + 400 + T_ET + 500;
  if (l.text.startsWith("Shootout")) return T_REG + 400 + T_ET + 500 + T_PEN;
  if (l.text.startsWith("Full time")) return hasEt ? T_REG + 400 + T_ET + 400 : T_REG + 400;
  if (l.min > 90) return T_REG + 400 + ((l.min - 90) / 30) * T_ET;
  return (l.min / 90) * T_REG;
}
/** Deterministic spot-kick pattern with exactly `scored` goals from `n` kicks. */
function kicks(scored: number, n: number, salt: number): boolean[] {
  const out = Array<boolean>(n).fill(true);
  let h = (scored * 7919 + n * 104729 + salt * 31) >>> 0;
  let misses = n - scored;
  while (misses > 0) {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    const i = h % n;
    if (out[i]) { out[i] = false; misses--; }
  }
  return out;
}
const Shootout = memo(function Shootout(props: { pens: [number, number]; home: Team; away: Team; still?: boolean }) {
  const n = Math.max(5, props.pens[0], props.pens[1]);
  const rows = [props.home, props.away].map((t, side) => ({ t, k: kicks(props.pens[side]!, n, side + 1), side }));
  return (
    <div className={`dc-pens${props.still ? " inl" : ""}`} role="img" aria-label={`Shootout ${props.pens[0]} to ${props.pens[1]}`}>
      {rows.map(({ t, k, side }) => (
        <div key={side} className="dc-pen-row">
          <ClubBadge club={t.name} size={20} />
          <span className="dc-pen-dots">
            {k.map((g, i) => <i key={i} className={`${g ? "g" : "m"}${props.still ? " still" : ""}`} style={vars({ "--d": `${(i * 2 + side) * 200}ms` })} />)}
          </span>
          <b className="dc-condensed">{props.pens[side]}</b>
        </div>
      ))}
    </div>
  );
});
const CROWD = Array.from({ length: 30 }, (_, i) => i);

function MatchView(props: { cup: CupState; res: MatchResult; onDone: () => void }) {
  const { cup, res } = props;
  const next = cup.phase === "bracket" ? "Next round" : res.winner === "you" ? "Lift the trophy" : "See the verdict";
  return <MatchCore teams={cup.teams} res={res} title={roundName(cup.cfg.size, res.round)} meId="you" next={next} onDone={props.onDone} />;
}

/** The match viewer. `meId` names the side the player owns, or leave it out
 *  for a neutral two-player match. */
export function MatchCore(props: { teams: Record<string, Team>; res: MatchResult; title: string; meId?: string; next: string; onDone: () => void; subtitle?: string }) {
  const { res, meId } = props;
  const home = props.teams[res.home]!, away = props.teams[res.away]!;
  const log = res.log;
  const delays = useMemo(() => {
    const hasEt = log.some((l) => l.phase === 6);
    const t = log.map((l) => timeOf(l, hasEt));
    // A goal holds the clock long enough to be cheered and called.
    const hold = (l: MatchResult["log"][number]) => (l.goal !== undefined ? 2900 : l.phase === -1 ? 2200 : l.text.startsWith("Half-time") || l.text.startsWith("Still level") ? 1300 : 150);
    return t.map((x, i) => (i === 0 ? 0 : Math.max(hold(log[i - 1]!), x - t[i - 1]!)));
  }, [log]);
  const total = useMemo(() => delays.reduce((a, b) => a + b, 0), [delays]);
  const last = log.length - 1;
  const [idx, setIdx] = useState(0);
  const done = idx >= last;
  const youWon = meId ? res.winner === meId : true;
  useEffect(() => {
    if (idx >= last) return;
    const id = window.setTimeout(() => setIdx((i) => i + 1), delays[idx + 1] ?? 200);
    return () => window.clearTimeout(id);
  }, [idx, last, delays]);
  const skippedRef = useRef(false);
  useEffect(() => {
    const l = log[idx];
    if (!l || skippedRef.current) return;
    if (l.goal !== undefined) {
      const mine = !meId || (l.goal === 0 ? res.home : res.away) === meId;
      play(mine ? "goal" : "concede"); say(mine ? "goal" : "concede", 0.15);
    } else if (idx === 0) { play("kickoff"); say("kickoff", 0.9); }
    else if (l.text.startsWith("Half-time")) { play("whistle"); say("half", 0.6); }
    else if (l.text.startsWith("Still level")) { play("whistle"); say("pens", 0.5); }
    else if (l.text.startsWith("Full time") || l.text.startsWith("Level after")) play("whistle");
  }, [idx, log]);
  const isFinal = props.title.trim().toLowerCase() === "final";
  useEffect(() => { if (done) { play(youWon ? "win" : "lose"); say(youWon ? (isFinal ? "champions" : "win") : "lose", 0.5); } }, [done, youWon, isFinal]);
  useEffect(() => { readyLines(["kickoff", "goal", "concede", "half", "pens", "win", "lose", "champions"]); startCrowd(0.45); const back = holdMusic(); return () => { stopCrowd(); back(); }; }, []);
  const score = useMemo(() => {
    const s: [number, number] = [0, 0];
    for (let i = 0; i <= idx && i <= last; i++) if (log[i]!.goal !== undefined) s[log[i]!.goal!]++;
    return s;
  }, [idx, last, log]);
  const cur = log[Math.min(idx, last)]!;
  const phaseLabel = cur.phase === -1 ? "Kick-off" : done ? (res.pens ? "Penalties" : "Full time") : cur.text.startsWith("Still") || cur.text.startsWith("Shootout") ? "Penalties"
    : cur.min > 90 || cur.phase === 6 ? "Extra time" : cur.min <= 45 ? "First half" : "Second half";
  const minLabel = cur.text.startsWith("Still") || cur.text.startsWith("Shootout") ? "PEN" : `${cur.min}'`;
  const isGoal = cur.goal !== undefined && !done;
  const goalYou = cur.goal !== undefined && (!meId || (cur.goal === 0 ? res.home : res.away) === meId);
  const shown = done ? res.goals : score;
  const lines = useMemo(() => log.slice(0, idx + 1).reverse(), [log, idx]);
  const penIdx = log.findIndex((l) => l.text.startsWith("Still level"));
  const inPens = !!res.pens && penIdx >= 0 && idx >= penIdx;
  const next = props.next;
  const side = (t: Team) => (
    <div className={`team${meId && t.id === meId ? " me" : ""}`}><ClubBadge club={t.name} size={38} /><b className="dc-condensed">{t.name}</b></div>
  );
  const mySide = meId && res.away === meId ? 1 : 0;
  const myGoals: [number, number] = mySide === 0 ? res.goals : [res.goals[1], res.goals[0]];
  const evs = [...res.goalEvents].sort((a, b) => a.min - b.min);
  const myBoost = mySide === 0 ? res.boost : res.oppBoost;
  const boost = myBoost ? boostById(myBoost) : undefined;
  const winTeam = res.winner === res.home ? home : away;
  const bLabel = (id?: string) => (id ? boostById(id)?.label ?? id : "none");
  return (
    <div className="dc-stack">
      <TopBar title={props.title} onBack={() => { skippedRef.current = true; setIdx(last); }} back={done ? "Done" : "Skip"} />
      <div className="dc-score" aria-live="polite">
        <div className="dc-score-row">
          {side(home)}
          <div className="nums dc-condensed" aria-label={`Score ${shown[0]} ${shown[1]}`}>{shown[0]} - {shown[1]}</div>
          {side(away)}
        </div>
        <div className="dc-clock">
          <span className="min dc-condensed">{minLabel}</span>
          <div className="dc-track"><div className={`dc-fill${done ? " done" : ""}`} style={vars({ "--dur": `${total}ms` })} /></div>
          <span className="ph">{phaseLabel}</span>
        </div>
        {isGoal && <div key={idx} className="dc-goalbanner dc-condensed" style={{ background: goalYou ? "var(--profit)" : "var(--accent)" }} aria-hidden="true">GOAL</div>}
      </div>
      <div className={`dc-crowd${isGoal ? " cheer" : ""}`} aria-hidden="true">{CROWD.map((i) => <span key={i} style={vars({ "--i": i })} />)}</div>
      {!done && inPens && <Shootout pens={res.pens!} home={home} away={away} />}
      {!done && !inPens && (
        <div className="dc-log" role="log" aria-label="Match commentary">
          {lines.map((l) => (
            <p key={`${l.phase}-${l.min}-${l.text}`} className={l.goal !== undefined ? `goal ${!meId ? "" : (l.goal === 0 ? res.home : res.away) === meId ? "me" : "opp"}` : ""}>
              <b>{l.phase === -1 ? "KO" : `${l.min}'`}</b><span>{l.text}</span>
            </p>
          ))}
        </div>
      )}
      {done && (
        <section className="panel dc-pad rise-in">
          <p className="dc-cap" style={{ margin: 0 }}>{res.pens ? `${meId && !youWon ? "Lost" : "Won"} on penalties ${res.pens[mySide]}-${res.pens[1 - mySide]}` : res.extraTime ? "After extra time" : "Full time"}</p>
          <h2 className="dc-res-title headline dc-condensed" style={{ color: meId ? (youWon ? "var(--profit)" : "var(--loss)") : "var(--navy)" }}>
            {meId ? (youWon ? "You go through" : "You are out") : `${winTeam.name} win`}
          </h2>
          {meId
            ? <p style={{ margin: "4px 0 8px", fontSize: 15 }}>{myGoals[0]}-{myGoals[1]} {res.pens ? `(pens ${res.pens[mySide]}-${res.pens[1 - mySide]})` : ""}{boost ? ` with ${boost.label}` : ""}</p>
            : <p style={{ margin: "4px 0 8px", fontSize: 15 }}>{home.name} {res.goals[0]}-{res.goals[1]} {away.name}{res.pens ? ` (pens ${res.pens[0]}-${res.pens[1]})` : ""}. {home.name}: {bLabel(res.boost)}. {away.name}: {bLabel(res.oppBoost)}.</p>}
          {props.subtitle && <p className="dc-cap" style={{ margin: "0 0 6px" }}>{props.subtitle}</p>}
          {res.pens && <Shootout pens={res.pens} home={home} away={away} still />}
          <div className="dc-scorers">
            {[0, 1].map((s) => (
              <div key={s}>
                <div className="dc-cap">{s === 0 ? home.name : away.name}</div>
                {evs.filter((e) => e.side === s).map((e, i) => <div key={i}>{e.scorer} {e.min}&apos;</div>)}
                {evs.filter((e) => e.side === s).length === 0 && <div style={{ color: "var(--dim)" }}>No goals</div>}
              </div>
            ))}
          </div>
        </section>
      )}
      <div className="dc-bar">
        {!done
          ? <button type="button" className="btn-hard btn-ghost dc-btn" onClick={() => { skippedRef.current = true; setIdx(last); }} aria-label="Skip to the result">Skip to result</button>
          : <button type="button" className="btn-hard btn-sign dc-btn" onClick={props.onDone} aria-label={next}>{next}</button>}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ final
function Trophy({ won }: { won: boolean }) {
  return (
    <div className={`dc-trophy-photo ${won ? "won" : "lost"}`}>
      <img src={ART.draftcup} alt={won ? "Draft Cup trophy" : "The cup slipped away"} />
    </div>
  );
}

function Final(props: { cup: CupState; onNew: () => void; onAgain: () => void; onMenu: () => void }) {
  const { cup } = props;
  const won = cup.champion === "you";
  const ms = userMatches(cup);
  const gf = ms.reduce((a, m) => a + userGoals(m)[0], 0);
  const ga = ms.reduce((a, m) => a + userGoals(m)[1], 0);
  const scorers = new Map<string, number>();
  for (const m of ms) {
    const side = m.home === "you" ? 0 : 1;
    for (const e of m.goalEvents) if (e.side === side) scorers.set(e.scorer, (scorers.get(e.scorer) ?? 0) + 1);
  }
  const top = [...scorers.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  const killer = !won ? cup.teams[ms[ms.length - 1]?.home === "you" ? ms[ms.length - 1]!.away : ms[ms.length - 1]?.home ?? ""] : undefined;
  const text = shareText(cup);
  const [copied, setCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const stamp = useRef(false);
  useEffect(() => {
    if (stamp.current) return;
    stamp.current = true;
    awardMany(evaluateCup(cup));
    try { recordCupMetrics(cup); } catch { /* metrics never block */ }
    pushHist({ id: `${cup.cfg.seed}-${cup.cfg.level}-${cup.cfg.size}-${cup.results.length}`, at: new Date().toISOString(), level: cup.cfg.level, size: cup.cfg.size, result: resultLabel(cup), won });
    if (cup.cfg.daily) {
      try { recordDaily(cup.cfg.daily, "cup", { won, label: resultLabel(cup) }); } catch { /* record never blocks */ }
    }
  }, [cup, won]);
  const sq = squaresOf(cup);
  const story = narrativeOf(cup);
  return (
    <div className="dc-stack">
      <TopBar title={won ? "Champions" : "Cup over"} onBack={props.onMenu} back="Menu" />
      <section className="panel dc-final-hero" style={{ background: won ? "linear-gradient(180deg, rgba(240,180,41,0.22), var(--surface))" : "var(--surface)" }}>
        <Trophy won={won} />
        <h2 className="dc-res-title headline dc-condensed" style={{ fontSize: 40 }}>{won ? "You won the cup" : <>Out in the<span style={{ display: "block" }}>{roundName(cup.cfg.size, cup.eliminatedIn ?? 0)}</span></>}</h2>
        <p style={{ margin: "6px 0 0", fontSize: 15 }}>
          {won ? `${LEVELS[cup.cfg.level].label} cup of ${cup.cfg.size}. Well drafted.` : killer ? `Beaten by ${killer.name}.` : "Knocked out."}
        </p>
        <div className="dc-squares" aria-label="Round results">{sq.map((x, i) => <i key={i} className={x === "n" ? "" : x} />)}</div>
        <p style={{ margin: "8px 0 0", fontSize: 15 }}>{cupBeat({ won, played: ms.length, totalRounds: Math.log2(cup.cfg.size), gf, ga, seed: String(cup.cfg.seed) }).line}</p>
      </section>
      <section className="panel dc-pad">
        <div className="dc-stats">
          <div><b className="dc-condensed"><CountUp value={ms.length} /></b><span>Played</span></div>
          <div><b className="dc-condensed"><CountUp value={gf} /></b><span>Scored</span></div>
          <div><b className="dc-condensed"><CountUp value={ga} /></b><span>Conceded</span></div>
          <div><b className="dc-condensed"><CountUp value={rnd(cup.teams.you!.rating.overall)} /></b><span>Team</span></div>
        </div>
        <p className="dc-cap" style={{ margin: "10px 0 2px" }}>Top scorers</p>
        <div style={{ fontSize: 15 }}>{top.length ? top.map(([n, c]) => <span key={n} style={{ marginRight: 12 }}>{n} <b>{c}</b></span>) : "No goals scored"}</div>
        <p className="dc-cap" style={{ margin: "10px 0 2px" }}>Boosts used</p>
        <div style={{ fontSize: 15 }}>{cup.userBoostsUsed.length ? cup.userBoostsUsed.map((b) => boostById(b)?.label ?? b).join(", ") : "None"}</div>
      </section>
      <section className="panel dc-pad" aria-label="The story of the run">
        <p className="dc-cap" style={{ margin: "0 0 4px" }}>The story of the run</p>
        <p style={{ margin: "0 0 8px", fontSize: 16 }}><b>{story.headline}</b></p>
        <ol style={{ margin: 0, paddingLeft: 20, fontSize: 15, display: "grid", gap: 6 }}>
          {story.beats.map((b, i) => <li key={i}>{b}</li>)}
        </ol>
        <p style={{ margin: "8px 0 0", fontSize: 15 }}>{story.verdict}</p>
      </section>
      <Pitch team={cup.team} formation={cup.cfg.formation} />
      <section className="panel dc-pad">
        <p className="dc-cap" style={{ margin: "0 0 6px" }}>Share card</p>
        <div className="dc-share">{text}</div>
        <button type="button" className="btn-hard btn-navy dc-btn" style={{ marginTop: 8 }} aria-label="Copy share card to clipboard"
          onClick={async () => { const ok = await copyText(text); if (ok) { try { recordMetric("global.resultsShared", 1, {}, "add"); if (cup.cfg.daily) recordMetric("daily.resultsShared", 1, {}, "add"); } catch { /* ignore */ } } setCopied(ok); play(ok ? "sign" : "error"); }}>{copied ? "Copied" : "Copy share card"}</button>
        <button type="button" className="btn-hard btn-ghost dc-btn" style={{ marginTop: 8 }} aria-label="Copy a link to this exact cup so a friend can play it"
          onClick={async () => { const ok = await copyText(`${text}\n${linkFor({ ...cup.cfg, fair: true })}`); setLinkCopied(ok); play(ok ? "sign" : "error"); }}>{linkCopied ? "Link copied" : "Challenge a friend: copy link"}</button>
        <p className="dc-hint" style={{ margin: "6px 0 0" }}>Same settings, same packs for each pick, same opponents. Your friend plays it on their own phone.</p>
      </section>
      <div className="dc-row">
        <button type="button" className="btn-hard btn-sign dc-btn" onClick={props.onAgain} aria-label="Draft again with the same settings">Draft again</button>
        <button type="button" className="btn-hard btn-ghost dc-btn" onClick={props.onNew} aria-label="Change cup settings">New setup</button>
      </div>
    </div>
  );
}

const linkFor = (cfg: CupConfig) => `${location.origin}${location.pathname}#cup=${encodeCup(cfg)}`;
function incomingCup(): CupConfig | undefined {
  const m = /^#cup=(.+)$/.exec(location.hash);
  return m ? decodeCup(decodeURIComponent(m[1]!)) : undefined;
}

// ------------------------------------------------------------------ root
type Screen = "setup" | "draft" | "bracket" | "boost" | "match" | "final";

export function DraftCupMode(props: { onBack: () => void; autoResume?: boolean; onCredits?: () => void }) {
  const [cup, setCup] = useState<CupState | null>(() => loadSave());
  const cupRef = useRef<CupState | null>(cup);
  const [screen, setScreen] = useState<Screen>("setup");
  const [match, setMatch] = useState<MatchResult | null>(null);
  const [hist, setHist] = useState<HistItem[]>(loadHist);
  const [two, setTwo] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [twoSaved, setTwoSaved] = useState(twoPSummary);
  const [challenge, setChallenge] = useState<CupConfig | undefined>(incomingCup);
  const dismissChallenge = useCallback(() => {
    setChallenge(undefined);
    if (location.hash.startsWith("#cup=")) history.replaceState(history.state, "", location.pathname + location.search);
  }, []);

  const commit = useCallback((fn: (s: CupState) => void) => {
    const base = cupRef.current;
    if (!base) return;
    const next = structuredClone(base);
    fn(next);
    cupRef.current = next;
    writeSave(next);
    setCup(next);
  }, []);
  const setNew = useCallback((s: CupState | null) => { cupRef.current = s; writeSave(s); setCup(s); }, []);
  const go = useCallback((s: Screen) => { setScreen(s); window.scrollTo(0, 0); }, []);

  const start = useCallback((cfg: CupConfig) => {
    const run = (c: CupConfig) => { setNew(newCup(c, unlockedIds())); play("whistle"); go("draft"); };
    if (!usesExtraLeagues(leaguesOf(cfg)) || extraReady()) return run(cfg);
    // The extra leagues are a second data file: fetch it, or fall back to the big five.
    loadExtraLeagues().then(() => run(cfg)).catch(() => run({ ...cfg, leagues: undefined, wide: false }));
  }, [setNew, go]);
  const resume = useCallback(() => {
    const s = cupRef.current;
    if (!s) return;
    const open = () => go(s.phase === "draft" ? "draft" : s.phase === "bracket" ? "bracket" : "final");
    if (!usesExtraLeagues(leaguesOf(s.cfg)) || extraReady()) return open();
    // A saved cup with extra leagues needs that data first.
    setBusy("Loading");
    loadExtraLeagues().then(() => { setBusy(null); open(); }).catch(() => {
      setBusy(null);
      // Past the draft the teams are already built, so it can still be played.
      if (s.phase !== "draft") open(); else setBusy("Offline, retry");
    });
  }, [go]);
  const autoResumed = useRef(false);
  useEffect(() => {
    if (!props.autoResume || autoResumed.current) return;
    const s = cupRef.current;
    if (!s || s.phase === "done") return;
    autoResumed.current = true;
    resume();
  }, [props.autoResume, resume]);
  const toMenu = useCallback(() => { setHist(loadHist()); setTwoSaved(twoPSummary()); go("setup"); }, [go]);

  const onPick = useCallback((i: number) => {
    play("sign");
    commit((s) => { pickCard(s, i); });
    if (cupRef.current?.phase === "bracket") go("bracket");
  }, [commit, go]);
  const onReroll = useCallback(() => commit((s) => { reroll(s); }), [commit]);
  const onKickoff = useCallback((boostId: string) => {
    let r: MatchResult | undefined;
    commit((s) => { r = playRound(s, boostId); });
    if (r) { setMatch(r); go("match"); }
  }, [commit, go]);
  const onMatchDone = useCallback(() => go(cupRef.current?.phase === "done" ? "final" : "bracket"), [go]);
  const again = useCallback(() => {
    const c = cupRef.current;
    if (!c) return;
    start({ ...c.cfg, seed: (Math.random() * 4294967296) >>> 0, daily: undefined });
  }, [start]);

  const saved = cup;
  let body: ReactNode;
  if (two) {
    return (
      <div className="dc-root">
        <Suspense fallback={<p className="dc-hint" role="status">Loading two-player mode...</p>}>
          <DraftCup2P onSolo={() => { setTwoSaved(twoPSummary()); setTwo(false); }} onBack={props.onBack} />
        </Suspense>
      </div>
    );
  }
  if (screen === "setup" || !cup) {
    body = <Setup challenge={challenge} onDismissChallenge={dismissChallenge} saved={saved} hist={hist} onStart={start} onResume={resume} onBack={props.onBack} onTwo={() => setTwo(true)} twoSaved={twoSaved} busy={busy} onCredits={props.onCredits} />;
  } else if (screen === "draft" && cup.phase === "draft") {
    body = <Draft cup={cup} onPick={onPick} onReroll={onReroll} onMenu={toMenu} />;
  } else if (screen === "boost" && cup.phase === "bracket") {
    body = <BoostScreen me={cup.teams.you!} offer={cup.boostOffer} onKickoff={onKickoff} onBack={() => go("bracket")} />;
  } else if (screen === "match" && match) {
    body = <MatchView key={`${match.round}-${cup.results.length}`} cup={cup} res={match} onDone={onMatchDone} />;
  } else if (screen === "final" && cup.phase === "done") {
    body = <Final cup={cup} onNew={() => { setNew(null); toMenu(); }} onAgain={again} onMenu={toMenu} />;
  } else if (cup.phase === "bracket") {
    body = <BracketScreen cup={cup} onBoost={() => go("boost")} onMenu={toMenu} />;
  } else if (cup.phase === "draft") {
    body = <Draft cup={cup} onPick={onPick} onReroll={onReroll} onMenu={toMenu} />;
  } else {
    body = <Final cup={cup} onNew={() => { setNew(null); toMenu(); }} onAgain={again} onMenu={toMenu} />;
  }
  return <div className="dc-root">{body}</div>;
}
