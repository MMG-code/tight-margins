/** Hub ticker leagues, in the same order as the old name strip. */
export interface TickerLeague {
  code: string;
  name: string;
  /** Path under client/public. */
  file: string;
  /** Official mark is dark; sit it on a light plate so it stays readable. */
  plate?: boolean;
}

export const TICKER_LEAGUES: TickerLeague[] = [
  { code: "PL", name: "Premier League", file: "art/badges/leagues/ticker/pl.svg" },
  { code: "ES", name: "La Liga", file: "leagues/la-liga.svg" },
  { code: "DE", name: "Bundesliga", file: "leagues/bundesliga.svg", plate: true },
  { code: "IT", name: "Serie A", file: "leagues/serie-a.svg" },
  { code: "FR", name: "Ligue 1", file: "art/badges/leagues/ticker/fr.svg" },
  { code: "CH", name: "Championship", file: "art/badges/leagues/ch-league.svg" },
  { code: "L1", name: "League One", file: "art/badges/leagues/l1.svg" },
  { code: "L2", name: "League Two", file: "art/badges/leagues/l2.svg" },
  { code: "NL", name: "Eredivisie", file: "art/badges/leagues/nl-league.svg" },
  { code: "SC", name: "Scottish Premiership", file: "art/badges/leagues/ticker/sc.png", plate: true },
  { code: "PT", name: "Liga Portugal", file: "art/badges/leagues/pt-league.svg" },
  { code: "TR", name: "Süper Lig", file: "art/badges/leagues/tr-league.svg", plate: true },
  { code: "BE", name: "Belgian Pro League", file: "art/badges/leagues/ticker/be.svg" },
  { code: "GR", name: "Greek Super League", file: "art/badges/leagues/gr.svg" },
];

export function tickerLogoUrl(file: string): string {
  return `${import.meta.env.BASE_URL}${file.replace(/^\//, "")}`;
}
