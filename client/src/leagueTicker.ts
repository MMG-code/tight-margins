/** Hub ticker leagues, in the same order as the old name strip. */
export interface TickerLeague {
  code: string;
  name: string;
  /** Path under client/public. */
  file: string;
  /** Official mark is dark; sit it on a light plate so it stays readable. */
  plate?: boolean;
  /** Rendered width (px) at the ticker's fixed logo height. Reserved before
   *  the image loads so the track width never shifts mid-scroll. */
  w: number;
}

export const TICKER_LEAGUES: TickerLeague[] = [
  { code: "PL", w: 58, name: "Premier League", file: "art/badges/leagues/ticker/pl.svg" },
  { code: "ES", w: 31, name: "La Liga", file: "leagues/la-liga.svg" },
  { code: "DE", w: 24, name: "Bundesliga", file: "leagues/bundesliga.svg", plate: true },
  { code: "IT", w: 14, name: "Serie A", file: "leagues/serie-a.svg" },
  { code: "FR", w: 82, name: "Ligue 1", file: "art/badges/leagues/ticker/fr.svg" },
  { code: "CH", w: 18, name: "Championship", file: "art/badges/leagues/ch-league.svg" },
  { code: "L1", w: 18, name: "League One", file: "art/badges/leagues/l1.svg" },
  { code: "L2", w: 18, name: "League Two", file: "art/badges/leagues/l2.svg" },
  { code: "NL", w: 31, name: "Eredivisie", file: "art/badges/leagues/nl-league.svg" },
  { code: "SC", w: 45, name: "Scottish Premiership", file: "art/badges/leagues/ticker/sc.png", plate: true },
  { code: "PT", w: 18, name: "Liga Portugal", file: "art/badges/leagues/pt-league.svg" },
  { code: "TR", w: 61, name: "Süper Lig", file: "art/badges/leagues/tr-league.svg", plate: true },
  { code: "BE", w: 108, name: "Belgian Pro League", file: "art/badges/leagues/ticker/be.svg" },
  { code: "GR", w: 21, name: "Greek Super League", file: "art/badges/leagues/gr.svg" },
];

export function tickerLogoUrl(file: string): string {
  return `${import.meta.env.BASE_URL}${file.replace(/^\//, "")}`;
}
