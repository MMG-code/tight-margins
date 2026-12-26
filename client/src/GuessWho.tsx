import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ClubBadge } from "./Badge";
import { PlayerPhoto } from "./PlayerPhoto";
import { LeagueBadge } from "./Crest";
import { CLUB_LEAGUES, PLAYERS, TEAM_PACKS, ERA_PACKS, EXTRA_LEAGUES, LEAGUE_LABEL, CORE_LEAGUES, extraReady, loadExtraLeagues, type League } from "./game";
import { ICONS } from "./icons";
import { loadProfiles } from "./profiles";
import { awardMany, recordDistinct, recordMetric, recordMetrics, recordPlayedToday } from "./achievementStore";
import { play, say } from "./sound";
import { SoundToggle } from "./SoundToggle";
import {
  ALL_ERAS, addDaily, addGame, addRound, buildGame, buildIndex, dailyCfg, dailyRound, gameAchievements, giveUp, guessName, loadDaily, loadStats,
  norm, poolOf, pointsFor, revealNext, roundAchievements, saveDaily, saveStats, search, shareDaily, shareGame, shareTwo, startRound, todayIso,
  twoGuess, twoNext, twoPass, twoStart, twoWinner, type Clue, type Difficulty, type Entry, type PoolCfg, type Round, type RoundKind, type RoundState,
  type SearchIndex, type Stint, type TwoState,
} from "./guesswho";
import { ART } from "./art";
import { guessBeat } from "./beats";
import "./guesswho.css";
import { recordDaily } from "./daily";

const ROUNDS = 5;
const TWO_ROUNDS = 3;
const DIFFS: { id: Difficulty; label: string; note: string }[] = [
  { id: "easy", label: "Easy", note: "Famous names only. The top few percent by value and games." },
  { id: "medium", label: "Medium", note: "Well known players. About a quarter of the pool." },
  { id: "hard", label: "Hard", note: "Anyone in the pool. Bring your best." },
];
const POS_NAME: Record<string, string> = { G: "Goalkeeper", D: "Defender", M: "Midfielder", F: "Forward" };
const yy = (n: number) => String((n + 1) % 100).padStart(2, "0");
function yrs(s: Stint): string {
  if (s.from === undefined) return s.loan ? "loan" : "";
  const base = s.to === undefined ? `${s.from}-` : s.from === s.to ? `${s.from}-${yy(s.from)}` : `${s.from}-${yy(s.to)}`;
  return s.loan ? `${base} loan` : base;
}

async function copyText(t: string): Promise<boolean> {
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

// ------------------------------------------------------------------ bits
function TopBar(props: { title: string; onBack: () => void; back?: string; right?: ReactNode }) {
  return (
    <div className="gw-top">
      <button type="button" className="chip gw-iconbtn" onClick={props.onBack} aria-label={props.back ?? "Back"}>&lsaquo; {props.back ?? "Back"}</button>
      <h1 className="headline">{props.title}</h1>
      {props.right}
      <SoundToggle />
    </div>
  );
}

function Silhouette() {
  return (
    <svg viewBox="0 0 80 80" className="gw-sil" aria-hidden>
      <rect width="80" height="80" fill="#f2b705" />
      <g fill="#9aabc4" opacity=".18">{[10, 24, 38, 52, 66].flatMap((x) => [10, 24, 38, 52, 66].map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.6" />))}</g>
      <circle cx="40" cy="30" r="13" fill="#0c1424" />
      <path d="M12 80 C12 54 26 46 40 46 C54 46 68 54 68 80 Z" fill="#3d7cff" stroke="#0c1424" strokeWidth="2" />
      <text x="40" y="37" textAnchor="middle" fontFamily="'Barlow Condensed',sans-serif" fontWeight="800" fontSize="22" fill="#f2b705">?</text>
    </svg>
  );
}

function Timeline(props: { stints: Stint[]; hidden: number }) {
  return (
    <ol className="gw-path" aria-label="Career path">
      {props.stints.map((s, i) => (
        <li key={`${s.club}-${i}`} className="gw-stint">
          <ClubBadge club={s.club} size={26} />
          <span className="gw-club">{s.club}</span>
          <span className="gw-yrs">{yrs(s)}</span>
        </li>
      ))}
      {Array.from({ length: Math.min(props.hidden, 3) }, (_, i) => (
        <li key={`h${i}`} className="gw-stint gw-hid" aria-hidden><span className="gw-q">?</span><span className="gw-club">Hidden</span></li>
      ))}
      {props.hidden > 3 && <li className="gw-more" aria-hidden>and {props.hidden - 3} more</li>}
    </ol>
  );
}

function ClueCard(props: { clue: Clue; n: number; fresh?: boolean }) {
  const c = props.clue;
  return (
    <div className={`gw-clue${props.fresh ? " fresh" : ""}`} data-kind={c.kind}>
      <div className="gw-clue-h"><b>{props.n}</b><span>{c.label}</span></div>
      <p>{c.text}</p>
      {c.clubs && c.clubs.length > 0 && <div className="gw-badges">{c.clubs.map((x) => <ClubBadge key={x} club={x} size={28} />)}</div>}
      {c.stints && <div className="gw-badges">{c.stints.map((s, i) => <ClubBadge key={`${s.club}${i}`} club={s.club} size={24} />)}</div>}
    </div>
  );
}

// ------------------------------------------------------------------ round
interface RoundProps {
  rs: RoundState;
  index: SearchIndex;
  label: string;
  banner?: ReactNode;
  onGuess: (name: string) => string;
  onReveal: () => void;
  onGiveUp: () => void;
  onNext: () => void;
  nextLabel: string;
  noReveal?: boolean;
  passLabel?: string;
}

function RoundView(props: RoundProps) {
  const { rs } = props;
  const round = rs.round;
  const total = round.clues.length;
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");
  const [picked, setPicked] = useState<Entry | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const hits = useMemo(() => (rs.done ? [] : search(props.index, text, 6)), [props.index, text, rs.done]);
  const exact = hits.find((h) => h.key === norm(text)) ?? null;
  const target = picked ?? exact;
  const canGuess = !!target && !rs.done;

  useEffect(() => { setText(""); setPicked(null); setMsg(""); }, [round.id, round.kind]);
  const submit = () => {
    if (!target) { setMsg("Tap a name from the list first."); return; }
    setMsg(props.onGuess(target.name));
    setText(""); setPicked(null);
    inputRef.current?.focus();
  };
  const career = round.kind === "career";
  const shownClues = round.clues.slice(0, rs.shown);
  const pathClue = career ? [...shownClues].reverse().find((c) => c.stints) : undefined;
  const listed = (career ? shownClues.filter((c) => !c.stints) : shownClues).slice().reverse();

  return (
    <div className="gw-stack">
      {props.banner}
      <div className="gw-meta"><span className="gw-cap">{props.label}</span><span className="gw-cap">Clue {rs.shown} of {total}</span></div>
      {!rs.done && <p className="gw-sub">{guessBeat({ shown: rs.shown, total, done: false, won: false, seed: round.id }).kicker} — {guessBeat({ shown: rs.shown, total, done: false, won: false, seed: round.id }).line}</p>}
      <section className="panel gw-card">
        <div className="gw-mystery">
          {rs.done ? <PlayerPhoto name={round.name} id={round.id} pos={(round.pos as "G" | "D" | "M" | "F") || "M"} variant="portrait" size={72} /> : <Silhouette />}
          <div>
            <div className="gw-cap">{rs.done ? "Scored" : "Worth now"}</div>
            <div className="gw-pts headline">{rs.done ? (rs.won ? `+${rs.points}` : "0") : pointsFor(rs.shown)}<small> pts</small></div>
          </div>
        </div>
        <div className="gw-pips" role="img" aria-label={`${rs.shown} of ${total} clues unlocked`}>
          {round.clues.map((_, i) => <i key={i} className={i < rs.shown ? "on" : ""} />)}
        </div>
      </section>

      {rs.done ? (
        <section className={`panel gw-reveal ${rs.won ? "won" : "lost"}`} aria-live="polite">
          <div className="gw-cap">{rs.won ? "Correct" : rs.gaveUp ? "You gave up" : "Out of clues"}</div>
          <h2 className="headline gw-name">{round.name}</h2>
          <p className="gw-sub">{round.nation} &middot; {POS_NAME[round.pos]} &middot; born {round.born}</p>
          <p className="gw-sub"><b>{rs.won ? `+${rs.points} points` : "No points"}</b>{rs.won ? ` with ${rs.shown} ${rs.shown === 1 ? "clue" : "clues"}` : ""}</p>
          <p className="gw-sub">{guessBeat({ shown: rs.shown, total, done: true, won: rs.won, gaveUp: rs.gaveUp, seed: round.id }).line}</p>
          <div className="gw-badges">{round.stints.slice(0, 8).map((s, i) => <ClubBadge key={`${s.club}${i}`} club={s.club} size={26} />)}</div>
          <button type="button" className="btn-hard btn-sign gw-btn" onClick={props.onNext}>{props.nextLabel}</button>
        </section>
      ) : (
        <>
          <section className="panel gw-card gw-guess">
            <label htmlFor="gw-in" className="gw-cap">Your guess</label>
            <input
              id="gw-in" ref={inputRef} className="gw-input" type="text" value={text} autoComplete="off" autoCapitalize="none" autoCorrect="off"
              spellCheck={false} enterKeyHint="go" placeholder="Type a name"
              onChange={(e) => { setText(e.target.value); setPicked(null); setMsg(""); }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (hits.length === 1 && !picked) { setPicked(hits[0]!); setText(hits[0]!.name); } else submit(); } }}
            />
            <div className="gw-chips" aria-label="Name suggestions">
              {hits.map((h) => (
                <button key={h.key} type="button" className="chip gw-sug" aria-pressed={picked?.key === h.key}
                  onClick={() => { play("tap"); setPicked(h); setText(h.name); }}>
                  <b>{h.name}</b><small>{h.nation} &middot; {h.born}</small>
                </button>
              ))}
              {text.trim().length >= 2 && hits.length === 0 && <span className="gw-none">No match in this pool.</span>}
            </div>
            <p className="gw-msg" aria-live="polite">{msg}</p>
            <button type="button" className="btn-hard btn-sign gw-btn" disabled={!canGuess} onClick={submit}>{canGuess ? `Guess ${target!.name}` : "Guess"}</button>
            <div className="gw-row">
              {!props.noReveal && (
                <button type="button" className="btn-hard btn-navy gw-btn gw-sm" disabled={rs.shown >= total} onClick={() => { play("flip"); props.onReveal(); }}>
                  {rs.shown >= total ? "No more clues" : "Next clue"}
                </button>
              )}
              {props.passLabel && <button type="button" className="btn-hard btn-navy gw-btn gw-sm" onClick={() => { play("flip"); props.onReveal(); }}>{props.passLabel}</button>}
              <button type="button" className="btn-hard btn-ghost gw-btn gw-sm" onClick={props.onGiveUp}>Give up</button>
            </div>
          </section>
          {rs.wrong.length > 0 && <p className="gw-ruled">Ruled out: {rs.wrong.map((k) => k.replace(/\b\w/g, (c) => c.toUpperCase())).join(", ")}</p>}
        </>
      )}

      {pathClue && (
        <section className="panel gw-card"><div className="gw-cap">Career path</div><Timeline stints={pathClue.stints!} hidden={pathClue.hidden ?? 0} /></section>
      )}
      <div className="gw-clues">
        {listed.map((c) => {
          const n = round.clues.indexOf(c) + 1;
          return <ClueCard key={`${c.kind}-${n}`} clue={c} n={n} fresh={n === rs.shown && !rs.done} />;
        })}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ menu
type Mode = "ladder" | "career" | "daily" | "two";

function Menu(props: { onStart: (mode: Mode, cfg: PoolCfg) => void; onBack: () => void; busy: string }) {
  const [diff, setDiff] = useState<Difficulty>("medium");
  const [leagues, setLeagues] = useState<League[]>([...CORE_LEAGUES]);
  const [eras, setEras] = useState<string[]>(ALL_ERAS);
  const [more, setMore] = useState(false);
  const stats = useMemo(loadStats, []);
  const daily = useMemo(loadDaily, []);
  const today = todayIso();
  const played = daily.days[today];
  const toggleLg = (l: League) => setLeagues((c) => c.includes(l) ? (c.length > 1 ? c.filter((x) => x !== l) : c) : [...c, l]);
  const toggleEra = (id: string) => setEras((c) => c.includes(id) ? (c.length > 1 ? c.filter((x) => x !== id) : c) : [...c, id]);
  const cfg: PoolCfg = { leagues, eras, difficulty: diff };
  const size = useMemo(
    () => (leagues.some((l) => EXTRA_LEAGUES.includes(l)) && !extraReady() ? null : poolOf({ leagues, eras }).length),
    [leagues, eras],
  );
  const go = (m: Mode) => props.onStart(m, m === "daily" ? dailyCfg : cfg);
  const off = !!props.busy;
  return (
    <div className="gw-stack">
      <TopBar title="Who Am I?" onBack={props.onBack} back="Menu" />
      <div className="gw-hero">
        <div>
          <h2 className="headline">Name the mystery player.</h2>
          <p>Clues unlock one at a time. The fewer you need, the more you score.</p>
        </div>
        <div className="gw-hero-art" style={{ backgroundImage: `url(${ART.guesswho})` }} />
      </div>
      <div className="gw-stats">
        <div><b>{stats.streak}</b><span>Streak</span></div>
        <div><b>{stats.bestStreak}</b><span>Best streak</span></div>
        <div><b>{stats.best.ladder}</b><span>Best ladder</span></div>
        <div><b>{stats.best.career}</b><span>Best path</span></div>
      </div>

      <button type="button" className="ticket gw-mode" onClick={() => go("daily")} disabled={off} aria-label="Play the Daily Guess Who">
        <span><span className="gw-cap">Daily &middot; {today}</span><b className="headline">Daily Guess Who</b><small>{played ? (played.won ? `Solved in ${played.shown}. See your card.` : "Played today. See your card.") : "One player for everyone. One attempt."}</small></span>
        <span className="gw-go" aria-hidden>{daily.streak > 0 ? `${daily.streak} day streak` : "Play"}</span>
      </button>
      <button type="button" className="ticket gw-mode" onClick={() => go("ladder")} disabled={off} aria-label="Play Who Am I, the clue ladder">
        <span><span className="gw-cap">5 rounds</span><b className="headline">Who Am I?</b><small>Clue ladder. 10 points down to 1.</small></span>
        <span className="gw-go" aria-hidden>Play</span>
      </button>
      <button type="button" className="ticket gw-mode" onClick={() => go("career")} disabled={off} aria-label="Play Career Path">
        <span><span className="gw-cap">5 short rounds</span><b className="headline">Career Path</b><small>See the clubs in order. Who is it?</small></span>
        <span className="gw-go" aria-hidden>Play</span>
      </button>
      <button type="button" className="ticket gw-mode" onClick={() => go("two")} disabled={off} aria-label="Play two players on one phone">
        <span><span className="gw-cap">3 rounds &middot; pass the phone</span><b className="headline">Two Players</b><small>Take turns. First right answer wins the round.</small></span>
        <span className="gw-go" aria-hidden>Play</span>
      </button>
      {props.busy && <p className="gw-note on" role="status">{props.busy}</p>}

      <section className="panel gw-card">
        <h3 className="headline gw-h">Difficulty</h3>
        <div className="gw-grid3">
          {DIFFS.map((d) => <button key={d.id} type="button" className="chip gw-chip" aria-pressed={diff === d.id} onClick={() => setDiff(d.id)}>{d.label}</button>)}
        </div>
        <p className="gw-note">{DIFFS.find((d) => d.id === diff)!.note}</p>
        <h3 className="headline gw-h">Leagues</h3>
        <div className="gw-wrap">
          {TEAM_PACKS.map((pack) => <button key={pack.id} type="button" className="chip gw-chip gap-1" aria-pressed={leagues.includes(pack.id)} onClick={() => toggleLg(pack.id)}><LeagueBadge league={pack.id} size={16} />{pack.club} only · {pack.seasons[0]} onwards</button>)}
        </div>
        <div className="gw-wrap">
          {CORE_LEAGUES.map((l) => <button key={l} type="button" className="chip gw-chip gap-1" aria-pressed={leagues.includes(l)} onClick={() => toggleLg(l)}><LeagueBadge league={l} size={16} />{LEAGUE_LABEL[l]}</button>)}
        </div>
        <button type="button" className="chip gw-chip gw-full" aria-pressed={more} onClick={() => setMore(!more)}>{more ? "More leagues: shown" : "More leagues"}</button>
        {more && (
          <div className="gw-wrap" style={{ marginTop: 8 }}>
            {EXTRA_LEAGUES.filter((l) => !CLUB_LEAGUES.includes(l)).map((l) => <button key={l} type="button" className="chip gw-chip gap-1" aria-pressed={leagues.includes(l)} onClick={() => toggleLg(l)}><LeagueBadge league={l} size={16} />{LEAGUE_LABEL[l]}</button>)}
          </div>
        )}
        {more && <p className="gw-note">Extra leagues load about 2 MB when you start.</p>}
        <h3 className="headline gw-h">Eras</h3>
        <div className="gw-wrap">
          {ERA_PACKS.map((p) => <button key={p.id} type="button" className="chip gw-chip" aria-pressed={eras.includes(p.id)} onClick={() => toggleEra(p.id)}>{p.label}</button>)}
        </div>
        <p className="gw-note" aria-live="polite">{size === null ? "Pool size shows once the extra leagues load." : `${size.toLocaleString("en-GB")} players in the pool.`} The daily puzzle ignores these.</p>
      </section>
    </div>
  );
}

// ------------------------------------------------------------------ shared bits
function ShareBox(props: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <section className="panel gw-card">
      <div className="gw-cap">Share card</div>
      <pre className="gw-share">{props.text}</pre>
      <button type="button" className="btn-hard btn-navy gw-btn" onClick={async () => { const ok = await copyText(props.text); if (ok) { try { recordMetric("global.resultsShared", 1, {}, "add"); recordMetric("daily.resultsShared", 1, {}, "add"); } catch { /* ignore */ } } setCopied(ok); play(ok ? "sign" : "error"); }}>{copied ? "Copied" : "Copy share card"}</button>
    </section>
  );
}
const useIndex = (cfg: PoolCfg) => useMemo(() => buildIndex(poolOf({ leagues: cfg.leagues, eras: cfg.eras })), [cfg]);

function guessMessage(result: string, done: boolean): string {
  if (result === "correct") return "Yes! That is him.";
  if (result === "repeat") return "You already tried him.";
  return done ? "Not him." : "Not him. A new clue unlocked.";
}


function recordGuessMetrics(next: RoundState, difficulty: string, streak: number, daily = false) {
  try {
    recordDistinct("global.distinctModesPlayed", ["guess"]);
    recordPlayedToday();
    if (daily) recordMetric("guess.dailyPlayed", 1, {}, "add");
    if (!next.won) return;
    recordMetrics([
      ["guess.correct", 1, {}, "add"],
      ["guess.correct", 1, { difficulty }, "add"],
      ["guess.firstClueCorrect", next.shown === 1 ? 1 : 0, {}, "add"],
      ["guess.bestStreak", streak],
      ["guess.correctOnLastClue", next.shown >= next.round.clues.length ? 1 : 0, {}, "add"],
    ]);
    if (next.round.stints.some((st) => st.club === "Leeds United" || st.club === "Leeds"))
      recordMetric("guess.correct", 1, { club: "Leeds United" }, "add");
    const eras = next.round.stints.map((st) => st.from ? Math.floor(st.from / 10) * 10 : "").filter(Boolean);
    if (eras.length) recordDistinct("guess.distinctErasCorrect", eras);
    if (ICONS.some((i) => i.id === next.round.id)) recordMetric("guess.iconsCorrect", 1, {}, "add");
    const rec = PLAYERS.get(next.round.id);
    const leagues = rec ? [...new Set(Object.values(rec.s).map((r) => r[10]).filter(Boolean))] : [];
    if (leagues.length) recordDistinct("guess.distinctLeaguesCorrect", leagues as string[]);
  } catch { /* metrics never block */ }
}

// ------------------------------------------------------------------ solo
function Solo(props: { kind: RoundKind; cfg: PoolCfg; rounds: Round[]; onMenu: () => void; onAgain: () => void }) {
  const { kind, cfg } = props;
  const index = useIndex(cfg);
  const [i, setI] = useState(0);
  const [rs, setRs] = useState<RoundState>(() => startRound(props.rounds[0]!));
  const [done, setDone] = useState<RoundState[]>([]);
  const stamped = useRef(-1);
  const gameStamped = useRef(false);

  const finishRound = (next: RoundState) => {
    if (stamped.current === i) return;
    stamped.current = i;
    const after = addRound(loadStats(), next.won, next.shown);
    saveStats(after);
    awardMany(roundAchievements({ won: next.won, shown: next.shown, streak: after.streak, difficulty: cfg.difficulty }));
    recordGuessMetrics(next, cfg.difficulty, after.streak);
    play(next.won ? (next.shown <= 3 ? "goal" : "win") : "lose"); say(next.won ? "right" : "again", 0.3);
  };
  const onGuess = (name: string) => {
    const g = guessName(rs, name);
    setRs(g.rs);
    if (g.result === "correct" || (g.result === "wrong" && g.rs.done)) finishRound(g.rs);
    else if (g.result === "wrong") { play("error"); say("wrong", 0.2); }
    return guessMessage(g.result, g.rs.done);
  };
  const onNext = () => {
    setDone([...done, rs]);
    setI(i + 1);
    if (i + 1 < props.rounds.length) { setRs(startRound(props.rounds[i + 1]!)); window.scrollTo(0, 0); }
  };
  const total = done.reduce((a, r) => a + r.points, 0);
  const over = i >= props.rounds.length;
  useEffect(() => {
    if (!over || gameStamped.current) return;
    gameStamped.current = true;
    saveStats(addGame(loadStats(), kind, total));
    awardMany(gameAchievements(done.filter((r) => r.won).length, done.length));
    if (done.length >= 5 && done.every((r) => r.won)) recordMetric("guess.flawlessGames", 1, {}, "add");
  }, [over, kind, total, done]);

  if (over) {
    const wonN = done.filter((r) => r.won).length;
    const text = shareGame({ title: kind === "career" ? "Career Path" : "Clue ladder", difficulty: DIFFS.find((d) => d.id === cfg.difficulty)!.label, rounds: done, total });
    return (
      <div className="gw-stack">
        <TopBar title="Full time" onBack={props.onMenu} back="Menu" />
        <section className="panel gw-final">
          <div className="gw-cap">{kind === "career" ? "Career Path" : "Clue ladder"} &middot; {cfg.difficulty}</div>
          <div className="gw-big headline">{total}<small>/{done.length * 10}</small></div>
          <p className="gw-sub">{wonN} of {done.length} right. Best score {loadStats().best[kind]}.</p>
          <ul className="gw-list">
            {done.map((r, k) => (
              <li key={k}><span className={`gw-dot ${r.won ? "w" : "l"}`} aria-hidden /><b>{r.round.name}</b><span>{r.won ? `${r.points} pts` : "missed"}</span></li>
            ))}
          </ul>
        </section>
        <ShareBox text={text} />
        <div className="gw-row">
          <button type="button" className="btn-hard btn-sign gw-btn" onClick={props.onAgain}>Play again</button>
          <button type="button" className="btn-hard btn-ghost gw-btn" onClick={props.onMenu}>Menu</button>
        </div>
      </div>
    );
  }
  return (
    <RoundView
      rs={rs} index={index} label={`Round ${i + 1} of ${props.rounds.length}`}
      banner={<TopBar title={kind === "career" ? "Career Path" : "Who Am I?"} onBack={props.onMenu} back="Menu" right={<span className="gw-score">{total} pts</span>} />}
      onGuess={onGuess} onReveal={() => setRs(revealNext(rs))} onGiveUp={() => { const n = giveUp(rs); setRs(n); finishRound(n); }} onNext={onNext}
      nextLabel={i + 1 >= props.rounds.length ? "See result" : "Next round"}
    />
  );
}

// ------------------------------------------------------------------ daily
function Daily(props: { onMenu: () => void }) {
  const date = todayIso();
  const [store, setStore] = useState(loadDaily);
  const round = useMemo(() => dailyRound(date), [date]);
  const index = useMemo(() => buildIndex(poolOf(dailyCfg)), []);
  const [rs, setRs] = useState<RoundState>(() => startRound(round));
  const saved = useRef(false);
  const existing = store.days[date];

  const finish = (n: RoundState) => {
    if (saved.current) return;
    saved.current = true;
    const next = addDaily(loadDaily(), { date, won: n.won, shown: n.shown, points: n.points, name: n.round.name });
    saveDaily(next); setStore(next);
    try {
      recordDaily(date, "guess", {
        won: n.won,
        label: n.won ? `Solved in ${n.shown} ${n.shown === 1 ? "clue" : "clues"} (${n.points} pts)` : "Not solved",
      });
    } catch { /* record never blocks */ }
    const stats = addRound(loadStats(), n.won, n.shown);
    saveStats(stats);
    awardMany(roundAchievements({ won: n.won, shown: n.shown, streak: stats.streak, difficulty: "medium", daily: true }));
    recordGuessMetrics(n, "medium", stats.streak, true);
    recordMetric("guess.bestDailyStreakDays", next.best);
    play(n.won ? "win" : "lose"); say(n.won ? "right" : "again", 0.3);
  };
  const onGuess = (name: string) => {
    const g = guessName(rs, name);
    setRs(g.rs);
    if (g.result === "correct" || (g.result === "wrong" && g.rs.done)) finish(g.rs);
    else if (g.result === "wrong") { play("error"); say("wrong", 0.2); }
    return guessMessage(g.result, g.rs.done);
  };

  if (existing && !saved.current) {
    const fake: RoundState = { ...startRound(round), shown: existing.shown, done: true, won: existing.won, points: existing.points };
    return (
      <div className="gw-stack">
        <TopBar title="Daily Guess Who" onBack={props.onMenu} back="Menu" />
        <section className="panel gw-final">
          <div className="gw-cap">{date} &middot; one attempt</div>
          <h2 className="headline gw-name">{existing.won ? "Solved" : "Not solved"}</h2>
          <p className="gw-sub">It was <b>{round.name}</b>. {existing.won ? `${existing.shown} ${existing.shown === 1 ? "clue" : "clues"}, ${existing.points} points.` : "Come back tomorrow."}</p>
          <p className="gw-sub">Daily streak {store.streak}. Best {store.best}.</p>
        </section>
        <ShareBox text={shareDaily(date, fake)} />
        <button type="button" className="btn-hard btn-ghost gw-btn" onClick={props.onMenu}>Menu</button>
      </div>
    );
  }
  return (
    <>
      <RoundView
        rs={rs} index={index} label={`Daily · ${date}`}
        banner={<TopBar title="Daily Guess Who" onBack={props.onMenu} back="Menu" />}
        onGuess={onGuess} onReveal={() => setRs(revealNext(rs))} onGiveUp={() => { const n = giveUp(rs); setRs(n); finish(n); }}
        onNext={props.onMenu} nextLabel="Back to menu"
      />
      {rs.done && <div style={{ marginTop: 12 }}><ShareBox text={shareDaily(date, rs)} /></div>}
    </>
  );
}

// ------------------------------------------------------------------ two players
function Two(props: { cfg: PoolCfg; rounds: Round[]; onMenu: () => void; onAgain: () => void }) {
  const index = useIndex(props.cfg);
  const [t, setT] = useState<TwoState>(() => twoStart(props.rounds));
  const who = (n: 0 | 1) => `Player ${n + 1}`;
  const onGuess = (name: string) => {
    const g = twoGuess(t, name);
    setT(g.t);
    if (g.result === "correct") { play("win"); say("right", 0.3); return `Correct! ${who(t.turn)} scores ${g.t.rs.points}.`; }
    if (g.result === "repeat") return "Already tried. Pick someone else.";
    play("error");
    return g.t.rs.done ? "Nobody got it." : `Not him. ${who(g.t.turn)} is up.`;
  };
  if (t.finished) {
    const w = twoWinner(t);
    return (
      <div className="gw-stack">
        <TopBar title="Full time" onBack={props.onMenu} back="Menu" />
        <section className="panel gw-final">
          <div className="gw-cap">Two players</div>
          <h2 className="headline gw-name">{w === null ? "A draw" : `${who(w)} wins`}</h2>
          <div className="gw-big headline">{t.scores[0]} <small>to</small> {t.scores[1]}</div>
          <ul className="gw-list">{t.log.map((l, k) => <li key={k}><span className={`gw-dot ${l.winner === null ? "l" : "w"}`} aria-hidden /><b>{l.name}</b><span>{l.winner === null ? "nobody" : `${who(l.winner)} +${l.points}`}</span></li>)}</ul>
        </section>
        <ShareBox text={shareTwo(t)} />
        <div className="gw-row">
          <button type="button" className="btn-hard btn-sign gw-btn" onClick={props.onAgain}>Rematch</button>
          <button type="button" className="btn-hard btn-ghost gw-btn" onClick={props.onMenu}>Menu</button>
        </div>
      </div>
    );
  }
  const active = t.rs.done ? (t.rs.won ? t.turn : null) : t.turn;
  return (
    <RoundView
      rs={t.rs} index={index} label={`Round ${t.idx + 1} of ${t.rounds.length}`}
      banner={(
        <>
          <TopBar title="Two Players" onBack={props.onMenu} back="Menu" />
          <div className="gw-turn">
            <div className={`gw-p p0${active === 0 ? " on" : ""}`}><span>Player 1</span><b>{t.scores[0]}</b></div>
            <div className={`gw-p p1${active === 1 ? " on" : ""}`}><span>Player 2</span><b>{t.scores[1]}</b></div>
          </div>
          <div className={`gw-now t${t.turn}`} aria-live="polite">{t.rs.done ? (t.rs.won ? `${who(t.turn)} got it` : "Round over") : `${who(t.turn)}, your turn to guess`}</div>
        </>
      )}
      onGuess={onGuess} onReveal={() => setT(twoPass(t))} onGiveUp={() => setT({ ...t, rs: giveUp(t.rs) })}
      onNext={() => setT(twoNext(t))} nextLabel={t.idx + 1 >= t.rounds.length ? "See result" : "Next round"}
      noReveal passLabel="Pass turn"
    />
  );
}

// ------------------------------------------------------------------ root
type Screen =
  | { s: "menu" }
  | { s: "daily" }
  | { s: "ladder" | "career" | "two"; cfg: PoolCfg; rounds: Round[]; k: number };

export function GuessWhoMode(props: { onBack: () => void }) {
  const [screen, setScreen] = useState<Screen>({ s: "menu" });
  const [busy, setBusy] = useState("");
  const kRef = useRef(0);

  const start = useCallback(async (mode: Mode, cfg: PoolCfg) => {
    setBusy("Getting the clues ready");
    let use = cfg;
    if (mode !== "daily" && cfg.leagues.some((l) => EXTRA_LEAGUES.includes(l)) && !extraReady()) {
      setBusy("Loading more leagues");
      try { await loadExtraLeagues(); } catch {
        use = { ...cfg, leagues: cfg.leagues.filter((l) => !EXTRA_LEAGUES.includes(l)) };
        if (!use.leagues.length) use = { ...cfg, leagues: [...CORE_LEAGUES] };
      }
    }
    try { await loadProfiles(); } catch { /* the game works from season rows alone */ }
    window.scrollTo(0, 0);
    if (mode === "daily") { setBusy(""); play("whistle"); setScreen({ s: "daily" }); return; }
    const seed = (Math.random() * 4294967296) >>> 0;
    const rounds = buildGame({ kind: mode === "career" ? "career" : "ladder", cfg: use, seed, rounds: mode === "two" ? TWO_ROUNDS : ROUNDS });
    if (!rounds.length) { setBusy("No players in that pool. Pick more leagues or eras."); return; }
    setBusy("");
    play("whistle");
    kRef.current++;
    setScreen({ s: mode, cfg: use, rounds, k: kRef.current });
  }, []);
  const toMenu = useCallback(() => { setScreen({ s: "menu" }); window.scrollTo(0, 0); }, []);

  let body: ReactNode;
  if (screen.s === "daily") body = <Daily onMenu={toMenu} />;
  else if (screen.s === "two") body = <Two key={screen.k} cfg={screen.cfg} rounds={screen.rounds} onMenu={toMenu} onAgain={() => void start("two", screen.cfg)} />;
  else if (screen.s === "ladder" || screen.s === "career") {
    const kind = screen.s;
    body = <Solo key={screen.k} kind={kind} cfg={screen.cfg} rounds={screen.rounds} onMenu={toMenu} onAgain={() => void start(kind, screen.cfg)} />;
  } else body = <Menu onStart={(m, c) => void start(m, c)} onBack={props.onBack} busy={busy} />;
  return <div className="gw-root">{body}</div>;
}
