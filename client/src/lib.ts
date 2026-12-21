// Tiny shared bits the hub needs WITHOUT importing the engine or datasets.
export const seasonLabel = (start: number) =>
  `${start}/${String((start + 1) % 100).padStart(2, "0")}`;
export const HEADLINE = { players: 12581, rows: 55877 } as const;
export const LEAGUE_NAME: Record<string, string> = {
  PL: "Premier League",
  ES: "La Liga",
  DE: "Bundesliga",
  IT: "Serie A",
  FR: "Ligue 1",
};
export const LEAGUE_TONES: Record<string, string> = {
  PL: "#5b3a8e",
  ES: "#b3540a",
  DE: "#8f0c22",
  IT: "#1d4e89",
  FR: "#14613c",
};
