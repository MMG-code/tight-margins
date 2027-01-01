// Tight Margins: The Long Haul — manager mode UI (phase 1).
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import * as M from "./career";
import { ClubBadge, ClubTag } from "./Badge";
import { PlayerPhoto } from "./PlayerPhoto";
import { ClubFacts, LeagueBadge } from "./Crest";
import { FixtureHeader, LiveMatchScreen } from "./MatchScene";
import { SoundToggle } from "./SoundToggle";
import { CupsTab } from "./Cups";
import { awardMany } from "./achievementStore";
import { evaluateCareer, recordCareerMetrics } from "./careerAchievements";
import { FinanceTab } from "./Finance";
import { HubTab } from "./Hub";
import { FormGraph, FormPills, MovementArrow, SeasonTimeline, type FormResult } from "./DataVisuals";
import type { Career, Formation, LeagueId, Mentality, MPlayer, Pos, Pressing, Training } from "./career";
import { TEAM_PACKS } from "./team-packs";
import { BrandLogo } from "./BrandLogo";

const POS_LABEL: Record<Pos, string> = { G: "GK", D: "DEF", M: "MID", F: "FWD" };
type Tab = "office" | "squad" | "hub" | "table" | "cups" | "transfers" | "finance" | "inbox";

export function ManagerMode(props: { onBack: () => void; autoResumeId?: number | null }) {
  const [career, setCareer] = useState<Career | null>(null);
  const [careerId, setCareerId] = useState<number | null>(null);
  const [tab, setTab] = useState<Tab>("office");
  const [notice, setNotice] = useState("");
  const [savedAt, setSavedAt] = useState("");
  const [, setTick] = useState(0);
  const queryClient = useQueryClient();
  const saveTimer = useRef<number | null>(null);
  const careerIdRef = useRef<number | null>(null);

  const careers = useQuery({
    queryKey: ["careers"],
    queryFn: () => api.listCareers({ limit: 20 }),
  });
  const save = useMutation({
    mutationFn: (args: { c: Career; id: number | null }) => api.saveCareer({
      id: args.id, managerName: args.c.managerName, club: args.c.userClub,
      season: args.c.season, state: M.serializeCareer(args.c),
    }),
    onSuccess: (r) => {
      careerIdRef.current = r.id;
      setCareerId(r.id);
      setSavedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
      queryClient.invalidateQueries({ queryKey: ["careers"] });
    },
  });
  const act = (fn: (c: Career) => string | void) => {
    if (!career) return;
    const msg = fn(career);
    if (typeof msg === "string" && msg) setNotice(msg);
    awardMany(evaluateCareer(career)); // idempotent
    try { recordCareerMetrics(career); } catch { /* metrics never block */ }
    setTick((t) => t + 1);
    // Autosave after every action so closing the game loses nothing.
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => save.mutate({ c: career, id: careerIdRef.current }), 250);
  };
  useEffect(() => () => { if (saveTimer.current) window.clearTimeout(saveTimer.current); }, []);
  const autoResumed = useRef(false);
  useEffect(() => {
    if (props.autoResumeId && !autoResumed.current) {
      autoResumed.current = true;
      api.getCareer({ id: props.autoResumeId }).then((r) => {
        if (r.state) {
          const c = M.deserializeCareer(r.state);
          setCareer(c);
          setCareerId(props.autoResumeId as number);
          careerIdRef.current = props.autoResumeId as number;
          // Touch updatedAt so the hub Continue banner follows the save just opened.
          save.mutate({ c, id: props.autoResumeId as number });
        }
      });
    }
  }, [props.autoResumeId]);

  if (!career) {
    return <CareerSetup
      saved={careers.data?.careers ?? []}
      onBack={props.onBack}
      onStart={(c) => { setCareer(c); setCareerId(null); careerIdRef.current = null; setNotice(""); save.mutate({ c, id: null }); }}
      onResume={async (id) => {
        const r = await api.getCareer({ id });
        if (r.state) {
          const c = M.deserializeCareer(r.state);
          setCareer(c);
          setCareerId(id);
          careerIdRef.current = id;
          // Touch updatedAt so the hub Continue banner follows the save just opened.
          save.mutate({ c, id });
        }
      }}
      onDelete={async (id) => { await api.deleteCareer({ id }); careers.refetch(); }}
    />;
  }

  const club = career.clubs[career.userClub];
  const league = (club?.league === "OUT" ? "CH" : club?.league ?? "PL") as LeagueId;
  const leagueName = M.LEAGUE_NAMES[league];
  const table = M.tableOf(career, league);
  const pos = table.findIndex((x) => x.name === career.userClub) + 1;
  const totalWeeks = career.fixtures[league]?.length || Math.max(career.fixtures.PL.length, career.fixtures.CH.length);
  const nextFixture = M.userFixture(career);

  return (
    <div className="rise-in">
      {!career.liveMatch && (
        <>
      <div className="masthead mt-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <ClubBadge club={career.userClub} size={46} className="drop-shadow-[2px_2px_0_rgba(0,0,0,0.5)]" />
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-widest opacity-80">
                The Long Haul · {M.seasonLabel(career.season)} · <span className="whitespace-nowrap">{leagueName}</span>
              </p>
              <h1 className="headline text-4xl sm:text-5xl">{career.userClub}</h1>
              <p className="mt-0.5 flex items-center gap-1.5 text-sm opacity-90">
                <LeagueBadge league={league} size={16} />
                <span>{career.managerName} in the dugout</span>
              </p>
              <ClubFacts club={career.userClub} />
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button type="button" className="btn-hard btn-ghost px-3 py-2 text-sm" onClick={props.onBack}>
              Exit to Tight Margins
            </button>
            <SoundToggle />
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ["League position", pos > 0 ? `${pos}${pos === 1 ? "st" : pos === 2 ? "nd" : pos === 3 ? "rd" : "th"}` : "—"],
            ["Points", `${club?.pts ?? 0} pts · P${club?.p ?? 0}`],
            ["Balance", M.money(club?.balance ?? 0)],
            ["Board", club ? `${club.expectation} · ${club.confidence}%` : "—"],
          ].map(([label, value]) => (
            <div key={label} className="stat-block">
              <p className="text-[11px] font-bold uppercase tracking-widest opacity-70">{label}</p>
              <p className="text-sm font-bold leading-tight">{value}</p>
            </div>
          ))}
        </div>
        <div className="masthead-rule mt-3" />
      </div>

      <div className="sticky top-2 z-20 mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2 shadow-[0_10px_28px_rgba(0,0,0,0.38)]">
        <p className="flex items-center justify-between gap-3 text-sm font-bold">
          <ClubTag club={career.userClub} size={16} bold />
          <span>{M.money(club?.balance ?? 0)}</span>
        </p>
        <p className="mt-0.5 flex flex-wrap justify-between gap-x-3 text-xs font-semibold text-[var(--dim)]">
          <span>Board: {club?.expectation} · {club?.confidence}%</span>
          <span>{savedAt ? `Saved ${savedAt}` : "Autosave on"}</span>
        </p>
        {notice && <p className="mt-0.5 font-semibold" role="status">{notice}</p>}
      </div>

      <nav className="tab-bar mt-4" aria-label="Manager sections">
        {(["office", "squad", "hub", "table", "cups", "transfers", "finance", "inbox"] as Tab[]).map((t) => (
          <button key={t} type="button" onClick={() => setTab(t)}
            className={`chip px-1 py-2.5 text-sm capitalize sm:text-base ${tab === t && !career.liveMatch ? "seg-on" : ""}`}
            aria-pressed={tab === t && !career.liveMatch}>
            {t === "squad" ? "Team" : t === "hub" ? "Hub" : t}{t === "inbox" && career.inbox.some((i) => i.offer) ? " •" : ""}{t === "cups" && M.userFixture(career)?.cup ? " •" : ""}
          </button>
        ))}
      </nav>
        </>
      )}

      {career.liveMatch && <LiveMatchView career={career} act={act} />}

      {career.phase === "sacked" && (
        <section className="panel mt-4 p-5">
          <h2 className="headline text-3xl">Out of work</h2>
          <p className="mt-2">The board have made their decision, or your club has dropped out of the playable leagues. Three clubs are on the phone:</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {M.jobOffers(career).map((name) => (
              <button key={name} type="button" className="btn-hard btn-navy inline-flex items-center gap-2 px-4 py-2"
                onClick={() => act((c) => { M.takeJob(c, name); return `You take charge of ${name}.`; })}>
                <ClubBadge club={name} size={18} />
                Take over {name} ({M.LEAGUE_NAMES[(career.clubs[name]?.league ?? "CH") as LeagueId]})
              </button>
            ))}
            <button type="button" className="btn-hard btn-ghost px-4 py-2"
              onClick={() => act((c) => { c.phase = "retired"; })}>
              Retire
            </button>
          </div>
        </section>
      )}
      {career.phase === "retired" && (
        <section className="panel mt-4 p-5">
          <h2 className="headline text-3xl">Career over</h2>
          <p className="mt-2">{career.seasonsPlayed} seasons in the dugout.
            {career.trophies.length ? ` Trophies: ${career.trophies.join(", ")}.` : " No major trophies — but what a ride."}</p>
          <ul className="mt-3 space-y-1">
            {career.history.map((h, i) => (
              <li key={i}>{M.seasonLabel(h.season)} — {h.club} ({M.LEAGUE_NAMES[h.league]}), finished {h.pos}{h.pos === 1 ? "st" : h.pos === 2 ? "nd" : h.pos === 3 ? "rd" : "th"} on {h.pts} pts</li>
            ))}
          </ul>
        </section>
      )}

      {tab === "office" && !career.liveMatch && (
        <section className="panel mt-4 p-4 sm:p-5">
          <h2 className="headline text-3xl">
            {career.phase === "preseason" ? "Pre-season" :
             career.phase === "january" ? "January window" :
             career.phase === "review" ? "Season review" :
             nextFixture?.cup ? nextFixture.cup : `Matchweek ${Math.min(career.week + 1, totalWeeks)}`}
          </h2>
          {nextFixture && career.phase !== "review" && (
            <div className="ticket mt-3 flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <p className="headline flex min-w-0 flex-wrap items-center gap-2 text-2xl">
                <ClubBadge club={nextFixture.home} size={28} />
                <span className="min-w-0">{nextFixture.home}</span>
                <span className="text-[var(--accent)]">v</span>
                <ClubBadge club={nextFixture.away} size={28} />
                <span className="min-w-0">{nextFixture.away}</span>
              </p>
              <p className="flex items-center gap-1.5 text-sm font-bold text-[var(--dim)]">
                {!nextFixture.cup && <LeagueBadge league={league} size={15} />}
                <span>{nextFixture.home === career.userClub ? "Home" : "Away"} · {nextFixture.cup ?? leagueName}</span>
              </p>
            </div>
          )}
          <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div>
              <h3 className="headline text-2xl">Form — {career.userClub}</h3>
              <div className="mt-2">
                <FormGraph results={formOf(career, league, career.userClub)}
                  label={`${career.userClub} form`} />
              </div>
            </div>
            <div className="min-w-0">
              <h3 className="headline text-2xl">The long haul so far</h3>
              <SeasonTimeline label="Career seasons" items={[
                ...career.history.filter((h) => h.season < career.season).map((h) => ({
                  label: M.seasonLabel(h.season),
                  note: `${h.club} · ${h.pos}${h.pos === 1 ? "st" : h.pos === 2 ? "nd" : h.pos === 3 ? "rd" : "th"}`,
                  state: "done" as const,
                })),
                {
                  label: M.seasonLabel(career.season),
                  note: career.phase === "review" ? "Season review"
                    : career.phase === "preseason" ? "Pre-season"
                    : `Matchweek ${Math.min(career.week + 1, totalWeeks)} of ${totalWeeks}`,
                  state: "now" as const,
                },
                { label: M.seasonLabel(career.season + 1), note: "Next season", state: "todo" as const },
              ]} />
            </div>
          </div>
          {career.phase !== "review" && career.phase !== "sacked" && career.phase !== "retired" && (
            <MatchdaySetup career={career} act={act} />
          )}
          {career.youthChoice && (
            <div className="mt-4">
              <h3 className="headline text-2xl">Academy intake — pick one of three</h3>
              <p className="text-sm text-[var(--dim)]">Scout reports only; names stay sealed until you choose. The two you pass on will surface at other clubs.</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                {career.youthChoice.map((pr, i) => (
                  <div key={pr.id} className="ticket p-4">
                    <p className="font-condensed text-xl font-bold">Prospect {["A", "B", "C"][i]} · {POS_LABEL[pr.pos]}</p>
                    <p className="mt-1 text-sm">Age {pr.age} · Rating {pr.ratingLo}–{pr.ratingHi}</p>
                    <p className="text-sm">Potential {"★".repeat(pr.potentialStars)}{"☆".repeat(5 - pr.potentialStars)}</p>
                    <p className="mt-1 text-sm italic">“{pr.trait}”</p>
                    <button type="button" className="btn-hard btn-sign mt-3 w-full px-3 py-2"
                      aria-label={`Sign prospect ${["A", "B", "C"][i]}`}
                      onClick={() => act((c) => M.pickYouth(c, pr.id))}>
                      Sign prospect {["A", "B", "C"][i]}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="office-actions mt-5">
            {career.phase === "review" ? (
              <button type="button" className="btn-hard btn-kickoff px-5 py-3 text-lg"
                onClick={() => act((c) => M.startNextSeason(c))}>
                Start {M.seasonLabel(career.season + 1)}
              </button>
            ) : career.phase !== "sacked" && career.phase !== "retired" && (
              <>
                {nextFixture && (
                  <button type="button" className="btn-hard btn-kickoff min-w-52 flex-1 px-5 py-3.5 text-lg"
                    onClick={() => act((c) => M.startLiveMatch(c))}>
                    Watch match — live sim
                  </button>
                )}
                <button type="button" className={`btn-hard flex-1 px-5 py-3.5 text-lg ${nextFixture ? "btn-ghost" : "btn-kickoff"}`}
                  onClick={() => act((c) => {
                    const line = M.playWeek(c);
                    return line ? `Full time: ${line}` : "Week played.";
                  })}>
                  {career.phase === "preseason" ? "Kick off the season (quick sim)" :
                   career.phase === "january" ? "Close window & quick sim" : "Quick sim matchweek"}
                </button>
                {(career.phase === "preseason" || career.phase === "january") && (
                  <button type="button" className="btn-hard btn-ghost px-4 py-3"
                    onClick={() => act((c) => M.advanceWeek(c))}>
                    Advance a week (answers on bids)
                  </button>
                )}
                {career.phase !== "january" && career.week < 20 && (
                  <button type="button" className="btn-hard btn-navy px-4 py-3"
                    onClick={() => act((c) => { M.simTo(c, 20); return "Simmed to January."; })}>
                    Sim to January
                  </button>
                )}
                <button type="button" className="btn-hard btn-ghost px-4 py-3"
                  onClick={() => act((c) => { M.simTo(c, 99); return "Season simmed."; })}>
                  Sim season
                </button>
              </>
            )}
          </div>
          {career.lastResults && (
            <div className="mt-5">
              <h3 className="headline text-2xl">Latest results</h3>
              <ul className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
                {career.lastResults.lines.map((l, i) => (
                  <li key={i} className={l.includes(career.userClub) ? "font-bold" : ""}>{l}</li>
                ))}
              </ul>
            </div>
          )}
          {career.lastMatchEvents.length > 0 && (
            <details className="mt-5">
              <summary className="headline cursor-pointer text-2xl">Your last match, minute by minute</summary>
              <ul className="mt-2 space-y-1 text-sm">
                {career.lastMatchEvents.map((e, i) => (
                  <li key={i} className={e.kind === "goal" ? "font-bold" : ""}>{e.text}</li>
                ))}
              </ul>
            </details>
          )}
          {career.news.length > 0 && (
            <div className="mt-5">
              <h3 className="headline text-2xl">Around the leagues</h3>
              <ul className="mt-2 space-y-1 text-sm">
                {career.news.map((n, i) => <li key={i}>{n}</li>)}
              </ul>
            </div>
          )}
          {career.history.length > 0 && (
            <p className="mt-5 text-sm text-[var(--dim)]">
              Career: {career.history.map((h) => `${M.seasonLabel(h.season)} ${h.club} ${h.pos}${h.pos === 1 ? "st" : h.pos === 2 ? "nd" : h.pos === 3 ? "rd" : "th"}`).join(" · ")}
              {career.trophies.length ? ` · Trophies: ${career.trophies.join(", ")}` : ""}
            </p>
          )}
        </section>
      )}

      {tab === "squad" && !career.liveMatch && <SquadTab career={career} act={act} />}
      {tab === "hub" && !career.liveMatch && <HubTab career={career} act={act} />}
      {tab === "table" && !career.liveMatch && <TableTab career={career} />}
      {tab === "cups" && !career.liveMatch && <CupsTab career={career} act={act} />}
      {tab === "transfers" && !career.liveMatch && <TransfersTab career={career} act={act} />}
      {tab === "finance" && !career.liveMatch && <FinanceTab career={career} />}
      {tab === "inbox" && !career.liveMatch && (
        <section className="panel mt-4 p-5">
          <h2 className="headline text-3xl">Inbox</h2>
          <ul className="mt-3 space-y-3">
            {career.inbox.map((item) => (
              <li key={item.id} className="ticket px-4 py-3">
                <p className="text-xs font-bold uppercase tracking-widest text-[var(--dim)]">
                  {M.seasonLabel(item.season)} · Week {item.week + 1}
                </p>
                <p className="mt-0.5">{item.text}</p>
                {item.counter && (
                  <div className="mt-2 flex gap-2">
                    <button type="button" className="btn-hard btn-sign px-3 py-1.5"
                      aria-label={`Accept counter offer for ${career.players[item.counter.playerId]?.name ?? "player"}`}
                      onClick={() => act((c) => M.acceptCounter(c, item.id))}>Accept counter</button>
                    <button type="button" className="btn-hard btn-ghost px-3 py-1.5"
                      aria-label={`Reject counter offer for ${career.players[item.counter.playerId]?.name ?? "player"}`}
                      onClick={() => act((c) => M.rejectCounter(c, item.id))}>Walk away</button>
                  </div>
                )}
                {item.offer && (
                  <div className="mt-2 flex gap-2">
                    <button type="button" className="btn-hard btn-sign px-3 py-1.5"
                      aria-label={`Accept offer for ${career.players[item.offer.playerId]?.name ?? "player"}`}
                      onClick={() => act((c) => M.acceptOffer(c, item.id))}>Accept</button>
                    <button type="button" className="btn-hard btn-ghost px-3 py-1.5"
                      aria-label={`Reject offer for ${career.players[item.offer.playerId]?.name ?? "player"}`}
                      onClick={() => act((c) => M.rejectOffer(c, item.id))}>Reject</button>
                  </div>
                )}
              </li>
            ))}
            {career.inbox.length === 0 && <li className="text-[var(--dim)]">Nothing yet.</li>}
          </ul>
        </section>
      )}
    </div>
  );
}

function EnergyBar(props: { value: number; compact?: boolean }) {
  const v = Math.round(props.value);
  const colour = v >= 82 ? "var(--profit)" : v >= 70 ? "var(--mustard)" : "var(--loss)";
  return (
    <span className={props.compact ? "flex items-center" : "inline-flex items-center gap-1.5"} title={`Energy ${v}% — ${M.conditionLabel(v)}`}>
      <span className={`inline-block h-2.5 overflow-hidden rounded-sm border border-[var(--border)] bg-[var(--surface2)] ${props.compact ? "w-full" : "w-16"}`}>
        <span className="block h-full" style={{ width: `${v}%`, background: colour }} />
      </span>
      {!props.compact && <span className="text-xs font-bold">{v}%</span>}
    </span>
  );
}

const MENTALITIES: { id: Mentality; label: string; hint: string }[] = [
  { id: "defensive", label: "Sit deep", hint: "Harder to break down, fewer chances" },
  { id: "balanced", label: "Balanced", hint: "Even approach" },
  { id: "attacking", label: "All-out attack", hint: "More chances, exposed at the back" },
];
const PRESSINGS: { id: Pressing; label: string; hint: string }[] = [
  { id: "low", label: "Low block", hint: "Saves legs" },
  { id: "normal", label: "Normal press", hint: "Standard effort" },
  { id: "high", label: "High press", hint: "Wins it high, burns energy" },
];

function TacticsChips(props: { career: Career; act: (fn: (c: Career) => string | void) => void }) {
  const { career: c, act } = props;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <p className="font-bold">Mentality</p>
        <div className="tactics-grid mt-1" role="group" aria-label="Mentality">
          {MENTALITIES.map((m) => (
            <button key={m.id} type="button" aria-pressed={c.mentality === m.id} aria-label={`${m.label} mentality`} title={m.hint}
              className={`chip px-3 py-1.5 ${c.mentality === m.id ? "seg-on" : ""}`}
              onClick={() => act((cc) => M.setTactics(cc, m.id))}>
              {m.label}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="font-bold">Pressing</p>
        <div className="tactics-grid mt-1" role="group" aria-label="Pressing">
          {PRESSINGS.map((m) => (
            <button key={m.id} type="button" aria-pressed={c.pressing === m.id} aria-label={`${m.label}`} title={m.hint}
              className={`chip px-3 py-1.5 ${c.pressing === m.id ? "seg-on" : ""}`}
              onClick={() => act((cc) => M.setTactics(cc, undefined, m.id))}>
              {m.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function MatchdaySetup(props: { career: Career; act: (fn: (c: Career) => string | void) => void }) {
  const { career: c, act } = props;
  const xi = c.xi.map((id) => c.players[id]).filter(Boolean) as MPlayer[];
  const tired = xi.filter((p) => p.fitness < 75);
  const injured = M.squadOf(c, c.userClub).filter((p) => p.injured > 0);
  const avgFit = xi.length ? Math.round(xi.reduce((s, p) => s + p.fitness, 0) / xi.length) : 100;
  return (
    <div className="ticket mt-4 p-4">
      <FixtureHeader career={c} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="headline text-2xl">Matchday plan · {c.formation}</h3>
        <p className="text-sm font-bold">
          XI energy <EnergyBar value={avgFit} />
          {tired.length > 0 && <span className="text-[var(--loss)]"> · {tired.length} tired</span>}
          {injured.length > 0 && <span className="text-[var(--loss)]"> · {injured.length} injured</span>}
        </p>
      </div>
      {tired.length > 0 && (
        <p className="mt-1 text-sm">
          Running low: {tired.map((p) => `${p.name} (${Math.round(p.fitness)}%)`).join(", ")}.
          Rotate them in the Squad tab or plan early substitutions — tired players
          make mistakes and get hurt.
        </p>
      )}
      {injured.length > 0 && (
        <p className="mt-1 text-sm text-[var(--dim)]">
          Out: {injured.map((p) => `${p.name} (${p.injured}w)`).join(", ")}.
        </p>
      )}
      <div className="mt-3">
        <TacticsChips career={c} act={act} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <p className="font-bold">Training this week</p>
        <div className="flex gap-1.5" role="group" aria-label="Training intensity">
          {(["light", "normal", "intense"] as Training[]).map((t) => (
            <button key={t} type="button" aria-pressed={c.training === t} aria-label={`${t} training`}
              title={t === "light" ? "Faster recovery, slower development"
                : t === "intense" ? "Faster development, slower recovery, more injuries" : "Standard week"}
              className={`chip px-3 py-1.5 capitalize ${c.training === t ? "seg-on" : ""}`}
              onClick={() => act((cc) => { cc.training = t; return `Training set to ${t}.`; })}>
              {t}
            </button>
          ))}
        </div>
        <p className="text-sm text-[var(--dim)]">
          Light = legs recover faster. Intense = youngsters develop faster, injury risk up.
        </p>
      </div>
    </div>
  );
}

function SwapBanner(props: {
  text: string; onCancel: () => void;
}) {
  return (
    <div className="sticky top-24 z-10 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[rgba(240,180,41,0.14)] px-4 py-2.5 shadow-[0_10px_28px_rgba(0,0,0,0.38)]" role="status">
      <p className="font-bold">{props.text}</p>
      <button type="button" className="btn-hard btn-ghost px-3 py-1.5 text-sm" onClick={props.onCancel}>
        Cancel swap
      </button>
    </div>
  );
}

function LiveMatchView(props: { career: Career; act: (fn: (c: Career) => string | void) => void }) {
  return <LiveMatchScreen career={props.career} act={props.act} />;
}

function CareerSetup(props: {
  saved: { id: number; managerName: string; club: string; season: number }[];
  onBack: () => void;
  onStart: (c: Career) => void;
  onResume: (id: number) => void;
  onDelete: (id: number) => void;
}) {
  const [season, setSeason] = useState(2000);
  const [name, setName] = useState("The Gaffer");
  const [league, setLeague] = useState<LeagueId>("PL");
  const clubs = useMemo(() => M.clubsForSeason(season), [season]);
  return (
    <div className="rise-in">
      <div className="masthead mt-4 p-4 sm:p-5">
        <p className="tm-presents"><BrandLogo variant="bar" /><span>presents</span></p>
        <h1 className="headline text-5xl">The Long Haul</h1>
        <p className="mt-1 max-w-2xl">
          Take over a club in England (Premier League to League Two), Spain,
          Germany, Italy, France, the Netherlands or Scotland, from 2000/01 onwards.
          Real players arrive at their real clubs in their real years — from
          there, their careers are yours to make or break. Up to 25 seasons.
          England's four divisions are fully linked: promotion, play-offs and
          relegation every season, Premier League down to League Two. Watch
          matches live in 15-minute phases, change tactics, make substitutions,
          and manage energy, fitness, form and morale week to week.
        </p>
        <div className="masthead-rule mt-3" />
      </div>
      {props.saved.length > 0 && (
        <section className="panel mt-4 p-5">
          <h2 className="headline text-3xl">Saved careers</h2>
          <ul className="mt-3 space-y-2">
            {props.saved.map((s) => (
              <li key={s.id} className="ticket flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <span className="font-semibold">{s.club} · {M.seasonLabel(s.season)} · {s.managerName}</span>
                <span className="flex gap-2">
                  <button type="button" className="btn-hard btn-navy px-3 py-1.5"
                    aria-label={`Resume career at ${s.club}`}
                    onClick={() => props.onResume(s.id)}>Resume</button>
                  <button type="button" className="btn-hard btn-ghost px-3 py-1.5"
                    aria-label={`Delete career at ${s.club}`}
                    onClick={() => props.onDelete(s.id)}>Delete</button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="panel mt-4 p-5">
        <h2 className="headline text-3xl">New career</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="font-bold">Manager name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40}
              className="mt-1 w-full rounded-md border-[1.5px] border-[var(--border)] bg-[var(--surface)] px-3 py-2" />
          </label>
          <label className="block">
            <span className="font-bold">Start season</span>
            <select value={season} onChange={(e) => setSeason(Number(e.target.value))}
              className="mt-1 w-full rounded-md border-[1.5px] border-[var(--border)] bg-[var(--surface)] px-3 py-2">
              {M.START_SEASONS.map((y) => (
                <option key={y} value={y}>{M.seasonLabel(y)}</option>
              ))}
            </select>
          </label>
        </div>
        <h3 className="headline mt-5 text-2xl">Select by team</h3>
        <p className="text-sm text-[var(--dim)]">
          Team packs: take over the club directly in the start season above.
        </p>
        <div className="club-pick-grid mt-2">
          {TEAM_PACKS.map((pack) => {
            const found = (Object.entries(clubs) as [LeagueId, string[]][])
              .find(([, list]) => list.includes(pack.careerClub));
            return (
              <button key={pack.id} type="button" disabled={!found}
                className="ticket club-tile flex items-center gap-2.5 px-3 py-2.5 text-left disabled:opacity-50"
                aria-label={found
                  ? `Take over ${pack.club} in ${M.seasonLabel(season)}`
                  : `${pack.club} not in a playable league in ${M.seasonLabel(season)}`}
                onClick={() => found && props.onStart(
                  M.newCareer(name.trim() || "The Gaffer", pack.careerClub, season))}>
                <LeagueBadge league={pack.id} size={32} />
                <span className="club-tile-copy">
                  <span className="club-tile-name">{pack.club}</span>
                  <span className="club-tile-meta">
                    {found ? `${M.LEAGUE_NAMES[found[0]]} · ${M.seasonLabel(season)}` : "Not playable this season"}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="League">
          {M.ALL_LEAGUES.map((l) => (
            <button key={l} type="button" aria-pressed={league === l}
              className={`chip inline-flex items-center gap-1.5 px-3 py-1.5 ${league === l ? "seg-on" : ""}`}
              onClick={() => setLeague(l)}>
              <LeagueBadge league={l} size={16} />
              {M.LEAGUE_NAMES[l]}
            </button>
          ))}
        </div>
        <h3 className="headline mt-4 text-2xl">{M.LEAGUE_NAMES[league]} · {M.seasonLabel(season)}</h3>
        <div className="club-pick-grid mt-2">
          {clubs[league].map((club) => (
            <button key={club} type="button" className="ticket club-tile flex items-center gap-2.5 px-3 py-2.5 text-left"
              aria-label={`Take over ${club} in ${M.seasonLabel(season)}`}
              onClick={() => props.onStart(M.newCareer(name.trim() || "The Gaffer", club, season))}>
              <ClubBadge club={club} size={32} />
              <span className="club-tile-copy">
                <span className="club-tile-name">{club}</span>
                <ClubFacts club={club} compact />
              </span>
            </button>
          ))}
        </div>
        <button type="button" className="btn-hard btn-ghost mt-5 px-4 py-2" onClick={props.onBack}>
          Back to Tight Margins
        </button>
      </section>
    </div>
  );
}

function PlayerRow(props: {
  p: MPlayer; season: number; badge?: string; energy?: number;
  variant?: "squad" | "market"; showClub?: string;
  swapState?: "selected" | "target" | "dim" | null;
  fit?: { label: string; cls: string };
  onTap?: () => void; tapLabel?: string;
  children?: React.ReactNode;
}) {
  const p = props.p;
  const energy = props.energy ?? p.fitness;
  const market = props.variant === "market";
  const noBadgeClub = props.showClub === "Free agent" || props.showClub === "Abroad";
  const inner = (
    <>
      <PlayerPhoto name={p.name} id={p.id} pos={p.pos} club={p.club} variant="avatar" size={36} />
      <span className={`pos-badge pos-${p.pos}`}>{POS_LABEL[p.pos]}</span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="player-name">{p.name}</span>
          {props.badge && <span className="tag tag-mustard">{props.badge}</span>}
          {props.fit && <span className={`tag ${props.fit.cls}`}>{props.fit.label}</span>}
          {p.injured > 0 && <span className="tag tag-loss">Out {p.injured}w</span>}
          {p.wantaway && <span className="tag tag-loss">Wants out</span>}
          {p.listed && !props.badge && <span className="tag tag-mustard">Listed</span>}
        </span>
        <span className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-[var(--dim)]">
          {props.showClub && (noBadgeClub
            ? <span className="font-semibold">{props.showClub}</span>
            : <ClubTag club={props.showClub} size={15} className="font-semibold" wrap />)}
          <span>Age {M.ageOf(p, props.season)}</span>
          <span>{p.nat}</span>
        </span>
        <span className="mt-1.5 flex flex-wrap gap-1">
          {market ? (
            <>
              <span className="pill"><b>Value</b> {M.money(p.value)}</span>
              {p.club !== "MARKET" && <span className="pill"><b>Wage</b> £{Math.round(p.wage)}k/wk</span>}
              {p.club !== "MARKET" && <span className="pill"><b>Deal</b> {p.contract}yr</span>}
              <span className="pill"><b>Form</b> {p.form.toFixed(1)}</span>
              {p.listReason && <span className="pill pill-note">{p.listReason}</span>}
            </>
          ) : (
            <>
              <span className="pill"><b>Form</b> {p.form.toFixed(1)}</span>
              <span className="pill"><b>Morale</b> {Math.round(p.morale)}</span>
              <span className="pill">{M.conditionLabel(energy)}</span>
              {p.club !== "MARKET" && <span className="pill">£{Math.round(p.wage)}k/wk · {p.contract}yr</span>}
              {p.seasonApps > 0 && <span className="pill">{p.seasonApps} apps · {p.seasonGoals}g · {p.seasonAssists}a</span>}
              {p.listReason && <span className="pill pill-note">{p.listReason}</span>}
            </>
          )}
        </span>
      </span>
      <span className="rating-box">
        <span className="rating-num">{Math.round(p.rating)}</span>
        <span className="rating-sub">pot {Math.round(p.potential)}</span>
        <EnergyBar value={energy} compact />
      </span>
    </>
  );
  const stateCls = props.swapState === "selected" ? "swap-selected"
    : props.swapState === "target" ? "swap-target"
    : props.swapState === "dim" ? "swap-dim" : "";
  return (
    <li className={`ticket player-card ${stateCls}`}>
      {props.onTap ? (
        <button type="button" onClick={props.onTap} aria-label={props.tapLabel ?? `Select ${p.name}`}
          aria-pressed={props.swapState === "selected"}
          className="flex w-full items-start gap-3 text-left">
          {inner}
        </button>
      ) : (
        <div className="flex items-start gap-3">{inner}</div>
      )}
      {props.children && (
        <div className="mt-2.5 flex flex-wrap justify-end gap-2 border-t-2 border-dashed border-[var(--rule)] pt-2.5">{props.children}</div>
      )}
    </li>
  );
}

const surname = (name: string) => name.split(" ").slice(-1)[0] ?? name;

/** Drag state shared by pitch dots and bench/reserve trays. Pointer
 * events cover mouse and touch; a short press without movement is a
 * tap (select), a drag onto another player swaps them. */
interface DragState {
  id: string; x: number; y: number; overId: string | null; moved: boolean;
}

function PlayerDot(props: {
  p: MPlayer; slotLabel?: string; energy: number;
  swapState?: "selected" | "target" | "dim" | null;
  dragOver?: boolean; dragging?: boolean;
  onPointerDown: (e: React.PointerEvent, id: string) => void;
  ariaLabel: string;
}) {
  const p = props.p;
  const stateCls = props.swapState === "selected" ? "swap-selected"
    : props.swapState === "target" ? "swap-target"
    : props.swapState === "dim" ? "swap-dim" : "";
  return (
    <button type="button" data-swap-id={p.id} aria-label={props.ariaLabel}
      aria-pressed={props.swapState === "selected"}
      onPointerDown={(e) => props.onPointerDown(e, p.id)}
      className={`pitch-chip flex w-full min-w-0 touch-none select-none flex-col items-center px-1 py-1.5 ${stateCls} ${props.dragOver ? "swap-selected" : ""} ${props.dragging ? "opacity-40" : ""}`}>
      <span className="flex items-center gap-1">
        <span className={`pos-badge pos-${p.pos}`} style={{ minWidth: "2rem", fontSize: "0.7rem", padding: "0.05rem 0.2rem" }}>
          {props.slotLabel ?? POS_LABEL[p.pos]}
        </span>
        <span className="font-condensed text-lg font-bold leading-none">{Math.round(p.rating)}</span>
      </span>
      <span className="mt-0.5 w-full truncate text-center text-xs font-bold leading-tight">
        {surname(p.name)}
      </span>
      <span className="mt-1 block h-1.5 w-full overflow-hidden rounded-sm border border-[var(--border)] bg-[var(--surface2)]">
        <span className="block h-full" style={{
          width: `${Math.round(props.energy)}%`,
          background: props.energy >= 82 ? "var(--profit)" : props.energy >= 70 ? "var(--mustard)" : "var(--loss)",
        }} />
      </span>
      <span className="text-[10px] font-bold text-[var(--dim)]">{Math.round(props.energy)}% energy</span>
    </button>
  );
}

function SquadTab(props: { career: Career; act: (fn: (c: Career) => string | void) => void }) {
  const { career: c, act } = props;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const squad = M.squadOf(c, c.userClub);
  const xi = c.xi.map((id) => c.players[id]).filter(Boolean) as MPlayer[];
  const subs = c.subs.map((id) => c.players[id]).filter(Boolean) as MPlayer[];
  const reserves = squad.filter((p) => !c.xi.includes(p.id) && !c.subs.includes(p.id))
    .sort((a, b) => b.rating - a.rating);
  const onLoan = Object.values(c.players).filter((p) => p.loanFrom === c.userClub && p.loanTo);
  const slots = M.formationSlots(c.formation);
  const selected = selectedId ? c.players[selectedId] : undefined;
  const groupOf = (id: string) => c.xi.includes(id) ? "xi" : c.subs.includes(id) ? "subs" : "reserves";
  const eligible = (a: MPlayer, b: MPlayer) =>
    !(a.injured > 0 && groupOf(b.id) === "xi") && !(b.injured > 0 && groupOf(a.id) === "xi");
  const doSwap = (aId: string, bId: string) => {
    act((cc) => M.swapSquadPlayers(cc, aId, bId));
    setSelectedId(null);
  };
  const tap = (p: MPlayer) => {
    if (!selectedId) { setSelectedId(p.id); return; }
    if (selectedId === p.id) { setSelectedId(null); return; }
    if (!selected || !eligible(selected, p)) { setSelectedId(p.id); return; }
    doSwap(selectedId, p.id);
  };
  const rowState = (p: MPlayer) =>
    !selectedId ? null
    : p.id === selectedId ? "selected" as const
    : selected && eligible(selected, p) ? "target" as const
    : "dim" as const;
  const fitFor = (p: MPlayer) => {
    if (!selected || p.id === selectedId) return undefined;
    const bIdx = c.xi.indexOf(p.id);
    const aIdx = c.xi.indexOf(selected.id);
    if (bIdx >= 0) return selected.pos === slots[bIdx]
      ? { label: "Natural fit", cls: "fit-good" }
      : { label: `Out of position at ${POS_LABEL[slots[bIdx] as Pos]}`, cls: "fit-bad" };
    if (aIdx >= 0) return p.pos === slots[aIdx]
      ? { label: "Natural fit", cls: "fit-good" }
      : { label: `Out of position at ${POS_LABEL[slots[aIdx] as Pos]}`, cls: "fit-bad" };
    return p.pos === selected.pos
      ? { label: "Like for like", cls: "fit-good" }
      : { label: "Different position", cls: "fit-ok" };
  };
  // Drag & drop (mouse + touch via pointer events).
  const onDotPointerDown = (e: React.PointerEvent, id: string) => {
    e.preventDefault();
    const start: DragState = { id, x: e.clientX, y: e.clientY, overId: null, moved: false };
    dragRef.current = start;
    setDrag(start);
    const move = (ev: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const moved = d.moved || Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > 8;
      let overId: string | null = null;
      if (moved) {
        const el = document.elementFromPoint(ev.clientX, ev.clientY)
          ?.closest("[data-swap-id]") as HTMLElement | null;
        overId = el?.dataset.swapId ?? null;
        if (overId === d.id) overId = null;
      }
      if (moved) {
        const edge = 72;
        if (ev.clientY < edge) window.scrollBy(0, -14);
        else if (ev.clientY > window.innerHeight - edge) window.scrollBy(0, 14);
      }
      const next = { ...d, x: ev.clientX, y: ev.clientY, overId, moved };
      dragRef.current = next;
      setDrag(next);
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      const d = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      if (!d) return;
      if (!d.moved) {
        const p = c.players[d.id];
        if (p) tap(p);
        return;
      }
      const el = document.elementFromPoint(ev.clientX, ev.clientY)
        ?.closest("[data-swap-id]") as HTMLElement | null;
      const targetId = el?.dataset.swapId;
      if (targetId && targetId !== d.id) {
        const a = c.players[d.id], b = c.players[targetId];
        if (a && b && eligible(a, b)) doSwap(d.id, targetId);
        else if (a && b) act(() => `${(a.injured > 0 ? a : b).name} is injured and can't start.`);
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  const dragPlayer = drag ? c.players[drag.id] : undefined;
  const pitchRows: Pos[] = ["F", "M", "D", "G"];
  const renewBtn = (p: MPlayer) => (
    <button type="button" className="btn-hard btn-ghost px-2.5 py-1 text-sm"
      aria-label={`Renew contract of ${p.name}`}
      onClick={() => act((cc) => M.renewContract(cc, p.id,
        Math.round(M.wageDemand(p, (cc.clubs[cc.userClub]?.league ?? "PL") as LeagueId, cc.season) * 1.1), 4))}>
      Renew
    </button>
  );
  const tray = (title: string, players: MPlayer[], empty: string) => (
    <div className="mt-4">
      <h3 className="headline text-2xl">{title}</h3>
      {players.length === 0
        ? <p className="mt-1 text-sm text-[var(--dim)]">{empty}</p>
        : (
          <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
            {players.map((p) => (
              <PlayerDot key={p.id} p={p} energy={p.fitness}
                swapState={rowState(p)} dragOver={drag?.overId === p.id}
                dragging={drag?.id === p.id && drag.moved}
                onPointerDown={onDotPointerDown}
                ariaLabel={`${p.name}, ${POS_LABEL[p.pos]}, rated ${Math.round(p.rating)}, ${Math.round(p.fitness)}% energy. Drag onto another player to swap, or tap to select.`} />
            ))}
          </div>
        )}
    </div>
  );
  return (
    <section className="panel mt-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="headline text-3xl">Team management</h2>
        <button type="button" className="btn-hard btn-navy px-3 py-1.5"
          onClick={() => { setSelectedId(null); act((cc) => { M.autoPick(cc); return "Assistant manager picks the best XI and six subs."; }); }}>
          Auto-pick XI
        </button>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="Formation">
        <span className="mr-1 font-bold">Formation</span>
        {M.FORMATIONS.map((f) => (
          <button key={f} type="button" aria-pressed={c.formation === f}
            className={`chip px-3 py-1.5 ${c.formation === f ? "seg-on" : ""}`}
            onClick={() => { setSelectedId(null); act((cc) => { cc.formation = f as Formation; M.autoPick(cc); return `Formation ${f}, best XI picked.`; }); }}>
            {f}
          </button>
        ))}
      </div>
      <p className="mt-2 text-sm text-[var(--dim)]">
        Drag a player dot onto another to swap them — pitch, bench and reserves.
        Or tap one player, then tap who he swaps with.
      </p>
      {selected && (
        <SwapBanner
          text={`Swapping ${selected.name} (${POS_LABEL[selected.pos]}, ${Math.round(selected.rating)}, ${Math.round(selected.fitness)}% energy) — drag or tap his replacement.`}
          onCancel={() => setSelectedId(null)} />
      )}

      <div className="pitch-panel mt-4 px-3 py-4 sm:px-6" aria-label={`Starting XI pitch, ${c.formation}`}>
        <div className="relative z-[1] space-y-3">
          {pitchRows.map((pos) => (
            <div key={pos} className="flex justify-center gap-2 sm:gap-3">
              {xi.map((p, i) => slots[i] === pos ? (
                <div key={`${p.id}-${i}`} className="w-full max-w-28 flex-1">
                  <PlayerDot p={p} slotLabel={POS_LABEL[pos]} energy={p.fitness}
                    swapState={rowState(p)} dragOver={drag?.overId === p.id}
                    dragging={drag?.id === p.id && drag.moved}
                    onPointerDown={onDotPointerDown}
                    ariaLabel={`${p.name}, starting at ${POS_LABEL[pos]}, rated ${Math.round(p.rating)}, ${Math.round(p.fitness)}% energy. Drag onto another player to swap, or tap to select.`} />
                </div>
              ) : null)}
            </div>
          ))}
        </div>
      </div>

      {tray(`Subs bench (${subs.length}/6)`, subs, "Bench empty.")}
      {tray("Reserves", reserves, "No reserves.")}

      {drag?.moved && dragPlayer && createPortal(
        <div className="pointer-events-none fixed z-[9999] rounded-full border border-[var(--border)] bg-[var(--mustard)] px-3 py-1.5 font-bold text-[var(--on-gold)] shadow-[0_10px_28px_rgba(0,0,0,0.38)]"
          style={{ left: drag.x, top: drag.y, transform: "translate(-50%, -50%)" }} aria-hidden="true">
          {surname(dragPlayer.name)} · {Math.round(dragPlayer.rating)}
        </div>,
        document.body,
      )}

      <h3 className="headline mt-6 text-2xl">Squad detail</h3>
      <p className="text-sm text-[var(--dim)]">Contracts, loans and transfer listing. Tap a row to swap.</p>
      <ul className="mt-2 space-y-1.5">
        {[...xi, ...subs, ...reserves].map((p) => (
          <PlayerRow key={p.id} p={p} season={c.season}
            badge={groupOf(p.id) === "xi" ? "XI" : groupOf(p.id) === "subs" ? "Bench" : "Reserve"}
            swapState={rowState(p)} fit={fitFor(p)}
            onTap={() => tap(p)}
            tapLabel={selected && selected.id !== p.id
              ? `Swap ${selected.name} with ${p.name}`
              : `Select ${p.name} to swap`}>
            {groupOf(p.id) === "reserves" && (
              <>
                <button type="button" className="btn-hard btn-ghost px-2.5 py-1 text-sm"
                  aria-label={`Loan out ${p.name}`}
                  onClick={() => act((cc) => M.loanOut(cc, p.id))}>Loan</button>
                <button type="button" className="btn-hard btn-ghost px-2.5 py-1 text-sm"
                  aria-label={`Transfer list ${p.name}`}
                  onClick={() => act((cc) => M.listPlayer(cc, p.id))}>List</button>
              </>
            )}
            {renewBtn(p)}
          </PlayerRow>
        ))}
      </ul>
      {onLoan.length > 0 && (
        <>
          <h3 className="headline mt-5 text-2xl">Out on loan ({onLoan.length}/3)</h3>
          <ul className="mt-2 space-y-1.5">
            {onLoan.map((p) => (
              <PlayerRow key={p.id} p={p} season={c.season} badge={p.loanTo}>
                <button type="button" className="btn-hard btn-ghost px-2.5 py-1 text-sm"
                  aria-label={`Recall ${p.name}`} onClick={() => act((cc) => M.recallLoan(cc, p.id))}>Recall</button>
              </PlayerRow>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** League results for one club, oldest first, from played fixtures. */
function formOf(c: Career, league: LeagueId, club: string): FormResult[] {
  const out: FormResult[] = [];
  for (const round of c.fixtures[league] ?? [])
    for (const f of round) {
      if (f.hg == null || f.ag == null) continue;
      if (f.home === club) out.push(f.hg > f.ag ? "W" : f.hg < f.ag ? "L" : "D");
      else if (f.away === club) out.push(f.ag > f.hg ? "W" : f.ag < f.hg ? "L" : "D");
    }
  return out;
}

/** Places gained since the previous completed round, recomputed
 *  from fixtures (same tiebreaks as the table). Null before round
 *  two — no movement is shown rather than invented. */
function movementOf(c: Career, league: LeagueId): Map<string, number> {
  const rounds = c.fixtures[league] ?? [];
  let last = -1;
  rounds.forEach((round, i) => { if (round.some((f) => f.hg != null)) last = i; });
  const out = new Map<string, number>();
  if (last < 1) return out;
  const tally = new Map<string, { pts: number; gd: number; gf: number }>();
  const row = (name: string) => {
    let r = tally.get(name);
    if (!r) { r = { pts: 0, gd: 0, gf: 0 }; tally.set(name, r); }
    return r;
  };
  for (const club of M.tableOf(c, league)) row(club.name);
  rounds.slice(0, last).forEach((round) => round.forEach((f) => {
    if (f.hg == null || f.ag == null) return;
    const h = row(f.home); const a = row(f.away);
    h.gf += f.hg; h.gd += f.hg - f.ag; a.gf += f.ag; a.gd += f.ag - f.hg;
    if (f.hg > f.ag) h.pts += 3; else if (f.hg < f.ag) a.pts += 3;
    else { h.pts++; a.pts++; }
  }));
  const prev = [...tally.entries()]
    .sort((x, y) => y[1].pts - x[1].pts || y[1].gd - x[1].gd || y[1].gf - x[1].gf || x[0].localeCompare(y[0]))
    .map(([name]) => name);
  M.tableOf(c, league).forEach((club, i) => {
    const p = prev.indexOf(club.name);
    if (p >= 0) out.set(club.name, p - i);
  });
  return out;
}

function TableTab(props: { career: Career }) {
  const c = props.career;
  const [league, setLeague] = useState<LeagueId>(
    c.clubs[c.userClub]?.league === "CH" ? "CH" : "PL");
  const rows = M.tableOf(c, league);
  const movement = movementOf(c, league);
  return (
    <section className="panel mt-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="headline flex items-center gap-2 text-3xl"><LeagueBadge league={league} size={28} />League table</h2>
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {M.ALL_LEAGUES.filter((l) => c.fixtures[l]?.length).map((l) => (
            <button key={l} type="button" aria-pressed={league === l}
              className={`chip inline-flex shrink-0 items-center gap-1.5 px-3 py-1.5 text-sm ${league === l ? "seg-on" : ""}`}
              onClick={() => setLeague(l)}>
              <LeagueBadge league={l} size={15} />
              {M.LEAGUE_NAMES[l]}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b-2 border-[var(--border)] text-left">
              <th className="py-1 pr-2">#</th><th className="py-1 pr-2">Club</th>
              <th className="py-1 pr-2 text-right">P</th>
              <th className="hidden py-1 pr-2 text-right sm:table-cell">W</th>
              <th className="hidden py-1 pr-2 text-right sm:table-cell">D</th>
              <th className="hidden py-1 pr-2 text-right sm:table-cell">L</th>
              <th className="py-1 pr-2 text-right">GD</th><th className="py-1 pr-2 text-right">Pts</th>
              <th className="py-1 text-left">Form</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((club, i) => {
              const rules = M.PROMOTION[league];
              const zone = !rules ? ""
                : i < Math.max(rules.auto, league === "PL" ? 1 : 0) ? "zone-up"
                : rules.playoffFrom && i >= rules.playoffFrom - 1 && i < rules.playoffFrom + 3 ? "zone-po"
                : i >= rows.length - rules.down ? "zone-down" : "";
              return (
              <tr key={club.name}
                className={`border-b border-[var(--rule)] ${zone} ${club.name === c.userClub ? "font-bold shadow-[inset_4px_0_0_var(--accent)]" : ""}`}>
                <td className="whitespace-nowrap py-1.5 pr-2">{i + 1}{" "}
                  <MovementArrow delta={movement.get(club.name) ?? null} club={club.name} /></td>
                <td className="py-1.5 pr-2"><ClubTag club={club.name} size={17} bold={club.name === c.userClub} wrap /></td>
                <td className="py-1.5 pr-2 text-right">{club.p}</td>
                <td className="hidden py-1.5 pr-2 text-right sm:table-cell">{club.w}</td>
                <td className="hidden py-1.5 pr-2 text-right sm:table-cell">{club.d}</td>
                <td className="hidden py-1.5 pr-2 text-right sm:table-cell">{club.l}</td>
                <td className="py-1.5 pr-2 text-right">{club.gf - club.ga}</td>
                <td className="py-1.5 pr-2 text-right font-bold">{club.pts}</td>
                <td className="whitespace-nowrap py-1.5">
                  <FormPills results={formOf(c, league, club.name)} club={club.name} /></td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-[var(--dim)]">
        ▲▼ places moved since last round · Form is the last five, oldest first, latest ringed.{" "}
        {league === "PL" ? "Green: champions. Red: bottom three relegated to the Championship."
          : league === "CH" ? "Green: top two promoted to the Premier League. Yellow: 3rd–6th play-offs for the third spot. Red: bottom three relegated to League One."
          : league === "L1" ? "Green: top two promoted to the Championship. Yellow: 3rd–6th play-offs. Red: bottom four relegated to League Two."
          : league === "L2" ? "Green: top three promoted to League One. Yellow: 4th–7th play-offs for the fourth spot. Red: bottom two relegated out of the league."
          : "Bottom two drop out of the simulated league and are replaced by next season's real entrants."}
      </p>
    </section>
  );
}

function TransfersTab(props: { career: Career; act: (fn: (c: Career) => string | void) => void }) {
  const { career: c, act } = props;
  const [query, setQuery] = useState("");
  const [posFilter, setPosFilter] = useState<"ALL" | Pos>("ALL");
  const [listedOnly, setListedOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [fee, setFee] = useState("");
  const [wage, setWage] = useState("");
  const [years, setYears] = useState("4");
  const windowOpen = c.phase === "preseason" || c.phase === "january";
  const selected = selectedId ? c.players[selectedId] : undefined;
  const market = useMemo(() => {
    const q = query.trim().toLowerCase();
    return M.marketPlayers(c)
      .filter((p) => (posFilter === "ALL" || p.pos === posFilter)
        && (!listedOnly || p.listed)
        && (!q || p.name.toLowerCase().includes(q) || (p.marketClub ?? p.club).toLowerCase().includes(q)))
      .sort((a, b) => Number(b.listed ?? false) - Number(a.listed ?? false) || b.rating - a.rating)
      .slice(0, 40);
  }, [c, query, posFilter, listedOnly]);
  const frees = M.freeAgents(c).sort((a, b) => b.rating - a.rating).slice(0, 20);
  const panelRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (selectedId) panelRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [selectedId]);
  const select = (p: MPlayer) => {
    setSelectedId(p.id);
    setFee(String(Math.round(p.value * 1.05 * 10) / 10));
    setWage(String(Math.round(M.wageDemand(p, (c.clubs[c.userClub]?.league ?? "PL") as LeagueId, c.season))));
    setYears("4");
  };
  const bidPanel = selected && (
    <div ref={panelRef} className="ticket mt-3 p-4">
      <h3 className="headline text-2xl">
        {selected.marketClub === "Free agent" ? "Contract offer" : "Bid"} — {selected.name}
      </h3>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[13px] font-semibold text-[var(--dim)]">
        {(() => {
          const cl = selected.club === "MARKET" ? (selected.marketClub ?? "Abroad") : selected.club;
          return cl === "Free agent" || cl === "Abroad" ? <span>{cl}</span> : <ClubTag club={cl} size={16} />;
        })()}
        <span className="pill"><b>Valued</b> {M.money(selected.value)}</span>
        <span className="pill"><b>Wage now</b> £{Math.round(selected.wage)}k/wk</span>
        <span className="pill"><b>Deal</b> {selected.contract}yr</span>
        {selected.listReason && <span className="pill pill-note">Listed: {selected.listReason}</span>}
      </div>
      {selected.marketClub !== "Free agent" && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Quick fee">
          <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--dim)]">Offer</span>
          {([["Low", 0.9], ["Fair", 1.05], ["Strong", 1.25]] as const).map(([label, mult]) => (
            <button key={label} type="button" className="chip px-2.5 py-1 text-sm"
              onClick={() => setFee(String(Math.round(selected.value * mult * 10) / 10))}>
              {label} · {M.money(Math.round(selected.value * mult * 10) / 10)}
            </button>
          ))}
        </div>
      )}
      <div className="mt-3 grid grid-cols-3 gap-2">
        <label className="block">
          <span className="text-sm font-bold">Fee £m</span>
          <input value={fee} onChange={(e) => setFee(e.target.value)} inputMode="decimal"
            disabled={selected.marketClub === "Free agent"}
            aria-label="Bid fee in millions"
            className="mt-1 w-full rounded-md border-[1.5px] border-[var(--border)] bg-[var(--surface)] px-3 py-2 disabled:opacity-40" />
        </label>
        <label className="block">
          <span className="text-sm font-bold">Wage £k/wk</span>
          <input value={wage} onChange={(e) => setWage(e.target.value)} inputMode="decimal"
            aria-label="Wage offer in thousands per week"
            className="mt-1 w-full rounded-md border-[1.5px] border-[var(--border)] bg-[var(--surface)] px-3 py-2" />
        </label>
        <label className="block">
          <span className="text-sm font-bold">Years</span>
          <input value={years} onChange={(e) => setYears(e.target.value)} inputMode="numeric"
            aria-label="Contract length in years"
            className="mt-1 w-full rounded-md border-[1.5px] border-[var(--border)] bg-[var(--surface)] px-3 py-2" />
        </label>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={!windowOpen}
          className="btn-hard btn-sign px-4 py-2 disabled:opacity-40"
          aria-label={`Lodge bid for ${selected.name}`}
          onClick={() => act((cc) => {
            const f = Number(fee), w = Number(wage), y = Number(years);
            if (![f, w, y].every((n) => Number.isFinite(n) && n > 0)) return "Fill in fee, wage and years with sensible numbers.";
            return M.placeBid(cc, selected.id, f, w, Math.round(y));
          })}>
          Lodge bid — answer next week
        </button>
        <button type="button" className="btn-hard btn-ghost px-4 py-2"
          onClick={() => act((c2) => M.advanceWeek(c2))}>
          Advance a week
        </button>
      </div>
    </div>
  );
  return (
    <section className="panel mt-4 p-5">
      <h2 className="headline text-3xl">Transfer market</h2>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Balance {M.money(c.clubs[c.userClub]?.balance ?? 0)}.
        {windowOpen ? " The window is open. Bids are answered a week later — clubs may counter, players agree wages and contract length, and can still refuse."
          : " Window shut until January / pre-season. Scout now, sign then."}
      </p>
      {c.pendingBids.length > 0 && (
        <div className="ticket mt-3 px-4 py-3">
          <h3 className="font-bold">Live bids awaiting answers</h3>
          <ul className="mt-1 text-sm">
            {c.pendingBids.map((b) => (
              <li key={b.id}>
                {c.players[b.playerId]?.name ?? "Player"} — {b.kind === "renew" ? "renewal" : b.kind === "free" ? "free-agent offer" : M.money(b.fee)},
                £{Math.round(b.wage)}k/week, {b.years} years
              </li>
            ))}
          </ul>
        </div>
      )}
      {bidPanel}
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <label className="block">
          <span className="sr-only">Search players or clubs</span>
          <input value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name or club…"
            className="w-full rounded-md border-[1.5px] border-[var(--border)] bg-[var(--surface)] px-3 py-2" />
        </label>
        <div className="flex flex-wrap gap-1.5 sm:col-span-2" role="group" aria-label="Filters">
          {([["ALL", "All"], ["G", "GK"], ["D", "DEF"], ["M", "MID"], ["F", "FWD"]] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={posFilter === id}
              className={`chip min-w-11 px-3 py-1.5 text-sm ${posFilter === id ? "seg-on" : ""}`}
              onClick={() => setPosFilter(id as "ALL" | Pos)}>
              {label}
            </button>
          ))}
          <button type="button" aria-pressed={listedOnly}
            className={`chip px-3 py-1.5 text-sm ${listedOnly ? "seg-on" : ""}`}
            onClick={() => setListedOnly(!listedOnly)}>
            Listed only
          </button>
        </div>
      </div>
      <ul className="mt-3 space-y-2">
        {market.map((p) => (
          <PlayerRow key={p.id} p={p} season={c.season} variant="market"
            showClub={p.club === "MARKET" ? (p.marketClub ?? "Abroad") : p.club}
            badge={p.listed ? "Listed" : undefined}>
            <button type="button" className="btn-hard btn-sign px-3 py-1.5 text-sm"
              aria-label={`Negotiate for ${p.name}`} onClick={() => select(p)}>
              Negotiate
            </button>
          </PlayerRow>
        ))}
        {market.length === 0 && <li className="text-[var(--dim)]">No players match that search.</li>}
      </ul>
      <h3 className="headline mt-6 text-2xl">Free agents</h3>
      <p className="text-sm text-[var(--dim)]">Out of contract — no fee, just wages and a deal length. Offers still take a week.</p>
      <ul className="mt-2 space-y-2">
        {frees.map((p) => (
          <PlayerRow key={p.id} p={p} season={c.season} variant="market" showClub="Free agent">
            <button type="button" className="btn-hard btn-navy px-3 py-1.5 text-sm"
              aria-label={`Offer contract to ${p.name}`} onClick={() => select(p)}>
              Offer deal
            </button>
          </PlayerRow>
        ))}
        {frees.length === 0 && <li className="text-[var(--dim)]">No free agents worth having right now — contracts expire each summer.</li>}
      </ul>
    </section>
  );
}
