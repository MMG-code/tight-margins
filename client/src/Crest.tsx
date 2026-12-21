// ClubCrest and LeagueBadge. Real artwork for the top four leagues,
// generated shield or a colour disc for everyone else.
import { clubMeta, leagueFile, shortCity } from "./crests";
import { LEAGUE_NAME, LEAGUE_TONES } from "./lib";

export { ClubBadge as ClubCrest } from "./Badge";

export function LeagueBadge(props: { league: string; size?: number; className?: string }) {
  const size = props.size ?? 18;
  const src = leagueFile(props.league);
  const name = LEAGUE_NAME[props.league] ?? props.league;
  if (!src) {
    const tone = LEAGUE_TONES[props.league] ?? "#3d7cff";
    const letter = name.replace(/[^A-Za-z]/g, "").slice(0, 1) || "•";
    return (
      <span className={`league-fallback shrink-0 ${props.className ?? ""}`} style={{ width: size, height: size, background: tone }} aria-hidden title={name}>
        {letter}
      </span>
    );
  }
  return (
    <span className={`league-badge-slot shrink-0 ${props.className ?? ""}`} style={{ width: Math.round(size * 1.7), height: size }} title={name}>
      <img src={src} alt="" draggable={false} className="league-badge" />
    </span>
  );
}

/** Stadium, city, nickname, founded year and a honour or top-flight span. */
export function ClubFacts(props: { club: string; compact?: boolean }) {
  const m = clubMeta(props.club);
  if (!m) return null;
  const city = shortCity(m.city);
  if (props.compact) {
    const bit = city || m.nickname;
    return bit ? <span className="club-facts compact">{bit}</span> : null;
  }
  const place = [m.stadium, city].filter(Boolean).join(", ");
  const bits = [m.nickname, place, m.founded ? `Est. ${m.founded}` : ""].filter(Boolean);
  const extra = m.honours || m.span;
  if (!bits.length && !extra) return null;
  return (
    <p className="club-facts">
      {bits.join(" · ")}
      {extra ? <span className="club-facts-more">{extra}</span> : null}
    </p>
  );
}
