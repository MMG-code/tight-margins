// Tight Margins: The Long Haul — Squad Hub tab (manager enrichment slice).
// Morale/form/fitness/chemistry, roles, contract watch, training focus,
// generated news and player discourse. Printed-programme style, mobile-first.
import { useEffect } from "react";
import * as M from "./career";
import * as H from "./hub";
import * as X from "./complexity";
import * as C2 from "./content2";
import type { Career, MPlayer } from "./career";

const POS_LABEL: Record<string, string> = { G: "GK", D: "DEF", M: "MID", F: "FWD" };

function Meter(props: { label: string; value: number; max?: number; note: string }) {
  const pct = Math.max(0, Math.min(100, (props.value / (props.max ?? 100)) * 100));
  return (
    <div>
      <p className="flex items-baseline justify-between text-sm font-bold">
        <span>{props.label}</span><span>{props.value}{props.max ? "" : "/100"}</span>
      </p>
      <div className="mt-1 h-2.5 overflow-hidden rounded-full border border-[var(--border)] bg-[var(--surface2)]" aria-hidden>
        <div className="h-full bg-[var(--primary)]" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-0.5 text-xs font-semibold text-[var(--dim)]">{props.note}</p>
    </div>
  );
}

function PlayerLine(props: { career: Career; p: MPlayer; right: string }) {
  const { career: c, p } = props;
  return (
    <li className="flex items-center justify-between gap-2 border-b border-dashed border-[var(--border)] py-1.5 text-sm last:border-0">
      <span className="min-w-0 truncate">
        <span className="mr-1.5 inline-block border-[1.5px] border-[var(--border)] px-1 text-xs font-black">
          {POS_LABEL[p.pos]}</span>
        <strong>{p.name}</strong>
        <span className="text-[var(--dim)]"> · {M.ageOf(p, c.season)} · {Math.round(p.rating)}</span>
      </span>
      <span className="shrink-0 font-bold">{props.right}</span>
    </li>
  );
}

export function HubTab(props: {
  career: Career;
  act: (fn: (c: Career) => string | void) => void;
}) {
  const { career: c, act } = props;
  // Fresh news + a possible conversation each week; both idempotent.
  useEffect(() => { act((cc) => { H.generateNews(cc); H.maybeDiscourse(cc); X.boardAction(cc); X.newsCycle(cc); X.maybePress(cc); X.judgePromises(cc); C2.contentNews(cc); C2.maybeDiscourse2(cc); }); },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [c.season, c.week]);
  const hub = H.squadHub(c);
  const state = H.hubOf(c);
  const focus = state.trainingFocus ?? "balanced";
  const pending = (state.discourse ?? []).filter((d) => !d.resolved);
  const news = state.newsFeed ?? [];
  const board = X.boardProfile(c);
  const cx = X.cxOf(c);
  const press = (cx.press ?? []).filter((p) => !p.resolved);
  const promises = (cx.promises ?? []).filter((p) => p.kept === undefined);

  return (
    <div className="mt-4 space-y-4">
      <section className="panel p-4 sm:p-5">
        <h2 className="headline text-3xl">Squad hub</h2>
        <p className="mt-1 text-sm font-semibold text-[var(--dim)]">
          The dressing room at a glance — morale, legs, chemistry and who needs a word.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Meter label="Squad morale" value={hub.morale}
            note={hub.morale >= 70 ? "Buzzing. Protect it." : hub.morale >= 55 ? "Steady enough." : "Flat. A result or a conversation needed."} />
          <Meter label="Chemistry" value={hub.chemistry}
            note="Shared minutes, settled XI, morale spread." />
          <Meter label="XI fitness" value={hub.fitness}
            note={hub.fitness >= 88 ? "Fresh legs." : hub.fitness >= 78 ? "Carrying knocks." : "Running on fumes — rotate."} />
          <Meter label="Leadership" value={hub.leadership}
            note={hub.captain ? `Captain: ${hub.captain.name}` : "No obvious leader."} />
        </div>
        <p className="mt-3 text-sm font-bold">XI form average: {hub.form.toFixed(1)}
          <span className="font-semibold text-[var(--dim)]"> · Fan mood {Math.round(state.fanMood ?? 60)}/100</span></p>

        {hub.roles.length > 0 && (
          <div className="mt-4">
            <h3 className="headline text-xl">Roles in the room</h3>
            <ul className="mt-1">
              {hub.roles.map((r) => (
                <PlayerLine key={r.label} career={c} p={r.player} right={r.label} />
              ))}
            </ul>
          </div>
        )}
        {hub.captain && (
          <label className="mt-3 block text-sm font-bold">Captain
            <select className="ml-2 border-[1.5px] border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 font-semibold"
              value={hub.captain.id}
              onChange={(e) => act((cc) => H.setCaptain(cc, e.target.value))}>
              {M.squadOf(c, c.userClub)
                .slice().sort((a, b) => b.rating - a.rating).slice(0, 15)
                .map((p) => <option key={p.id} value={p.id}>{p.name} ({POS_LABEL[p.pos]})</option>)}
            </select>
          </label>
        )}
      </section>

      {pending.length > 0 && (
        <section className="panel p-4 sm:p-5">
          <h3 className="headline text-2xl">Player discourse</h3>
          {pending.map((d) => (
            <article key={d.id} className="ticket mt-3 px-4 py-3">
              <p className="text-xs font-black uppercase tracking-wide text-[var(--dim)]">
                {H.seasonWeekLabel(d)}</p>
              <h4 className="headline mt-0.5 text-xl">{d.title}</h4>
              <p className="mt-1 text-sm">{d.body}</p>
              <div className="mt-3 flex flex-col gap-2">
                {d.choices.map((ch, i) => (
                  <button key={ch.label} type="button"
                    className="btn-hard btn-ghost px-3 py-2 text-left text-sm"
                    onClick={() => act((cc) => H.resolveDiscourse(cc, d.id, i))}>
                    <strong>{ch.label}</strong>
                    <span className="block text-xs font-semibold text-[var(--dim)]">{ch.effect}</span>
                  </button>
                ))}
              </div>
            </article>
          ))}
        </section>
      )}


      <section className="panel p-4 sm:p-5">
        <h3 className="headline text-2xl">The boardroom</h3>
        <p className="mt-1 text-sm"><strong>{board.label}.</strong> {board.blurb}</p>
        <p className="mt-1 text-sm font-semibold text-[var(--dim)]">{X.boardSummary(c)}</p>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <Meter label="Board patience" value={board.patience} max={14} note="Poor weeks tolerated before pressure bites." />
          <Meter label="Ambition" value={board.ambition} note="How hard expectation pushes." />
          <Meter label="Spending appetite" value={board.spending} note="Fees and wages they will stomach." />
          <Meter label="Interference" value={board.interference} note="How often they meddle in your job." />
        </div>
        {promises.length > 0 && (
          <div className="mt-3">
            <h4 className="text-sm font-black uppercase tracking-wide">Promises on the record</h4>
            <ul className="mt-1 text-sm">{promises.map((p) => (
              <li key={p.id} className="py-0.5">{p.text} <span className="text-[var(--dim)]">Judged week {p.dueWeek + 1}.</span></li>
            ))}</ul>
          </div>
        )}
      </section>

      {press.length > 0 && (
        <section className="panel p-4 sm:p-5">
          <h3 className="headline text-2xl">Press conference</h3>
          {press.map((p) => (
            <article key={p.id} className="ticket mt-3 px-4 py-3">
              <p className="text-xs font-black uppercase tracking-wide text-[var(--dim)]">{p.context}</p>
              <h4 className="headline mt-0.5 text-xl">“{p.question}”</h4>
              <div className="mt-3 flex flex-col gap-2">
                {p.answers.map((a, i) => (
                  <button key={a.label} type="button" className="btn-hard btn-ghost px-3 py-2 text-left text-sm"
                    onClick={() => act((cc) => X.answerPress(cc, p.id, i))}>
                    <strong>{a.label}</strong>
                    <span className="block text-xs font-semibold text-[var(--dim)]">{a.effect}</span>
                  </button>
                ))}
              </div>
            </article>
          ))}
        </section>
      )}

      <section className="panel p-4 sm:p-5">
        <h3 className="headline text-2xl">Training ground</h3>
        <p className="mt-1 text-sm font-semibold text-[var(--dim)]">
          Weekly focus, on top of your {c.training} intensity. Small edges, honestly labelled.
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {H.TRAINING_FOCI.map((f) => (
            <button key={f.id} type="button" aria-pressed={focus === f.id}
              className={`chip focus-chip px-4 py-2.5 text-left ${focus === f.id ? "seg-on" : ""}`}
              onClick={() => act((cc) => H.setTrainingFocus(cc, f.id))}>
              <strong className="block text-sm">{f.label}</strong>
              <span className="focus-blurb block text-xs font-semibold">{f.blurb}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="panel p-4 sm:p-5">
        <h3 className="headline text-2xl">Watch list</h3>
        <div className="mt-2 grid gap-4 sm:grid-cols-2">
          <div>
            <h4 className="text-sm font-black uppercase tracking-wide">Contract watch</h4>
            {hub.contractWatch.length ? (
              <ul>{hub.contractWatch.slice(0, 6).map((p) => (
                <PlayerLine key={p.id} career={c} p={p}
                  right={p.contract <= 0 ? "Expires now" : `${p.contract} yr left`} />
              ))}</ul>
            ) : <p className="mt-1 text-sm text-[var(--dim)]">No deals running down.</p>}
          </div>
          <div>
            <h4 className="text-sm font-black uppercase tracking-wide">Unhappy / wantaway</h4>
            {[...hub.wantaway, ...hub.unhappy].length ? (
              <ul>{[...hub.wantaway, ...hub.unhappy].slice(0, 6).map((p) => (
                <PlayerLine key={p.id} career={c} p={p}
                  right={p.wantaway ? "Wants out" : `Morale ${Math.round(p.morale)}`} />
              ))}</ul>
            ) : <p className="mt-1 text-sm text-[var(--dim)]">All quiet in the room.</p>}
          </div>
          <div>
            <h4 className="text-sm font-black uppercase tracking-wide">Rising</h4>
            {hub.rising.length ? (
              <ul>{hub.rising.map((p) => (
                <PlayerLine key={p.id} career={c} p={p}
                  right={`▲ ${Math.round(p.rating)}→${Math.round(p.potential)}`} />
              ))}</ul>
            ) : <p className="mt-1 text-sm text-[var(--dim)]">No clear risers.</p>}
          </div>
          <div>
            <h4 className="text-sm font-black uppercase tracking-wide">Injured / fading</h4>
            {[...hub.injured, ...hub.fading].length ? (
              <ul>{[...hub.injured, ...hub.fading].slice(0, 6).map((p) => (
                <PlayerLine key={p.id} career={c} p={p}
                  right={p.injured > 0 ? `Out ${p.injured} wk` : `Age ${M.ageOf(p, c.season)}`} />
              ))}</ul>
            ) : <p className="mt-1 text-sm text-[var(--dim)]">Fit and in their prime.</p>}
          </div>
        </div>
      </section>

      <section className="panel p-4 sm:p-5">
        <h3 className="headline text-2xl">The back pages</h3>
        <p className="mt-1 text-sm font-semibold text-[var(--dim)]">
          Generated from your career — results, table, contracts and rumours.
        </p>
        {news.length ? (
          <div className="mt-3 space-y-3">
            {news.slice(0, 12).map((n) => (
              <article key={n.id} className="border-l-4 border-[var(--accent)] pl-3">
                <p className="text-xs font-black uppercase tracking-wide text-[var(--dim)]">
                  {H.newsKindLabel[n.kind]} · {H.seasonWeekLabel(n)}
                  {n.reliability ? ` · ${n.reliability}` : ""}
                </p>
                <h4 className="headline text-lg leading-tight">{n.headline}</h4>
                <p className="text-sm">{n.body}</p>
              </article>
            ))}
          </div>
        ) : <p className="mt-2 text-sm text-[var(--dim)]">No stories yet — play a week.</p>}
      </section>
    </div>
  );
}
