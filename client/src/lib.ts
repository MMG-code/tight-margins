// Tiny shared bits the hub needs WITHOUT importing the engine or datasets.
export const seasonLabel = (start: number) =>
  `${start}/${String((start + 1) % 100).padStart(2, "0")}`;
export const HEADLINE = { players: 22000, rows: 103872 } as const;
export const TAGLINE = "Buy low. Sell high. Don't blink.";
export const LEAGUE_NAME: Record<string, string> = {
  PL: "Premier League",
  ES: "La Liga",
  DE: "Bundesliga",
  IT: "Serie A",
  FR: "Ligue 1",
  CH: "Championship",
  L1: "League One",
  L2: "League Two",
  NL: "Eredivisie",
  SC: "Scottish Prem",
  PT: "Liga Portugal",
  TR: "Süper Lig",
  BE: "Belgian Pro League",
  GR: "Greek Super League",
  EK: "Polish Ekstraklasa",
  MLS: "Major League Soccer",
  LU: "Leeds United",
};
export const LEAGUE_SHORT: Record<string, string> = {
  CH: "Championship",
  L1: "League One",
  L2: "League Two",
  NL: "Eredivisie",
  SC: "Scotland",
  PT: "Portugal",
  TR: "Turkey",
  BE: "Belgium",
  GR: "Greece",
  EK: "Poland",
  MLS: "USA",
  LU: "Leeds",
};
export const LEAGUE_TONES: Record<string, string> = {
  PL: "#5b3a8e",
  ES: "#b3540a",
  DE: "#8f0c22",
  IT: "#1d4e89",
  FR: "#14613c",
  CH: "#b3262d",
  L1: "#7a4a12",
  L2: "#4a5d23",
  NL: "#c8571a",
  SC: "#1a3f7a",
  PT: "#0b6b43",
  TR: "#a31621",
  BE: "#2d2d2d",
  GR: "#0d5e8a",
  EK: "#c8102e",
  MLS: "#1b2a6b",
  LU: "#1d428a",
};
