import { useEffect, useMemo, useState } from "react";
import { ALL_LEAGUES, CLUB_LEAGUES, TEAM_PACKS, CORE_LEAGUES, EXTRA_LEAGUES, LEAGUE_LABEL, extraReady, loadExtraLeagues, type League } from "./game";
import { LeagueBadge } from "./Crest";
import { MIN_DEPTH, poolDepth, usesExtraLeagues, type Pos } from "./draftcup";
import { LeagueBanner } from "./LeagueImagery";

const POS_NAME: Record<Pos, string> = { G: "goalkeepers", D: "defenders", M: "midfielders", F: "forwards" };
export const sameLeagues = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));

export type LeagueStatus = "ready" | "loading" | "failed";

/** Loads the extra league file as soon as one of its leagues is switched on.
 *  On a network failure it drops back to the big five and says so. */
export function useLeagueData(leagues: string[], setLeagues: (l: string[]) => void): { status: LeagueStatus; failed: boolean; clearFailed: () => void } {
  const needs = usesExtraLeagues(leagues);
  const [ready, setReady] = useState(extraReady());
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!needs || ready) return;
    let live = true;
    loadExtraLeagues().then(() => { if (live) setReady(true); }).catch(() => {
      if (!live) return;
      setFailed(true);
      setLeagues([...CORE_LEAGUES]);
    });
    return () => { live = false; };
  }, [needs, ready, setLeagues]);
  const status: LeagueStatus = !needs || ready ? "ready" : "loading";
  return { status, failed, clearFailed: () => setFailed(false) };
}

/** Pool depth for the chosen eras and leagues, with a plain warning when thin. */
export function useLeaguePool(eras: string[], leagues: string[], status: LeagueStatus, oppEras?: string[]) {
  return useMemo(() => {
    if (status !== "ready") return { total: 0, ok: false, warning: null as string | null, counting: true };
    const d = poolDepth(eras, leagues);
    let warning: string | null = null;
    if (d.thin.length) {
      warning = `Too few ${d.thin.map((p) => POS_NAME[p]).join(" and ")} (${d.thin.map((p) => d.byPos[p]).join(", ")}). Add a league or an era. Each spot needs ${MIN_DEPTH}.`;
    } else if (oppEras) {
      const o = poolDepth(oppEras, leagues);
      if (o.thin.length) warning = `The opponent era is too thin in these leagues. Pick another opponent era.`;
    }
    return { total: d.total, ok: !warning, warning, counting: false };
  }, [eras, leagues, status, oppEras]);
}

export function LeaguePicker(props: {
  leagues: string[]; onChange: (l: string[]) => void; status: LeagueStatus; failed: boolean; total: number; warning: string | null;
}) {
  const { leagues } = props;
  // Imagery follows the last league touched (lazy: only that image loads).
  const [focused, setFocused] = useState<string>(leagues[0] ?? "PL");
  const toggle = (l: League) => {
    setFocused(l);
    const on = leagues.includes(l);
    if (on && leagues.length <= 1) return; // at least one stays on
    props.onChange(on ? leagues.filter((x) => x !== l) : ALL_LEAGUES.filter((x) => x === l || leagues.includes(x)));
  };
  const chip = (l: League) => (
    <button key={l} type="button" className="chip dc-chip gap-1" aria-pressed={leagues.includes(l)} onClick={() => toggle(l)}
      aria-label={`${LEAGUE_LABEL[l]}, ${leagues.includes(l) ? "included" : "left out"}`}>
      <LeagueBadge league={l} size={16} />{leagues.includes(l) ? "\u2713 " : ""}{LEAGUE_LABEL[l]}
    </button>
  );
  return (
    <div>
      <LeagueBanner league={focused} />
      <p className="dc-cap" style={{ margin: "0 0 6px" }}>Team packs · select by team</p>
      <div className="dc-grid2">{TEAM_PACKS.map((pack) => chip(pack.id))}</div>
      <p className="dc-cap" style={{ margin: "10px 0 6px" }}>Big five</p>
      <div className="dc-grid2">{CORE_LEAGUES.map(chip)}</div>
      <p className="dc-cap" style={{ margin: "10px 0 6px" }}>More leagues · England lower divisions + Europe</p>
      <div className="dc-grid2">{EXTRA_LEAGUES.filter((l) => !CLUB_LEAGUES.includes(l)).map(chip)}</div>
      <div className="dc-row" style={{ marginTop: 8 }}>
        <button type="button" className="chip dc-chip" onClick={() => props.onChange([...CORE_LEAGUES])}>Big five only</button>
        <button type="button" className="chip dc-chip" onClick={() => props.onChange([...ALL_LEAGUES])}>All {ALL_LEAGUES.length}</button>
      </div>
      <div className={`dc-note${props.warning ? " warn" : ""}`} role={props.warning ? "alert" : undefined} aria-live="polite">
        {props.failed
          ? "Could not load the extra leagues. Check your connection. Back to the big five."
          : props.status === "loading"
            ? "Loading the extra leagues, about 2 MB..."
            : props.warning
              ? props.warning
              : `${props.total.toLocaleString("en-GB")} cards in the pool for these eras and leagues.${usesExtraLeagues(leagues) ? " Extra league stars rate lower than big five stars." : ""}`}
      </div>
    </div>
  );
}
