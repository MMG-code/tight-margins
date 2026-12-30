import manifest from "./data/league-imagery.json";

/**
 * Real stadium imagery per league (Wikimedia Commons, see docs/IMAGERY.md).
 * Lazy by design: only the league passed in is rendered, so only that one
 * image is fetched (loading="lazy", and the service worker runtime-caches
 * fetched images only — nothing here is precached). Attribution is surfaced
 * with every render; LeagueCredits gives the full list for credits/Data Lab.
 */
export interface LeagueImage {
  league: string;
  leagueName: string;
  subject: string;
  file: string;
  licence: string;
  licenceUrl: string | null;
  author: string;
  attribution: string;
  sourcePage: string;
}

export const LEAGUE_IMAGES: LeagueImage[] = manifest.images as LeagueImage[];

export function leagueImage(league: string): LeagueImage | undefined {
  return LEAGUE_IMAGES.find((i) => i.league === league);
}

/** Banner for one selected/visible league. Renders nothing for leagues
 *  without imagery yet (e.g. lower divisions, Polish pack). */
export function LeagueBanner({ league }: { league: string }) {
  const img = leagueImage(league);
  if (!img) return null;
  return (
    <figure className="league-banner" style={{ margin: "0 0 10px" }}>
      <img
        src={`${import.meta.env.BASE_URL}${img.file}`}
        alt={`${img.subject} — ${img.leagueName}`}
        width={960}
        height={540}
        loading="lazy"
        decoding="async"
        style={{ width: "100%", height: "auto", display: "block", borderRadius: 12, aspectRatio: "16 / 9", objectFit: "cover" }}
      />
      <figcaption style={{ fontSize: 11, opacity: 0.75, marginTop: 4 }}>
        {img.subject} ·{" "}
        <a className="league-banner-credit" href={img.sourcePage} target="_blank" rel="noreferrer">{img.attribution}</a>
      </figcaption>
    </figure>
  );
}

/** Full attribution list for in-game credits / Data Lab. */
export function LeagueCredits() {
  return (
    <ul style={{ fontSize: 12, lineHeight: 1.6, paddingLeft: 18, margin: 0 }}>
      {LEAGUE_IMAGES.map((i) => (
        <li key={i.league}>
          {i.leagueName}: {i.subject} —{" "}
          <a href={i.sourcePage} target="_blank" rel="noreferrer">{i.attribution}</a>
          {i.licenceUrl ? (
            <> (<a href={i.licenceUrl} target="_blank" rel="noreferrer">{i.licence}</a>)</>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
