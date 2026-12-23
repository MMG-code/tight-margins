// Tight Margins' own player numbers: OVERALL and GAME PRICE.
//
// Both come from match facts only (club, league, season, position, games,
// goals, assists, keeper clean sheets, date of birth). This file must never
// read PlayerRec.v, the outside market values. scripts/gamerating_rig.ts
// checks that by wiping every value and expecting identical output.
//
//  overall  how good he was IN that season, 46 to 97, ranked against the same
//           position and season across every loaded league.
//  price    what the world knew BEFORE that season, in £m: earlier overalls,
//           age, position, the level of the club he is at, and a smooth era
//           curve. The gap between the two is the game: a bargain is a man
//           whose price has not caught up with him yet.
//
// Minutes are left out on purpose. The minutes column is wrong for most
// outfield rows outside the Premier League (see docs/swarm, issue D01).
import { ageAt, type PlayerRec } from "./game";
import { applyRatingCaps, iconPriceFloor } from "./icons";

export type RatingPos = "G" | "D" | "M" | "F";
export type RatingTier = "common" | "rare" | "star" | "icon";
export interface GameRating { overall: number; price: number; tier: RatingTier }

/** How much a season in each league counts. Our own judgement, tune freely. */
export const LEAGUE_LEVEL: Record<string, number> = {
  PL: 1, ES: 1, IT: 0.99, DE: 0.97, FR: 0.93, PT: 0.84, NL: 0.84, TR: 0.78, BE: 0.78,
  CH: 0.78, SC: 0.7, GR: 0.7, MLS: 0.68, EK: 0.66, L1: 0.62, L2: 0.54,
};
const levelOf = (lg: string) => LEAGUE_LEVEL[lg] ?? 0.6;

// Goals and assists per game that count as an excellent season.
const PAR: Record<RatingPos, number> = { F: 0.75, M: 0.5, D: 0.25, G: 0.5 };
const ASSIST: Record<RatingPos, number> = { F: 0.5, M: 0.8, D: 1, G: 0 };
// Weights: output, games played, strength of his club that season.
const MIX: Record<RatingPos, [number, number, number]> = {
  F: [0.5, 0.2, 0.3], M: [0.32, 0.28, 0.4], D: [0.12, 0.4, 0.48], G: [0.15, 0.42, 0.43],
};
const CURVE: [number, number][] = [[0, 46], [0.5, 66], [0.8, 76], [0.95, 86], [0.99, 92], [1, 97]];
const POS_PRICE: Record<RatingPos, number> = { F: 1.25, M: 1.1, D: 0.9, G: 0.75 };
const PRICE_GROWTH = 1.066; // a year, smooth from 1992, so no cliff between eras

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const round2 = (x: number) => Math.round(x * 100) / 100;
export const ratingTier = (o: number): RatingTier => (o >= 92 ? "icon" : o >= 86 ? "star" : o >= 76 ? "rare" : "common");
const curve = (p: number): number => {
  for (let i = 1; i < CURVE.length; i++) {
    const [p1, r1] = CURVE[i]!, [p0, r0] = CURVE[i - 1]!;
    if (p <= p1) return r0 + ((r1 - r0) * (p - p0)) / (p1 - p0);
  }
  return 97;
};
const agePrice = (a: number) =>
  a < 21 ? 1.5 : a < 24 ? 1.35 : a < 28 ? 1.12 : a < 30 ? 0.9 : a < 32 ? 0.62 : a < 34 ? 0.4 : 0.25;

interface Row { p: PlayerRec; y: number; pos: RatingPos; club: string; lg: string; apps: number; g: number; a: number; cs: number; q: number; o: number }
const groupBy = <T,>(xs: T[], key: (x: T) => string): Map<string, T[]> => {
  const m = new Map<string, T[]>();
  for (const x of xs) { const k = key(x), b = m.get(k); if (b) b.push(x); else m.set(k, [x]); }
  return m;
};
export const ratingKey = (playerId: string, season: number) => `${playerId}:${season}`;

/** Rate every player-season in one pass. Same players in, same numbers out. */
export function buildGameRatings(players: PlayerRec[]): Map<string, GameRating> {
  const rows: Row[] = [];
  for (const p of players) {
    for (const [ys, r] of Object.entries(p.s)) {
      const pos = r[0] as RatingPos, apps = r[2] as number;
      if (!(pos in PAR) || !(apps > 0)) continue;
      rows.push({ p, y: Number(ys), pos, club: r[1] as string, lg: r[10] as string, apps, g: (r[3] as number) || 0, a: (r[4] as number) || 0, cs: (r[5] as number) || 0, q: 0, o: 0 });
    }
  }
  // League length and club strength, from the rows themselves.
  const games = new Map<string, number>(), club = new Map<string, number>();
  for (const [k, b] of groupBy(rows, (r) => `${r.lg}|${r.y}`)) {
    games.set(k, clamp(b.reduce((m, r) => Math.max(m, r.apps), 0), 20, 46));
    const cs = [...groupBy(b, (r) => r.club)].map(([n, x]) => ({ n, k: x.length, g: x.reduce((s, r) => s + r.g, 0) }));
    const mean = cs.reduce((s, c) => s + c.g, 0) / cs.length || 1;
    // A thin squad list says little about the club, so pull it to average.
    for (const c of cs) club.set(`${k}|${c.n}`, clamp((c.g / mean - 1) * Math.min(1, c.k / 16), -1, 1));
  }
  for (const r of rows) {
    const k = `${r.lg}|${r.y}`, trust = r.apps / (r.apps + 8), [wo, wg, wc] = MIX[r.pos];
    const out = r.pos === "G"
      ? (r.cs > 0 ? (r.cs / r.apps / PAR.G) * trust : 0.45) // 0 often means "not recorded"
      : ((r.g + ASSIST[r.pos] * r.a) / r.apps / PAR[r.pos]) * trust;
    r.q = (wo * clamp(out, 0, 1.5) + wg * clamp(r.apps / games.get(k)!, 0, 1) + wc * (0.5 + (club.get(`${k}|${r.club}`) ?? 0) / 2))
      * (0.35 + 0.65 * levelOf(r.lg));
  }
  // Blend in the last two seasons so one hot or cold year does not define him.
  const byPlayer = groupBy(rows, (r) => r.p.i);
  for (const b of byPlayer.values()) {
    b.sort((x, z) => x.y - z.y);
    const raw = b.map((r) => r.q);
    b.forEach((r, i) => {
      let s = raw[i]! * 0.62, t = 0.62;
      for (let j = i - 1; j >= 0 && r.y - b[j]!.y <= 2; j--) { const w = r.y - b[j]!.y === 1 ? 0.2 : 0.12; s += raw[j]! * w; t += w; }
      r.q = (s / t) * Math.min(1, 0.95 + 0.02 * i);
    });
  }
  for (const b of groupBy(rows, (r) => `${r.pos}|${r.y}`).values()) {
    b.sort((x, z) => x.q - z.q || (x.p.i < z.p.i ? -1 : 1));
    b.forEach((r, i) => { r.o = curve(b.length > 1 ? i / (b.length - 1) : 0.5); });
  }
  // Price, step one: how good the world thought he was before the season.
  const seen: { r: Row; known: number }[] = [];
  for (const b of byPlayer.values()) {
    b.forEach((r, i) => {
      const young = (ageAt(r.p, r.y) ?? 26) < 23;
      let s = 0, t = 0;
      for (let j = 0; j < i; j++) {
        const gap = r.y - b[j]!.y;
        if (gap > 4) continue;
        const w = (young ? 0.35 : 0.6) ** (gap - 1);
        s += w * b[j]!.o; t += w;
      }
      const stage = 50 + 16 * levelOf(r.lg) + 6 * (club.get(`${r.lg}|${r.y - 1}|${r.club}`) ?? 0);
      const w0 = young ? 0.2 : 0.35;
      seen.push({ r, known: t ? (s + w0 * stage) / (t + w0) : stage });
    });
  }
  // Step two: a whole league can look a point or two better or worse for one
  // year by luck. Take out half of the gap to its last three seasons.
  const middle = new Map<string, number>();
  for (const [k, b] of groupBy(seen, (x) => `${x.r.lg}|${x.r.y}`)) {
    const v = b.map((x) => x.known).sort((x, z) => x - z);
    middle.set(k, v[v.length >> 1]!);
  }
  const drift = (lg: string, y: number) => {
    const past = [1, 2, 3].map((n) => middle.get(`${lg}|${y - n}`)).filter((x) => x !== undefined);
    return past.length ? (middle.get(`${lg}|${y}`)! - past.reduce((s, x) => s + x, 0) / past.length) / 2 : 0;
  };
  const out = new Map<string, GameRating>();
  const prevOverall = new Map<string, { y: number; overall: number }>();
  for (const { r, known } of seen) {
    const age = ageAt(r.p, r.y) ?? 26;
    const rawOverall = applyRatingCaps(r.p.i, r.pos, r.y, Math.round(r.o), age, r.lg);
    const prev = prevOverall.get(r.p.i);
    const maxJump = !prev || r.y - prev.y > 1 ? 10 : age < 23 ? 8 : age > 33 ? 8 : 6;
    const smoothed = prev ? Math.max(prev.overall - maxJump, Math.min(prev.overall + maxJump, rawOverall)) : rawOverall;
    const overall = applyRatingCaps(r.p.i, r.pos, r.y, smoothed, age, r.lg);
    prevOverall.set(r.p.i, { y: r.y, overall });
    const scarcity = overall > 90 ? Math.exp((overall - 90) * 0.12) : 1;
    let price = PRICE_GROWTH ** (r.y - 1992) * 0.5 * Math.exp((known - drift(r.lg, r.y) - 62) * 0.1) * agePrice(age) * POS_PRICE[r.pos] * scarcity;
    const iconFloorPrice = iconPriceFloor(r.p.i, r.y);
    if (iconFloorPrice != null) price = Math.min(Math.max(price, iconFloorPrice), iconFloorPrice * 1.35);
    out.set(ratingKey(r.p.i, r.y), { overall, price: Math.max(0.05, round2(price)), tier: ratingTier(overall) });
  }
  return out;
}
