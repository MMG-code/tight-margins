// Iconic-player floors (Mason, 2026-12-23): the named greats sit in the
// elite tier at their peak in every mode, tapering outside the peak window.
// IDs are dataset player ids (exact, so other Ronaldos/Didas are untouched).
export interface IconSpec { id: string; name: string; peak: [number, number]; floor: number; priceBandLow: number; pos: "G"|"D"|"M"|"F" }
export const ICONS: IconSpec[] = [
  { id: "28003", name: "Lionel Messi", peak: [2008, 2017], floor: 97, priceBandLow: 200, pos: "F" },
  { id: "8198", name: "Cristiano Ronaldo", peak: [2007, 2016], floor: 97, priceBandLow: 200, pos: "F" },
  { id: "3140", name: "Ronaldo Nazário (R9)", peak: [1996, 2004], floor: 96, priceBandLow: 175, pos: "F" },
  { id: "3373", name: "Ronaldinho", peak: [2003, 2006], floor: 95, priceBandLow: 160, pos: "F" },
  { id: "3111", name: "Zinédine Zidane", peak: [1998, 2002], floor: 94, priceBandLow: 145, pos: "M" },
  { id: "5803", name: "Paolo Maldini", peak: [1992, 2000], floor: 93, priceBandLow: 115, pos: "D" },
  { id: "5023", name: "Gianluigi Buffon", peak: [2000, 2007], floor: 92, priceBandLow: 90, pos: "G" },
  { id: "3979", name: "Iker Casillas", peak: [2004, 2011], floor: 91, priceBandLow: 80, pos: "G" },
  { id: "18944", name: "Gerard Piqué", peak: [2009, 2015], floor: 90, priceBandLow: 95, pos: "D" },
  { id: "5800", name: "Dida", peak: [2002, 2006], floor: 89, priceBandLow: 65, pos: "G" },
  { id: "7589", name: "Víctor Valdés", peak: [2006, 2011], floor: 88, priceBandLow: 55, pos: "G" },
];
const BY_ID = new Map(ICONS.map((i) => [i.id, i]));
export const iconSpec = (playerId: string) => BY_ID.get(playerId);
/** Years outside the peak window. */
const outside = (s: IconSpec, season: number) => Math.max(0, s.peak[0] - season, season - s.peak[1]);
/** Rating floor for a named icon that season (tapers 3/yr outside peak). */
export function iconFloor(playerId: string, season: number): number | null {
  const s = BY_ID.get(playerId); if (!s) return null;
  return Math.max(70, s.floor - 3 * outside(s, season));
}
/** Rating ceiling: named icons cap at their floor; keepers 92, defenders 93,
 *  nobody else above 95, so Messi/Cristiano are the top tier alone. */
export function ratingCeiling(playerId: string, pos: string): number {
  const s = BY_ID.get(playerId);
  if (s) return s.floor;
  return pos === "G" ? 92 : pos === "D" ? 93 : 95;
}
export function applyIconRating(playerId: string, pos: string, season: number, rating: number): number {
  const floor = iconFloor(playerId, season);
  return Math.min(ratingCeiling(playerId, pos), floor == null ? rating : Math.max(rating, floor));
}
/** Era-scaled icon price floor (£m): modern band low deflated at 6.6%/yr
 *  from 2024, tapering outside the peak window. */
export function iconPriceFloor(playerId: string, season: number): number | null {
  const s = BY_ID.get(playerId); if (!s) return null;
  return s.priceBandLow * Math.pow(1.066, season - 2024) * Math.pow(0.82, outside(s, season));
}

/** Age cap: wonderkids grow into elite, veterans decline. Season form can
 *  take a player up to the cap, never through it. Named icons at peak are
 *  exempt via their floor (Messi at 20 was already Messi). */
export function ageCap(pos: string, age: number): number {
  if (age <= 16) return 80;
  if (age === 17) return 84;
  if (age === 18) return 87;
  if (age === 19) return 89;
  if (age === 20) return 91;
  if (age === 21) return 92;
  if (age === 22) return 93;
  if (age === 23) return 94;
  const decline: Record<string, [number, number][]> = {
    G: [[33, 92], [35, 90], [37, 88], [39, 85], [41, 82], [99, 78]],
    D: [[31, 93], [33, 91], [35, 89], [37, 86], [39, 83], [99, 79]],
    M: [[31, 93], [33, 90], [35, 87], [37, 84], [39, 80], [99, 76]],
    F: [[30, 93], [32, 90], [34, 87], [36, 84], [38, 80], [40, 77], [99, 74]],
  };
  for (const [until, cap] of decline[pos] ?? decline.M!) if (age <= until) return cap;
  return 75;
}
/** League-context cap: dominating a weak league is not elite-tier proof. */
export const LEAGUE_RATING_CAP: Record<string, number> = {
  PL: 95, ES: 95, IT: 94, DE: 94, FR: 92, PT: 90, NL: 90, TR: 89, BE: 89,
  CH: 89, SC: 88, GR: 88, MLS: 88, EK: 86, L1: 84, L2: 82,
};
export function applyRatingCaps(
  playerId: string, pos: string, season: number, rating: number,
  age?: number | null, league?: string,
): number {
  let r = applyIconRating(playerId, pos, season, rating);
  const floor = iconFloor(playerId, season);
  const exempt = floor != null && r <= floor; // named icon at/near peak
  if (!exempt) {
    if (age != null && Number.isFinite(age)) r = Math.min(r, Math.max(ageCap(pos, age), floor ?? 0));
    if (league && LEAGUE_RATING_CAP[league] != null)
      r = Math.min(r, Math.max(LEAGUE_RATING_CAP[league]!, floor ?? 0));
  }
  return r;
}
