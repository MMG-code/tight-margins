import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ClubBadge } from "./Badge";
import { CORE_LEAGUES, ERA_PACKS, extraReady, loadExtraLeagues } from "./game";
import { FORMATIONS, boostById, leaguesOf, packSize, startingRerolls, usesExtraLeagues, type Card, type FormationId, type Lines, type Pos, type Team } from "./draftcup";
import {
  afterMatch, boostTurn, chooseBoostTwoP, cleanNames, lastMatch, newTwoP, pickTwoP, rerollTwoP, shareTextTwoP, slotOf, turnOf,
  type TwoPConfig, type TwoPState,
} from "./draftcup2p";
import { LeaguePicker, sameLeagues, useLeagueData, useLeaguePool } from "./LeaguePicker";
import { BoostScreen, Draft, ERA_LABEL, FormationDots, MatchCore, ModeToggle, Section, TopBar, copyText, rnd, surname, type DraftView } from "./DraftCup";
import { play } from "./sound";
import { BrandLogo } from "./BrandLogo";
import "./draftcup2p.css";

const SAVE_KEY = "tm-draftcup-2p-v1";
const FORMATION_IDS = Object.keys(FORMATIONS) as FormationId[];
const LINES: [keyof Lines, string][] = [["G", "GK"], ["D", "DEF"], ["M", "MID"], ["F", "ATT"]];

function loadSave(): TwoPState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as TwoPState;
    if (!s || s.v !== 1 || !s.cfg || !Array.isArray(s.teams) || s.teams.length !== 2 || !s.phase) return null;
    return s;
  } catch { return null; }
}
function writeSave(s: TwoPState | null) {
  try { if (s) localStorage.setItem(SAVE_KEY, JSON.stringify(s)); else localStorage.removeItem(SAVE_KEY); } catch { /* storage full or blocked */ }
}
/** Who should be holding the phone next, or null when nobody needs to hide anything. */
function coverAfter(s: TwoPState): 0 | 1 | null {
  if (s.phase === "draft") return turnOf(s);
  if (s.phase === "boost") return boostTurn(s) ?? null;
  return null;
}

// ------------------------------------------------------------------ privacy screen
function Cover(props: { name: string; line: string; onGo: () => void; onMenu: () => void }) {
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => { btn.current?.focus({ preventScroll: true }); window.scrollTo(0, 0); }, []);
  return (
    <div className="dc2-cover" role="dialog" aria-label={`Pass the phone to ${props.name}`}>
      <div className="dc2-cover-brand"><BrandLogo variant="mark" /></div>
      <p className="dc2-cover-cap dc-condensed">TIGHT MARGINS &middot; NO PEEKING</p>
      <p className="dc2-cover-pass headline dc-condensed">Pass the phone to</p>
      <p className="dc2-cover-name headline dc-condensed">{props.name}</p>
      <p className="dc2-cover-line">{props.line}</p>
      <button ref={btn} type="button" className="btn-hard btn-kickoff dc-btn" onClick={props.onGo}>I&apos;m {props.name}, show my turn</button>
      <button type="button" className="dc2-cover-menu" onClick={props.onMenu}>Menu</button>
    </div>
  );
}

// ------------------------------------------------------------------ setup
function TwoSetup(props: {
  saved: TwoPState | null; busy: string | null; onStart: (cfg: TwoPConfig) => void; onResume: () => void; onSolo: () => void; onBack: () => void;
}) {
  const [n1, setN1] = useState("");
  const [n2, setN2] = useState("");
  const [draftEras, setDraftEras] = useState<string[]>(ERA_PACKS.map((p) => p.id));
  const [leagues, setLeaguesRaw] = useState<string[]>([...CORE_LEAGUES]);
  const [formation, setFormation] = useState<FormationId>("4-4-2");
  const [format, setFormat] = useState<1 | 3>(1);
  const data = useLeagueData(leagues, setLeaguesRaw);
  const setLeagues = (l: string[]) => { data.clearFailed(); setLeaguesRaw(l); };
  const pool = useLeaguePool(draftEras, leagues, data.status);
  const probe = { draftEras };
  const toggleEra = (id: string) => setDraftEras((cur) => cur.includes(id) ? (cur.length > 1 ? cur.filter((x) => x !== id) : cur) : [...cur, id]);
  const sv = props.saved;
  const names = cleanNames(n1, n2);
  const start = () => props.onStart({
    seed: (Math.random() * 4294967296) >>> 0, draftEras, formation, format, names,
    ...(sameLeagues(leagues, CORE_LEAGUES) ? {} : { leagues }),
  });
  return (
    <div className="dc-stack">
      <TopBar title="Draft Cup" onBack={props.onBack} back="Menu" />
      <div className="dc-hero">
        <h2 className="headline dc-condensed">Versus a friend.</h2>
        <p>Two of you, one phone. You take turns drafting an XI, then your teams play it out.</p>
      </div>
      <ModeToggle mode="two" onSolo={props.onSolo} onTwo={() => undefined} />
      {sv && sv.phase !== "done" && (
        <button type="button" className="ticket dc-resume" onClick={props.onResume} aria-label="Resume your saved two-player game">
          <span style={{ flex: 1, minWidth: 0 }}>
            <span className="dc-cap">Resume</span><br />
            <b className="dc-condensed" style={{ fontSize: 20 }}>
              {sv.cfg.names[0]} v {sv.cfg.names[1]} &middot; {sv.phase === "draft" ? `${sv.teams[0].length + sv.teams[1].length} of 22 picks` : "match time"}
            </b>
          </span>
          <span className="tag tag-mustard">{props.busy ?? "Continue"}</span>
        </button>
      )}
      <Section title="Players" hint="Names show on the cards and the result.">
        <div className="dc2-names">
          <label className="dc2-field"><span className="dc-cap">Player 1</span>
            <input className="dc2-input" value={n1} maxLength={14} placeholder="Player 1" autoComplete="off" onChange={(e) => setN1(e.target.value)} /></label>
          <label className="dc2-field"><span className="dc-cap">Player 2</span>
            <input className="dc2-input" value={n2} maxLength={14} placeholder="Player 2" autoComplete="off" onChange={(e) => setN2(e.target.value)} /></label>
        </div>
      </Section>
      <Section title="You both draft from" hint="Pick one or more eras. Mix them freely.">
        <div className="dc-grid3">
          {ERA_PACKS.map((p) => (
            <button key={p.id} type="button" className="chip dc-chip" aria-pressed={draftEras.includes(p.id)} onClick={() => toggleEra(p.id)}>{p.label}</button>
          ))}
          <button type="button" className="chip dc-chip" aria-pressed={draftEras.length === ERA_PACKS.length} onClick={() => setDraftEras(ERA_PACKS.map((p) => p.id))}>All eras</button>
        </div>
        <div className={`dc-note${draftEras.length >= 3 ? " on" : ""}`}>
          {packSize(probe)}-card packs and {startingRerolls(probe)} rerolls each{draftEras.length >= 3 ? ". Three or more eras earns the bonus." : ". Pick 3 or more eras for 6 cards and 1 extra reroll."}
        </div>
      </Section>
      <Section title="Leagues" hint="Tap to include or leave out. At least one stays on.">
        <LeaguePicker leagues={leagues} onChange={setLeagues} status={data.status} failed={data.failed} total={pool.total} warning={pool.warning} />
      </Section>
      <Section title="Formation" hint="You both play the same shape, so the packs match.">
        <div className="dc-grid3">
          {FORMATION_IDS.map((f) => (
            <button key={f} type="button" className="chip dc-chip dc-form" aria-pressed={formation === f} onClick={() => setFormation(f)} aria-label={`Formation ${f}`}>
              <FormationDots id={f} /><b className="dc-condensed">{f}</b>
            </button>
          ))}
        </div>
      </Section>
      <Section title="Match format">
        <div className="dc-grid2">
          <button type="button" className="chip dc-chip" aria-pressed={format === 1} onClick={() => setFormat(1)}>One match</button>
          <button type="button" className="chip dc-chip" aria-pressed={format === 3} onClick={() => setFormat(3)}>Best of three</button>
        </div>
        <div className="dc-note">
          {format === 1 ? "One match decides it. Extra time and penalties if it is level." : "First to win two of three matches. Same XIs, a fresh boost each match."}
        </div>
      </Section>
      <div className="dc-note on">Fair packs: you both see the same pack for each pick. You can both take the same card.</div>
      {pool.warning && <div className="dc-note warn" role="alert">{pool.warning}</div>}
      <button type="button" className="btn-hard btn-sign dc-btn" onClick={start} disabled={!pool.ok} aria-label="Start the draft">
        {pool.counting ? "Loading leagues" : "Start draft"}
      </button>
    </div>
  );
}

// ------------------------------------------------------------------ result
function Result(props: { game: TwoPState; onRematch: () => void; onMenu: () => void }) {
  const { game: g } = props;
  const [n1, n2] = g.cfg.names;
  const w = g.winner ?? 0;
  const [a, b] = g.built!;
  const text = shareTextTwoP(g);
  const [copied, setCopied] = useState(false);
  const scorers = [0, 1].map((side) => {
    const m = new Map<string, number>();
    for (const r of g.matches) for (const e of r.goalEvents) if (e.side === side) m.set(e.scorer, (m.get(e.scorer) ?? 0) + 1);
    return [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, 3);
  });
  const groups: Pos[] = ["F", "M", "D", "G"];
  const diff = (k: keyof Lines) => rnd(a.rating.lines[k] - b.rating.lines[k]);
  const xi = (t: Team) => groups.map((p) => (
    <div key={p} className="dc-xi">{t.cards.filter((c: Card) => c.pos === p).map((c) => <span key={c.id} className={`tier-${c.tier}`}>{surname(c.name)} {c.rating}</span>)}</div>
  ));
  return (
    <div className="dc-stack">
      <TopBar title="Full time" onBack={props.onMenu} back="Menu" />
      <section className="panel dc-final-hero" style={{ background: "linear-gradient(180deg, rgba(240,180,41,0.22), var(--surface))" }}>
        <p className="dc-cap" style={{ margin: 0 }}>{g.cfg.format === 3 ? "Best of three" : "One match"}</p>
        <div style={{ display: "flex", justifyContent: "center", margin: "8px 0" }}><ClubBadge club={g.cfg.names[w]!} size={56} /></div>
        <h2 className="dc-res-title headline dc-condensed" style={{ fontSize: 40 }}>{g.cfg.names[w]} wins</h2>
        <p style={{ margin: "6px 0 0", fontSize: 15 }}>
          {g.cfg.format === 3 ? `${n1} ${g.wins[0]}-${g.wins[1]} ${n2} in the series.` : `${n1} ${g.matches[0]!.goals[0]}-${g.matches[0]!.goals[1]} ${n2}${g.matches[0]!.pens ? ` (pens ${g.matches[0]!.pens![0]}-${g.matches[0]!.pens![1]})` : ""}.`}
        </p>
      </section>
      {g.matches.length > 1 && (
        <section className="panel dc-pad" aria-label="Match scores">
          {g.matches.map((m, i) => (
            <div key={i} className="dc-hist">
              <span>Match {i + 1}</span>
              <b>{n1} {m.goals[0]}-{m.goals[1]} {n2}{m.pens ? ` (pens ${m.pens[0]}-${m.pens[1]})` : m.extraTime ? " (aet)" : ""}</b>
            </div>
          ))}
        </section>
      )}
      <section className="panel dc-pad" aria-label="Team ratings side by side">
        <div className="dc-vs">
          <div className="side"><ClubBadge club={n1} size={40} /><b className="dc-condensed">{n1}</b></div>
          <div className="mid dc-condensed">v</div>
          <div className="side"><ClubBadge club={n2} size={40} /><b className="dc-condensed">{n2}</b></div>
        </div>
        <table className="dc-cmp">
          <tbody>
            <tr><td className="dc-condensed"><b>{rnd(a.rating.overall)}</b></td><td className="lb">TEAM</td><td className="dc-condensed"><b>{rnd(b.rating.overall)}</b></td></tr>
            {LINES.map(([k, l]) => {
              const d = diff(k);
              return <tr key={k}><td className={d > 0 ? "up" : ""}>{rnd(a.rating.lines[k])}</td><td className="lb">{l}</td><td className={d < 0 ? "dn" : ""}>{rnd(b.rating.lines[k])}</td></tr>;
            })}
            <tr><td>+{a.rating.chemistry.toFixed(1)}</td><td className="lb">CHEM</td><td>+{b.rating.chemistry.toFixed(1)}</td></tr>
          </tbody>
        </table>
        <div className="dc-scorers" style={{ marginTop: 10 }}>
          {[0, 1].map((side) => (
            <div key={side}>
              <div className="dc-cap">{g.cfg.names[side]} scorers</div>
              {scorers[side]!.length ? scorers[side]!.map(([n, c]) => <div key={n}>{n} <b>{c}</b></div>) : <div style={{ color: "var(--dim)" }}>No goals</div>}
            </div>
          ))}
        </div>
      </section>
      <section className="panel dc-pad">
        <p className="dc-cap" style={{ margin: 0 }}>{n1} &middot; {a.formation}</p>{xi(a)}
        <p className="dc-cap" style={{ margin: "10px 0 0" }}>{n2} &middot; {b.formation}</p>{xi(b)}
      </section>
      <section className="panel dc-pad">
        <p className="dc-cap" style={{ margin: "0 0 6px" }}>Share card</p>
        <div className="dc-share">{text}</div>
        <button type="button" className="btn-hard btn-navy dc-btn" style={{ marginTop: 8 }} aria-label="Copy share card to clipboard"
          onClick={async () => { const ok = await copyText(text); setCopied(ok); play(ok ? "sign" : "error"); }}>{copied ? "Copied" : "Copy share card"}</button>
      </section>
      <div className="dc-row">
        <button type="button" className="btn-hard btn-sign dc-btn" onClick={props.onRematch}>Rematch (new packs)</button>
        <button type="button" className="btn-hard btn-ghost dc-btn" onClick={props.onMenu}>Back to menu</button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ root
export default function DraftCup2P(props: { onSolo: () => void; onBack: () => void }) {
  const [game, setGameState] = useState<TwoPState | null>(loadSave);
  const ref = useRef<TwoPState | null>(game);
  const [view, setView] = useState<"setup" | "play">(game?.phase === "done" ? "play" : "setup");
  const [cover, setCover] = useState<0 | 1 | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const commit = useCallback((fn: (s: TwoPState) => void): TwoPState => {
    const next = structuredClone(ref.current!);
    fn(next);
    ref.current = next;
    writeSave(next);
    setGameState(next);
    return next;
  }, []);
  const begin = useCallback((s: TwoPState) => {
    ref.current = s; writeSave(s); setGameState(s);
    setCover(coverAfter(s)); setView("play"); window.scrollTo(0, 0);
  }, []);
  const toMenu = useCallback(() => { setView("setup"); setCover(null); window.scrollTo(0, 0); }, []);
  const clearAndMenu = useCallback(() => { ref.current = null; writeSave(null); setGameState(null); toMenu(); }, [toMenu]);

  const onStart = useCallback((cfg: TwoPConfig) => { play("whistle"); begin(newTwoP(cfg)); }, [begin]);
  const onResume = useCallback(() => {
    const s = ref.current;
    if (!s) return;
    if (!usesExtraLeagues(leaguesOf(s.cfg)) || extraReady()) return begin(s);
    setBusy("Loading");
    loadExtraLeagues().then(() => { setBusy(null); begin(s); }).catch(() => setBusy("Offline, retry"));
  }, [begin]);

  const g = game;
  const draftView: DraftView | null = useMemo(() => {
    if (!g || g.phase !== "draft") return null;
    const p = turnOf(g);
    return { cfg: { formation: g.cfg.formation }, team: g.teams[p], pack: g.pack, slotIdx: slotOf(g), rerolls: g.rerolls[p] };
  }, [g]);

  if (view === "setup" || !g) {
    return <TwoSetup saved={g} busy={busy} onStart={onStart} onResume={onResume} onSolo={props.onSolo} onBack={props.onBack} />;
  }
  const names = g.cfg.names;

  if (g.phase === "done") {
    return <Result game={g} onRematch={() => { play("whistle"); begin(newTwoP({ ...g.cfg, seed: (Math.random() * 4294967296) >>> 0 })); }} onMenu={clearAndMenu} />;
  }

  if (g.phase === "draft" && draftView) {
    const p = turnOf(g);
    if (cover !== null) {
      return <Cover name={names[cover]!} line={g.teams[0].length + g.teams[1].length === 0 ? "You draft first. Same packs for both of you." : `Pick ${slotOf(g) + 1} of 11`}
        onGo={() => { play("tap"); setCover(null); }} onMenu={toMenu} />;
    }
    return (
      <Draft cup={draftView} title={`${names[p]}: pick ${slotOf(g) + 1} of 11`} badge={names[p]} menuLabel="Menu" onMenu={toMenu}
        onReroll={() => commit((s) => { rerollTwoP(s); })}
        onPick={(i) => {
          play("sign");
          const next = commit((s) => { pickTwoP(s, i); });
          setCover(coverAfter(next)); window.scrollTo(0, 0);
        }} />
    );
  }

  if (g.phase === "boost" && g.built) {
    const p = boostTurn(g);
    if (p === undefined) return null;
    if (cover !== null) {
      return <Cover name={names[cover]!} line="Pick your boost in secret." onGo={() => { play("tap"); setCover(null); }} onMenu={toMenu} />;
    }
    const matchNo = g.matches.length + 1;
    return (
      <BoostScreen key={`${matchNo}-${p}`} me={g.built[p]} offer={g.boostOffer[p]} title={`${names[p]}: pick a boost`} backLabel="Menu" cta="Lock it in"
        hint={g.cfg.format === 3 ? `Match ${matchNo} of up to 3. Keep it secret.` : "Keep it secret."}
        onBack={toMenu}
        onKickoff={(id) => {
          const next = commit((s) => { chooseBoostTwoP(s, id); });
          play("sign");
          setCover(coverAfter(next)); window.scrollTo(0, 0);
        }} />
    );
  }

  const m = lastMatch(g);
  if (g.phase === "played" && m && g.built) {
    const teams = { [g.built[0].id]: g.built[0], [g.built[1].id]: g.built[1] };
    const need = g.cfg.format === 3 ? 2 : 1;
    const over = Math.max(...g.wins) >= need;
    const title = g.cfg.format === 3 ? `Match ${g.matches.length} of 3` : "The match";
    return (
      <MatchCore key={g.matches.length} teams={teams} res={m} title={title} next={over ? "See the result" : "Next match"}
        subtitle={g.cfg.format === 3 ? `Series: ${names[0]} ${g.wins[0]}-${g.wins[1]} ${names[1]}` : undefined}
        onDone={() => { const next = commit((s) => { afterMatch(s); }); setCover(coverAfter(next)); window.scrollTo(0, 0); }} />
    );
  }
  void boostById;
  return null;
}
