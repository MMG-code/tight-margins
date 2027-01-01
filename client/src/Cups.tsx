// Cups tab for The Long Haul: your cup paths, the next tie, and a
// bracket for every cup. Programme print style, no gradients.
import { useMemo, useState } from "react";
import "./cups.css";
import * as M from "./career";
import type { Career } from "./career";
import * as C from "./cups";
import { ClubBadge, ClubTag } from "./Badge";
import { LeagueBadge } from "./Crest";

function TieCard(props: { tie: C.CupTie; mine: boolean }) {
  const { tie, mine } = props;
  const played = tie.w != null;
  const row = (club: string, goals: number | undefined, pen: number | undefined) => (
    <div className={`cup-team ${played ? (tie.w === club ? "won" : "lost") : ""}`}>
      <ClubTag club={club} size={18} wrap />
      <span className="cup-score">{played ? goals : ""}{pen != null ? <small className="text-xs"> ({pen})</small> : null}</span>
    </div>
  );
  return (
    <li className={`cup-tie ${mine ? "mine" : ""}`}>
      {row(tie.h, tie.hg, tie.pens?.[0])}
      {row(tie.a, tie.ag, tie.pens?.[1])}
      {(tie.n || tie.et || tie.pens) && (
        <p className="cup-note">{[tie.n ? "Neutral venue" : "", tie.pens ? "Penalties" : tie.et ? "After extra time" : ""].filter(Boolean).join(" · ")}</p>
      )}
    </li>
  );
}

export function CupsTab(props: { career: Career; act: (fn: (c: Career) => string | void) => void }) {
  const { career: c, act } = props;
  const cups = C.cupsOf(c);
  const status = useMemo(() => C.userCupStatus(c), [c, c.week, c.cups]);
  const mineIds = status.map((s) => s.cup.id);
  const order = [...cups].sort((a, b) => Number(mineIds.includes(b.id)) - Number(mineIds.includes(a.id)));
  const [sel, setSel] = useState<C.CupId | null>(null);
  const cup = order.find((x) => x.id === sel) ?? order[0];
  const defaultRound = cup ? Math.max(0, cup.rounds.findIndex((r) => !r.done)) : 0;
  const [roundSel, setRoundSel] = useState<number | null>(null);
  const ri = cup ? Math.min(roundSel ?? defaultRound, cup.rounds.length - 1) : 0;
  const round = cup?.rounds[ri];

  const next = status.filter((s) => s.state === "alive")
    .sort((a, b) => (a.round?.week ?? 99) - (b.round?.week ?? 99))[0];
  const due = next?.round != null && next.round.week <= c.week;
  const xi = c.xi.map((id) => c.players[id]).filter(Boolean) as M.MPlayer[];
  const avgFit = xi.length ? Math.round(xi.reduce((s, p) => s + p.fitness, 0) / xi.length) : 0;
  const tired = xi.filter((p) => p.fitness < 80).length;
  const banned = Object.keys(c.cups?.bans ?? {}).map((id) => c.players[id]).filter((p) => p && p.club === c.userClub) as M.MPlayer[];

  if (!cups.length) {
    return (
      <section className="panel mt-4 p-4 sm:p-5">
        <h2 className="headline text-3xl">Cups</h2>
        <p className="mt-2 text-sm">No cup competitions are running for this season yet.</p>
      </section>
    );
  }

  const outlook = next?.tie ? C.tieOutlook(c, next.tie) : null;
  const share = outlook ? Math.max(8, Math.min(92, 50 + (outlook.you - outlook.opp) * 4)) : 50;

  return (
    <section className="mt-4 space-y-4">
      <div className="panel p-4 sm:p-5">
        <h2 className="headline text-3xl">Cups</h2>
        <p className="cups-sub mt-1">Single leg ties, no replays. Extra time and penalties settle a draw. Cup matches add to squad fatigue, so rotate when the league matters more.</p>

        {next?.tie && next.round && next.ri != null && (
          <div className="ticket cup-next mt-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="tag tag-mustard">{C.cupName(next.cup.id)}</span>
              <span className="tag">{next.round.name}</span>
              <span className="text-sm font-bold text-[var(--dim)]">
                {due ? "Due now" : `Midweek before matchweek ${next.round.week + 1}`}
              </span>
            </div>
            <div className="cup-vs">
              <div className="cup-side"><ClubBadge club={next.tie.h} size={44} /><b>{next.tie.h}</b></div>
              <span className="cup-v">v</span>
              <div className="cup-side"><ClubBadge club={next.tie.a} size={44} /><b>{next.tie.a}</b></div>
            </div>
            <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-sm font-semibold">
              <LeagueBadge league={(c.clubs[outlook?.opponent ?? ""]?.league ?? "CH") as string} size={15} />
              <span>{next.tie.n ? "Neutral venue" : next.tie.h === c.userClub ? "At home" : "Away"} · {M.LEAGUE_NAMES[(c.clubs[outlook?.opponent ?? ""]?.league ?? "CH") as M.LeagueId]}</span>
            </p>
            {outlook && (
              <>
                <div className="cup-meter" aria-label="Squad strength comparison">
                  <span>{outlook.you}</span>
                  <div className="bar"><i style={{ width: `${share}%` }} /></div>
                  <span>{outlook.opp}</span>
                </div>
                <p className="mt-1 text-center text-sm font-bold">{outlook.verdict}</p>
              </>
            )}
            <p className="mt-2 text-sm text-[var(--dim)]">
              Your XI averages {avgFit}% fitness{tired ? `, ${tired} starter${tired > 1 ? "s" : ""} below 80%` : ""}.
              {banned.length ? ` Suspended: ${banned.map((p) => p.name).join(", ")}.` : ""}
            </p>
            <div className="cup-actions">
              {due && (
                <>
                  <button type="button" className="btn-hard btn-kickoff" onClick={() => act((cc) => M.startLiveMatch(cc))}>Play live</button>
                  <button type="button" className="btn-hard btn-ghost" onClick={() => act((cc) => {
                    const line = M.playWeek(cc);
                    return line ? `Full time: ${line}` : "Played.";
                  })}>Quick sim</button>
                </>
              )}
              <button type="button" className="btn-hard btn-navy" onClick={() => act((cc) => C.restTired(cc))}>Rest tired starters</button>
              <button type="button" className="btn-hard btn-ghost" onClick={() => act((cc) => { M.autoPick(cc); return "Strongest available XI picked."; })}>Pick best XI</button>
            </div>
          </div>
        )}

        {status.length > 0 && (
          <div className="mt-4">
            <h3 className="headline text-2xl">Your cup paths</h3>
            <ul className="mt-2 space-y-2">
              {status.map((s) => (
                <li key={s.cup.id} className="ticket cup-path">
                  <div className="min-w-0">
                    <h4>{s.name}</h4>
                    <p className="cups-sub">{s.cup.field} clubs · {s.cup.rounds.length} rounds</p>
                  </div>
                  <p className="cup-state">
                    {s.state === "won" && <span className="tag tag-mustard">Winners</span>}
                    {s.state === "alive" && <>Still in<br /><span className="text-[var(--dim)]">{s.round?.name}</span></>}
                    {s.state === "bye" && <>Bye<br /><span className="text-[var(--dim)]">Enter {s.round?.name}</span></>}
                    {s.state === "out" && (s.outTie
                      ? <><span className="tag tag-loss">Out</span><br /><span className="text-[var(--dim)]">{s.round?.name}, {C.tieScore(s.outTie)}</span></>
                      : <span className="tag tag-loss">Out</span>)}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}
        {status.length === 0 && (
          <p className="mt-4 text-sm">Your club is not in a simulated cup field this season.</p>
        )}
      </div>

      {cup && round && (
        <div className="panel p-4 sm:p-5">
          <h3 className="headline text-2xl">Draw and results</h3>
          <div className="cup-strip mt-2" role="tablist" aria-label="Choose a cup">
            {order.map((x) => (
              <button key={x.id} type="button" role="tab" aria-selected={x.id === cup.id}
                className={`chip ${x.id === cup.id ? "seg-on" : ""}`}
                onClick={() => { setSel(x.id); setRoundSel(null); }}>
                {C.cupName(x.id)}{mineIds.includes(x.id) ? " ★" : ""}
              </button>
            ))}
          </div>
          <p className="cups-sub mt-2">{C.cupDef(cup.id).blurb}</p>
          <div className="cup-strip mt-3" role="tablist" aria-label="Choose a round">
            {cup.rounds.map((r, i) => (
              <button key={i} type="button" role="tab" aria-selected={i === ri}
                className={`chip ${i === ri ? "seg-on" : ""}`} onClick={() => setRoundSel(i)}>
                {r.name}{r.done ? "" : i === defaultRound ? " •" : ""}
              </button>
            ))}
          </div>
          <p className="cups-sub mt-2">
            {round.ties.length ? `${round.ties.length} tie${round.ties.length > 1 ? "s" : ""}` : "Not drawn yet"} · midweek before matchweek {round.week + 1}
            {round.ties.length > 0 && round.name === "Final" && cup.winner ? ` · Winners: ${cup.winner}` : ""}
          </p>
          {round.ties.length > 0 ? (
            <ul className="cup-ties">
              {round.ties.map((t, i) => <TieCard key={i} tie={t} mine={t.h === c.userClub || t.a === c.userClub} />)}
            </ul>
          ) : (
            <p className="mt-2 text-sm">The draw is made when the previous round finishes.
              {ri === 1 && cup.pre ? ` ${cup.byes.length} clubs wait in the wings and join this round.` : ""}</p>
          )}
          {ri === 0 && cup.pre && (
            <p className="cups-sub mt-3">{cup.byes.length} higher ranked clubs have a bye to the next round.</p>
          )}
        </div>
      )}

      {c.cups && c.cups.hall.length > 0 && (
        <div className="panel p-4 sm:p-5">
          <h3 className="headline text-2xl">Past winners</h3>
          <ul className="cup-hall mt-2">
            {[...c.cups.hall].reverse().slice(0, 12).map((h, i) => (
              <li key={i}>
                <span>{M.seasonLabel(h.season)} {C.cupName(h.cup)}</span>
                <b className="text-right">{h.winner}</b>
              </li>
            ))}
          </ul>
        </div>
      )}
      {c.history.some((h) => h.cups?.some((x) => x.user)) && (
        <div className="panel p-4 sm:p-5">
          <h3 className="headline text-2xl">Your cup record</h3>
          <ul className="cup-hall mt-2">
            {c.history.flatMap((h) => (h.cups ?? []).filter((x) => x.user).map((x) => ({ h, x }))).reverse().slice(0, 14).map(({ h, x }, i) => (
              <li key={i}><span>{M.seasonLabel(h.season)} {C.cupName(x.cup)}</span><b className="text-right">{x.user}</b></li>
            ))}
          </ul>
        </div>
      )}
      <p className="cups-sub px-1">Foreign cups include top flight clubs only. Every tie is a single leg with no replays.</p>
    </section>
  );
}
