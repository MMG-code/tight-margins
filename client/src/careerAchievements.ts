// What a Long Haul career has earned. Only the Long Haul imports this.
import { LEAGUE_NAMES, LEAGUE_TIER } from "./career";
import type { Career, LeagueId } from "./career";

const TOP_FLIGHT: string[] = ["PL", "ES", "DE", "IT", "FR"];
const ENGLISH: string[] = ["PL", "CH", "L1", "L2"];

/** Ids earned by the current state of a Long Haul career. Pure. */
export function evaluateCareer(c: Career): string[] {
  const out: string[] = [];
  const hist = c.history ?? [];
  const seasons = Math.max(c.seasonsPlayed ?? 0, hist.length);
  if (seasons >= 1) out.push("first_career");
  let promoted = false;
  for (let i = 1; i < hist.length; i++) {
    const a = hist[i - 1]!, b = hist[i]!;
    if (ENGLISH.includes(a.league) && ENGLISH.includes(b.league) && LEAGUE_TIER[b.league] > LEAGUE_TIER[a.league]) promoted = true;
  }
  if (promoted) out.push("promotion");
  const names = Object.values(LEAGUE_NAMES);
  const titles = Math.max((c.trophies ?? []).filter((t) => names.some((n) => t.startsWith(n))).length, hist.filter((h) => h.pos === 1).length);
  if (titles >= 1) out.push("champion");
  if (titles >= 3) out.push("trophy_cabinet");
  if (seasons >= 5) out.push("five_seasons");
  if (seasons >= 10) out.push("veteran");
  const cur = c.clubs?.[c.userClub]?.league as LeagueId | "OUT" | undefined;
  const leagues: string[] = [...hist.map((h) => h.league), ...(cur && cur !== "OUT" ? [cur] : [])];
  if (leagues.some((l) => TOP_FLIGHT.includes(l))) out.push("top_flight");
  if (leagues.some((l) => !ENGLISH.includes(l))) out.push("abroad");
  if (Object.values(c.players ?? {}).some((p) => p.club === c.userClub && p.wage >= 300)) out.push("giant_wage");
  if ((c.clubs?.[c.userClub]?.balance ?? 0) >= 100) out.push("deep_pockets");
  if (c.phase === "sacked") out.push("the_sack");
  return out;
}
