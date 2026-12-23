// Tight Margins: The Long Haul — manager/career mode (phase 1).
// Premier League + Championship from 2000/01, real players arriving
// at their real clubs in their real years, careers diverging from
// there. Foreign leagues are a data-only transfer market. Pure
// engine: the UI and the headless rig drive the same functions.
import { DATA, PLAYERS, ageAt, money as gameMoney, seasonLabel as gameSeasonLabel, valueAt, type PlayerRec } from "./game";
import { applyRatingCaps, iconFloor } from "./icons";
import { buildGameRatings, ratingKey } from "./gamerating";
import { recordMetric } from "./achievementStore";
import champData from "./data/championship.json";
import leaguesData from "./data/leagues.json";
import { cupSlot, closeSeasonCups, ensureCups, finishCupLive, startCupLive, startSeasonCups, userCupFixture } from "./cups";
import type { CupSeasonResult, CupsState } from "./cups";
import { advanceAcademy, declineCut, devBonus, durationCut, injuryCut, recoveryBonus, staffSeasonEnd, youthIntake } from "./staff";
import { financeBidBlock, initFinance, noteTransfer, normalizeFinance, settleSeasonMoney, weeklyFinance, type FinanceState } from "./finance";
import type { HubState } from "./hub";

export const money = (m: number): string => gameMoney(m);
export const seasonLabel = (start: number): string => gameSeasonLabel(start);
const moneyFmt = money;
export type Pos = "G" | "D" | "M" | "F";
export type LeagueId = "PL" | "CH" | "L1" | "L2" | "ES" | "DE" | "IT" | "FR" | "NL" | "SC";
export const ALL_LEAGUES: LeagueId[] = ["PL", "CH", "L1", "L2", "ES", "DE", "IT", "FR", "NL", "SC"];
export const LEAGUE_NAMES: Record<LeagueId, string> = {
  PL: "Premier League", CH: "Championship", L1: "League One", L2: "League Two",
  ES: "La Liga", DE: "Bundesliga", IT: "Serie A", FR: "Ligue 1",
  NL: "Eredivisie", SC: "Scottish Premiership",
};
/** Prestige/money tier per league: drives wages, income, refusals. */
export const LEAGUE_TIER: Record<LeagueId, number> = {
  PL: 5, ES: 4.6, DE: 4.4, IT: 4.4, FR: 4.1, CH: 3.4, NL: 3.2, SC: 2.9, L1: 2.6, L2: 2.1,
};
const LEAGUE_SIZES: Record<LeagueId, number> = {
  PL: 20, CH: 24, L1: 24, L2: 24, ES: 20, DE: 18, IT: 20, FR: 20, NL: 18, SC: 12,
};
export const FORMATIONS = ["4-4-2", "4-3-3", "3-5-2", "4-2-3-1", "5-3-2"] as const;
export type Formation = (typeof FORMATIONS)[number];
const FORMATION_SLOTS: Record<Formation, Pos[]> = {
  "4-4-2": ["G","D","D","D","D","M","M","M","M","F","F"],
  "4-3-3": ["G","D","D","D","D","M","M","M","F","F","F"],
  "3-5-2": ["G","D","D","D","M","M","M","M","M","F","F"],
  "4-2-3-1": ["G","D","D","D","D","M","M","M","M","M","F"],
  "5-3-2": ["G","D","D","D","D","D","M","M","M","F","F"],
};
export const formationSlots = (f: Formation): Pos[] => FORMATION_SLOTS[f];

interface ChampPlayer { n: string; c: string; d: string; p: string;
  s: Record<string, [string, number, number, number, number, number | null]>; }
const CHAMP = champData as unknown as {
  meta: { playerCount: number; rows: number };
  clubs: Record<string, string[]>;
  players: Record<string, ChampPlayer>;
};
export const CHAMP_META = CHAMP.meta;
interface LeaguePlayer { n: string; c: string; d: string; p: string;
  s: Record<string, [string, string, number, number, number, number]>; }
const LEAGUES_DATA = leaguesData as unknown as {
  meta: { playerCount: number; rows: number };
  clubs: Record<string, Record<string, string[]>>;
  players: Record<string, LeaguePlayer>;
};
export const LEAGUES_META = LEAGUES_DATA.meta;

export interface MPlayer {
  id: string; name: string; pos: Pos; dob: string; nat: string;
  club: string; // club name, or "MARKET" (foreign/free), or "OUT"
  marketClub?: string; lastClub?: string;
  rating: number; potential: number; value: number; wage: number; // £m, £k/week
  form: number; morale: number; fitness: number; injured: number; // weeks out
  contract: number; // years left
  loanFrom?: string; loanTo?: string;
  generated?: boolean; youth?: boolean;
  apps: number; goals: number; assists: number; cs: number;
  seasonApps: number; seasonGoals: number; seasonAssists: number;
  wantaway?: boolean; listed?: boolean; listReason?: string;
  playedWeek?: number; // last matchweek he appeared in (recovery)
}
export interface MClub {
  name: string; league: LeagueId | "OUT";
  balance: number; expectation: string; confidence: number;
  p: number; w: number; d: number; l: number; gf: number; ga: number; pts: number;
  formation: Formation;
}
export interface Fixture { home: string; away: string; hg?: number; ag?: number;
  scorers?: string[]; cup?: string; }
export interface InboxItem { id: number; season: number; week: number; text: string;
  offer?: { playerId: string; from: string; fee: number };
  counter?: { bidId: number; playerId: string; fee: number; wage: number; years: number }; }
export interface Prospect { id: string; name: string; pos: Pos; age: number;
  ratingLo: number; ratingHi: number; potentialStars: number; trait: string;
  trueRating: number; truePotential: number; }
export interface PendingBid {
  id: number; playerId: string; fee: number; wage: number; years: number;
  resolveAt: number; kind: "transfer" | "free" | "renew";
}
export type Mentality = "defensive" | "balanced" | "attacking";
export type Pressing = "low" | "normal" | "high";
export type Training = "light" | "normal" | "intense";
export interface LiveEvent {
  minute: number; kind: "goal" | "chance" | "injury" | "sub" | "info" | "card" | "tackle";
  text: string; side?: "user" | "opp";
}
/** A match being watched live, in 15-minute phases. The manager can
 * change tactics and make substitutions between phases; energy drains
 * as the match goes on and tired legs concede chances. */
export interface LiveMatch {
  league: LeagueId; home: string; away: string; userHome: boolean;
  minute: number; hg: number; ag: number;
  subsUsed: number; maxSubs: number;
  userXI: string[]; userBench: string[]; oppXI: string[]; oppBench: string[];
  appeared: string[]; energy: Record<string, number>;
  events: LiveEvent[];
  scorers: { playerId: string; club: string; minute: number; assistId?: string }[];
  injuredIds: string[]; oppSubsDone: number;
  cup?: { id: string; round: number; tie: number; label: string };
}
export interface Career {
  version: 1; season: number; startSeason: number; week: number;
  phase: "preseason" | "season" | "january" | "review" | "sacked" | "retired";
  userClub: string; managerName: string;
  clubs: Record<string, MClub>; players: Record<string, MPlayer>;
  fixtures: Record<LeagueId, Fixture[][]>;
  xi: string[]; subs: string[]; formation: Formation;
  inbox: InboxItem[]; news: string[];
  youthChoice: Prospect[] | null; loansOut: number;
  history: { season: number; club: string; league: LeagueId; pos: number; pts: number; cups?: CupSeasonResult[] }[];
  clock: number;
  pendingBids: PendingBid[];
  seasonsPlayed: number; trophies: string[];
  lastResults: { league: LeagueId; lines: string[] } | null;
  mentality: Mentality; pressing: Pressing; training: Training;
  liveMatch: LiveMatch | null;
  lastMatchEvents: LiveEvent[];
  pendingMoves?: Record<string, string>;
  cups?: CupsState;
  fin?: FinanceState; // club finances (finance.ts), created lazily
  staff?: import("./staff").StaffState; // backroom staff, scouts and academy (staff.ts), created lazily
  club?: import("./club").ClubState; // stadium, matchday and sponsors (club.ts), created lazily
  hub?: HubState; // squad hub/news/discourse (hub.ts), created lazily
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const irnd = (a: number, b: number) => Math.floor(rnd(a, b + 1));
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const round2 = (v: number) => Math.round(v * 100) / 100;
function shuffle<T>(arr: T[]): T[] { const a=[...arr];
  for (let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j] as T,a[i] as T];} return a; }
function poisson(lambda: number): number {
  let l = Math.exp(-lambda), k = 0, p = 1;
  do { k++; p *= Math.random(); } while (p > l && k < 9);
  return k - 1;
}
export const ageOf = (p: MPlayer, season: number) =>
  Math.max(15, season - Number(p.dob.slice(0, 4)));

/** Era money scale: 2000 prices vs 2024 prices. */
const eraScale = (season: number) => Math.exp(0.062 * (season - 2012));
export function valueFor(rating: number, age: number, potential: number, season: number): number {
  const ageF = age <= 21 ? 1.25 : age <= 25 ? 1.15 : age <= 28 ? 1 : age <= 31 ? 0.72 : age <= 34 ? 0.42 : 0.2;
  const potF = 1 + Math.max(0, potential - rating) * 0.035;
  // Calibrated to the true overall scale (gamerating.ts): a prime 90 in
  // 2012 money is ~£72m, an 85 ~£32m, a 75 ~£6.5m, a 65 ~£1.3m.
  const raw = Math.exp((rating - 72) * 0.16) * 3.5 * ageF * potF * eraScale(season);
  const cap = 150 * eraScale(season);
  return round2(Math.max(0.05, raw > cap ? cap + (raw - cap) * 0.25 : raw));
}
const wageFor = (rating: number, league: LeagueId | "OUT", season: number) => {
  const tier = league === "OUT" ? 3.8 : LEAGUE_TIER[league];
  // £k/week on the true overall scale: a 90 in the Premier League in
  // 2012 money is ~£245k, an 80 ~£78k, a 70 ~£25k.
  return round2(Math.max(0.5, Math.exp((rating - 70) * 0.115) * Math.exp((tier - 3.4) * 0.45) * 12 * eraScale(season)));
};
export const wageDemand = (p: MPlayer, league: LeagueId, season: number) =>
  round2(wageFor(p.rating, league, season) * rnd(0.95, 1.2));

/** Fallback only, for a man with no rated season in the dataset. The
 *  old scale put prime Beckham at 73 and Nedved at 73; this one puts a
 *  £30m-in-2012-money player at ~85 and a £5m player at ~74. */
function ratingFromValue(value: number, apps: number, goals: number, pos: Pos, season = 2012): number {
  const adj = value / eraScale(season);
  let r = 66 + 13 * Math.log10(Math.max(0.1, adj) + 0.2);
  if (apps >= 30) r += 2; else if (apps < 10) r -= 2;
  if ((pos === "F" || pos === "M") && goals >= 15) r += 2;
  return clamp(Math.round(r + rnd(-1.5, 1.5)), 46, 94);
}
// One rating everywhere: the Long Haul uses the same season overall as
// the duel and the cup (gamerating.ts), so an elite is elite in every
// mode and a veteran's decline is already in his number. Built once.
let ratingsCache: ReturnType<typeof buildGameRatings> | null = null;
const overallOf = (id: string, season: number): number | undefined => {
  ratingsCache ??= buildGameRatings(DATA.players);
  return ratingsCache.get(ratingKey(id, season))?.overall;
};
function potentialFor(rec: PlayerRec | null, rating: number, age: number, season: number): number {
  let pot = rating + (age <= 19 ? irnd(4, 12) : age <= 22 ? irnd(2, 8) : age <= 25 ? irnd(0, 4) : 0);
  if (rec) {
    // His future rated peak hints at what he could become; the career
    // itself decides whether he gets there.
    let peak = 0;
    for (let y = season; y <= Math.min(2026, season + 12); y++) peak = Math.max(peak, overallOf(rec.i, y) ?? 0);
    if (peak > 0) pot = Math.round((pot + clamp(peak + 2, rating, 96)) / 2);
  }
  return clamp(Math.max(pot, rating), rating, 96);
}

const FIRST = ["Jack","Harry","George","Charlie","Alfie","Leo","Oscar","Arthur","Noah","Reggie","Teddy","Archie","Henry","Josh","Liam","Callum","Ryan","Adam","Ben","Sam","Luke","Joe","Dan","Tom","Will","Alex","Chris","Matt","Jamie","Kyle"];
const LAST = ["Smith","Jones","Taylor","Brown","Williams","Wilson","Johnson","Davies","Robinson","Wright","Thompson","Evans","Walker","White","Roberts","Green","Hall","Wood","Harris","Martin","Clarke","Lewis","Young","King","Baker","Adams","Nelson","Hill","Campbell","Mitchell"];
let genCounter = 0;
function generatedPlayer(club: string, league: LeagueId, pos: Pos, season: number, centre?: number): MPlayer {
  const age = irnd(19, 32);
  const rating = clamp(Math.round((centre ?? (54 + LEAGUE_TIER[league] * 3)) + rnd(-6, 6)), 44, 86);
  const potential = clamp(rating + (age < 24 ? irnd(0, 7) : 0), rating, 90);
  return {
    id: `gen${season}-${genCounter++}`, name: `${FIRST[irnd(0, FIRST.length-1)]} ${LAST[irnd(0, LAST.length-1)]}`,
    pos, dob: `${season - age}-0${irnd(1,9)}-15`, nat: "England", club,
    rating, potential, value: valueFor(rating, age, potential, season),
    wage: wageFor(rating, league, season), form: 6.5, morale: 65, fitness: irnd(82, 100),
    injured: 0, contract: irnd(1, 3), generated: true,
    apps: 0, goals: 0, assists: 0, cs: 0, seasonApps: 0, seasonGoals: 0, seasonAssists: 0,
  };
}

const CLUB_CANON: Record<string, string> = {
  "Bradford City": "Bradford", "Charlton Athletic": "Charlton", "Coventry City": "Coventry",
  "Derby County": "Derby", "Ipswich Town": "Ipswich", "Leicester City": "Leicester",
  "Norwich City": "Norwich", "AFC Bournemouth": "Bournemouth", "Sheffield United": "Sheff Utd",
  "West Bromwich Albion": "West Brom", "Nottingham Forest": "Nottm Forest",
  "Huddersfield Town": "Huddersfield", "Luton Town": "Luton", "Hull City": "Hull",
  "Cardiff City": "Cardiff", "Swansea City": "Swansea", "Stoke City": "Stoke",
  "Birmingham City": "Birmingham", "Blackburn Rovers": "Blackburn", "Bolton Wanderers": "Bolton",
  "Preston North End": "Preston", "Queens Park Rangers": "QPR", "Wigan Athletic": "Wigan",
  "Rotherham United": "Rotherham", "Plymouth Argyle": "Plymouth", "Oxford United": "Oxford",
};
export const canonClub = (name: string) => CLUB_CANON[name] ?? name;

/** Clubs in each playable league for a season, from the datasets. */
export function clubsForSeason(season: number): Record<LeagueId, string[]> {
  const out = {} as Record<LeagueId, string[]>;
  for (const league of ["PL", "ES", "DE", "IT", "FR"] as LeagueId[]) {
    const counts = new Map<string, number>();
    for (const p of DATA.players) {
      const row = p.s[String(season)];
      if (row && row[10] === league && row[2] >= 3 && row[1])
        counts.set(canonClub(row[1]), (counts.get(canonClub(row[1])) ?? 0) + 1);
    }
    out[league] = [...counts.entries()].sort((a, b) => b[1] - a[1])
      .slice(0, LEAGUE_SIZES[league]).map(([n]) => n).sort();
  }
  out.CH = [...(CHAMP.clubs[String(season)] ?? [])];
  for (const league of ["L1", "L2", "NL", "SC"] as LeagueId[]) {
    // League One/Two records start 2004/05; earlier seasons seed from
    // the 2004 lists (modelled, labelled in the Data Lab).
    const table = LEAGUES_DATA.clubs[league] ?? {};
    out[league] = [...(table[String(season)] ?? table["2004"] ?? [])];
  }
  // A club can only sit in one league: seeded lower-league lists may
  // collide with real higher-league clubs in early seasons.
  const seen = new Set<string>();
  for (const league of ALL_LEAGUES) {
    out[league] = out[league].filter((name) => {
      if (seen.has(name)) return false;
      seen.add(name);
      return true;
    });
  }
  // Refill League One/Two from neighbouring seasons' lists.
  for (const league of ["L1", "L2"] as LeagueId[]) {
    const table = LEAGUES_DATA.clubs[league] ?? {};
    for (let y = 2004; y <= 2012 && out[league].length < 24; y++) {
      for (const name of table[String(y)] ?? []) {
        if (out[league].length >= 24) break;
        if (!seen.has(name)) { seen.add(name); out[league].push(name); }
      }
    }
  }
  return out;
}
export const START_SEASONS = Array.from({ length: 25 }, (_, i) => 2000 + i);

function makePlayer(rec: PlayerRec, club: string, league: LeagueId | "OUT", season: number,
                    apps: number, goals: number, assists: number | null, cs: number | null): MPlayer {
  const row = rec.s[String(season)];
  const pos = (row?.[0] ?? rec.p) as Pos;
  let value = valueAt(rec, season);
  if (value == null) {
    // Championship years often precede a player's first tracked value;
    // discount his nearest future value back instead of pricing him at £0.
    for (let y = season + 1; y <= 2026 && value == null; y++) {
      const v = rec.v[String(y)];
      if (v != null) value = v * Math.pow(0.78, y - season);
    }
    value = value ?? 0.4;
  }
  const rated = overallOf(rec.i, season);
  let rating = rated ?? ratingFromValue(value, apps, goals, pos, season);
  // Regulars in a good side outrun their price tag, especially in the
  // Championship where values lag performance (Bielsa's Leeds problem).
  // Only on the fallback: a rated overall already counts his club.
  if (rated === undefined && league === "CH") rating = clamp(rating + (apps >= 35 ? 4 : apps >= 25 ? 2.5 : apps >= 15 ? 1 : 0), 46, 92);
  const age = ageAt(rec, season);
  rating = applyRatingCaps(rec.i, pos, season, rating, age, league === "OUT" ? undefined : league);
  const potential = Math.max(potentialFor(rec, rating, age, season), iconFloor(rec.i, season) ?? 0);
  return {
    id: rec.i, name: rec.n, pos, dob: rec.d, nat: rec.c, club,
    rating, potential, value: valueFor(rating, age, potential, season),
    wage: wageFor(rating, league, season), form: 6.5, morale: irnd(58, 78),
    fitness: irnd(85, 100), injured: 0, contract: irnd(1, 4),
    apps: 0, goals: 0, assists: 0, cs: 0, seasonApps: 0, seasonGoals: 0, seasonAssists: 0,
  };
}

function expectationFor(rank: number, league: LeagueId): string {
  const size = LEAGUE_SIZES[league];
  if (league === "PL" || league === "ES" || league === "DE" || league === "IT" || league === "FR" || league === "NL" || league === "SC")
    return rank <= 3 ? "Title challenge" : rank <= Math.ceil(size * 0.35) ? "European places"
      : rank <= Math.ceil(size * 0.7) ? "Mid-table" : "Survival";
  return rank <= 3 ? "Automatic promotion" : rank <= 8 ? "Play-offs" : rank <= 17 ? "Mid-table" : "Survival";
}

export function newCareer(managerName: string, userClub: string, season: number): Career {
  genCounter = 0;
  const leagueClubs = clubsForSeason(season);
  const clubs: Record<string, MClub> = {};
  const players: Record<string, MPlayer> = {};
  const strength = new Map<string, number>();

  const addSquad = (club: string, league: LeagueId, members: MPlayer[]) => {
    members.sort((a, b) => b.rating - a.rating);
    const kept = members.slice(0, league === "PL" || league === "ES" ? 28 : 25);
    for (const m of kept) players[m.id] = m;
    const need: Record<Pos, number> = { G: 3, D: 8, M: 8, F: 5 };
    const realAvg = kept.length ? kept.reduce((s2, m) => s2 + m.rating, 0) / kept.length : undefined;
    for (const pos of ["G","D","M","F"] as Pos[]) {
      let have = kept.filter((m) => m.pos === pos).length;
      while (have < need[pos]) {
        const g = generatedPlayer(club, league, pos, season, realAvg ? realAvg - 5 : undefined);
        players[g.id] = g; kept.push(g); have++;
      }
    }
    const top = [...kept].sort((a, b) => b.rating - a.rating).slice(0, 14);
    strength.set(club, top.reduce((s2, m) => s2 + m.rating, 0) / Math.max(1, top.length));
  };

  // Index every dataset by league|club for this season once.
  const byClub = new Map<string, MPlayer[]>();
  const pushMember = (league: LeagueId, club: string, m: MPlayer) => {
    const key = `${league}|${club}`;
    const list = byClub.get(key);
    if (list) list.push(m); else byClub.set(key, [m]);
  };
  for (const rec of DATA.players) {
    const row = rec.s[String(season)];
    if (!row || row[2] < 3) continue;
    const league = row[10] as LeagueId;
    if (!ALL_LEAGUES.includes(league)) continue;
    const club = canonClub(row[1]);
    if (!leagueClubs[league].includes(club) || players[rec.i]) continue;
    const m = makePlayer(rec, club, league, season, row[2], row[3], row[4], row[5]);
    players[m.id] = m;
    pushMember(league, club, m);
  }
  for (const [pid, cp] of Object.entries(CHAMP.players)) {
    const row = cp.s[String(season)];
    if (!row || players[pid] || !leagueClubs.CH.includes(row[0])) continue;
    const m = playerFromRecord(pid, cp, row[0], "CH", season, row[1], row[2], row[3], row[4]);
    players[m.id] = m;
    pushMember("CH", row[0], m);
  }
  for (const [pid, lp] of Object.entries(LEAGUES_DATA.players)) {
    const row = lp.s[String(season)];
    if (!row || players[pid]) continue;
    const league = row[0] as LeagueId;
    if (!leagueClubs[league]?.includes(row[1])) continue;
    const m = playerFromRecord(pid, lp, row[1], league, season, row[2], row[3], row[4], row[5]);
    players[m.id] = m;
    pushMember(league, row[1], m);
  }
  for (const league of ALL_LEAGUES)
    for (const club of leagueClubs[league])
      addSquad(club, league, byClub.get(`${league}|${club}`) ?? []);
  // Rest-of-world market: real players not placed in a simulated league.
  for (const rec of DATA.players) {
    if (players[rec.i]) continue;
    const row = rec.s[String(season)];
    if (row && row[2] >= 8) {
      const m = makePlayer(rec, "MARKET", "OUT", season, row[2], row[3], row[4], row[5]);
      m.marketClub = row[1];
      if (m.rating >= 64) players[m.id] = m;
    }
  }

  for (const league of ALL_LEAGUES) {
    const names = leagueClubs[league];
    const ranked = [...names].sort((a, b) => (strength.get(b) ?? 0) - (strength.get(a) ?? 0));
    for (const name of names) {
      if (clubs[name]) continue;
      const rank = ranked.indexOf(name) + 1;
      const tier = LEAGUE_TIER[league];
      clubs[name] = {
        name, league,
        balance: round2(rnd(1.5, 9) * Math.exp((tier - 3) * 0.9) * eraScale(season)),
        expectation: expectationFor(rank, league), confidence: 65,
        p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, formation: "4-4-2",
      };
    }
  }

  const fixtures = {} as Record<LeagueId, Fixture[][]>;
  for (const league of ALL_LEAGUES) fixtures[league] = makeFixtures(leagueClubs[league]);

  const career: Career = {
    version: 1, season, startSeason: season, week: 0, phase: "preseason",
    userClub, managerName, clubs, players, fixtures,
    xi: [], subs: [], formation: "4-4-2",
    inbox: [{ id: 1, season, week: 0,
      text: `Welcome to ${userClub}. The board expects: ${clubs[userClub]?.expectation}. Pre-season: pick your XI, work the market (bids take a week to answer), choose a youth prospect, then kick off.` }],
    news: [], youthChoice: makeYouthChoice(season), loansOut: 0,
    history: [], seasonsPlayed: 0, trophies: [], lastResults: null,
    clock: 0, pendingBids: [],
    mentality: "balanced", pressing: "normal", training: "normal",
    liveMatch: null, lastMatchEvents: [],
  };
  invalidateSquads();
  aiListPlayers(career);
  autoPick(career);
  startSeasonCups(career);
  initFinance(career);
  return career;
}

const CLUB_PRESTIGE: Record<string, number> = {
  Celtic: 5, Rangers: 5, Ajax: 4, "PSV Eindhoven": 4, "Feyenoord Rotterdam": 3.5,
  "AZ Alkmaar": 2, "FC Utrecht": 1.5, "Heart of Midlothian": 1.5, Aberdeen: 1.5,
};
function playerFromRecord(pid: string, rec: { n: string; c: string; d: string; p: string },
  club: string, league: LeagueId, season: number,
  apps: number, goals: number, assists: number | null, cs: number | null): MPlayer {
  const main = PLAYERS.get(pid);
  if (main) {
    const m = makePlayer(main, club, league, season, apps, goals, assists, cs);
    // No prestige bump: a rated overall already counts his club.
    m.potential = clamp(Math.max(m.potential, m.rating), m.rating, 96);
    return m;
  }
  const pos = rec.p as Pos;
  const age = season - Number(rec.d.slice(0, 4));
  const base = 54 + LEAGUE_TIER[league] * 2.4;
  const rating = clamp(Math.round(base + apps * 0.3 + goals * 0.5 + (CLUB_PRESTIGE[club] ?? 0) + rnd(-3, 3)), 44, 88);
  const potential = clamp(rating + (age < 23 ? irnd(1, 8) : 0), rating, 92);
  return {
    id: pid, name: rec.n, pos, dob: rec.d, nat: rec.c, club, rating, potential,
    value: valueFor(rating, age, potential, season), wage: wageFor(rating, league, season),
    form: 6.5, morale: irnd(58, 78), fitness: irnd(85, 100), injured: 0,
    contract: irnd(2, 5), apps: 0, goals: 0, assists: 0, cs: 0,
    seasonApps: 0, seasonGoals: 0, seasonAssists: 0,
  };
}

/** Compact serialization: the full ten-league world is ~1.75 MB raw,
 * over the save gateway limit. Round floats, drop zero/default
 * fields, and store fixtures as tuples. */
export function serializeCareer(c: Career): string {
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const players: Record<string, unknown> = {};
  for (const p of Object.values(c.players)) {
    const extra: Record<string, unknown> = {};
    if (p.marketClub) extra.marketClub = p.marketClub;
    if (p.lastClub) extra.lastClub = p.lastClub;
    if (p.injured) extra.injured = p.injured;
    if (p.loanFrom) extra.loanFrom = p.loanFrom;
    if (p.loanTo) extra.loanTo = p.loanTo;
    if (p.generated) extra.generated = 1;
    if (p.youth) extra.youth = 1;
    if (p.wantaway) extra.wantaway = 1;
    if (p.playedWeek != null) extra.playedWeek = p.playedWeek;
    if (p.listed) { extra.listed = 1; if (p.listReason) extra.listReason = p.listReason; }
    const stats = [p.apps, p.goals, p.assists, p.cs, p.seasonApps, p.seasonGoals, p.seasonAssists];
    players[p.id] = [p.name, p.pos, p.dob, p.nat, p.club, r1(p.rating), r1(p.potential),
      Math.round(p.value * 100) / 100, r1(p.wage), r1(p.form), Math.round(p.morale),
      Math.round(p.fitness), p.contract,
      stats.some((n) => n > 0) ? stats : null,
      Object.keys(extra).length ? extra : null];
  }
  const fixtures: Record<string, unknown> = {};
  for (const league of ALL_LEAGUES)
    fixtures[league] = (c.fixtures[league] ?? []).map((round) =>
      round.map((f) => [f.home, f.away, f.hg ?? null, f.ag ?? null]));
  return JSON.stringify({ ...c, players, fixtures, inbox: c.inbox.slice(0, 30) });
}
export function deserializeCareer(state: string): Career {
  const c = JSON.parse(state) as Career;
  for (const [id, raw] of Object.entries(c.players)) {
    if (!Array.isArray(raw)) continue; // phase-1 object format
    const [name, pos, dob, nat, club, rating, potential, value, wage, form,
      morale, fitness, contract, stats, extra] = raw as unknown as
      [string, Pos, string, string, string, number, number, number, number,
       number, number, number, number, number[] | null, Record<string, unknown> | null];
    c.players[id] = {
      id, name, pos, dob, nat, club, rating, potential, value, wage, form,
      morale, fitness, contract,
      injured: (extra?.injured as number) ?? 0,
      marketClub: extra?.marketClub as string | undefined,
      lastClub: extra?.lastClub as string | undefined,
      loanFrom: extra?.loanFrom as string | undefined,
      loanTo: extra?.loanTo as string | undefined,
      generated: !!extra?.generated, youth: !!extra?.youth,
      wantaway: !!extra?.wantaway, listed: !!extra?.listed,
      playedWeek: extra?.playedWeek as number | undefined,
      listReason: extra?.listReason as string | undefined,
      apps: stats?.[0] ?? 0, goals: stats?.[1] ?? 0, assists: stats?.[2] ?? 0,
      cs: stats?.[3] ?? 0, seasonApps: stats?.[4] ?? 0,
      seasonGoals: stats?.[5] ?? 0, seasonAssists: stats?.[6] ?? 0,
    };
  }
  for (const p of Object.values(c.players)) {
    p.apps = p.apps ?? 0; p.goals = p.goals ?? 0; p.assists = p.assists ?? 0;
    p.cs = p.cs ?? 0; p.seasonApps = p.seasonApps ?? 0;
    p.seasonGoals = p.seasonGoals ?? 0; p.seasonAssists = p.seasonAssists ?? 0;
    p.injured = p.injured ?? 0;
  }
  for (const league of ALL_LEAGUES) {
    const rounds = c.fixtures[league] as unknown as unknown[][];
    if (rounds?.[0]?.[0] && Array.isArray(rounds[0][0])) {
      c.fixtures[league] = (rounds as [string, string, number | null, number | null][][])
        .map((round) => round.map(([home, away, hg, ag]) =>
          ({ home, away, hg: hg ?? undefined, ag: ag ?? undefined })));
    }
  }
  return normalizeCareer(c);
}

/** Fill fields added after phase 1 so older saved careers still load. */
export function normalizeCareer(c: Career): Career {
  c.clock = c.clock ?? 0;
  c.pendingBids = c.pendingBids ?? [];
  c.mentality = c.mentality ?? "balanced";
  c.pressing = c.pressing ?? "normal";
  c.training = c.training ?? "normal";
  c.liveMatch = c.liveMatch ?? null;
  c.lastMatchEvents = c.lastMatchEvents ?? [];
  normalizeFinance(c);
  for (const league of ALL_LEAGUES) c.fixtures[league] = c.fixtures[league] ?? [];
  ensureCups(c);
  return c;
}

function makeFixtures(teams: string[]): Fixture[][] {
  const list = [...teams];
  if (list.length % 2) list.push("BYE");
  const n = list.length;
  const rounds: Fixture[][] = [];
  let rot = [...list];
  for (let r = 0; r < n - 1; r++) {
    const round: Fixture[] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = rot[i] as string, b = rot[n - 1 - i] as string;
      if (a !== "BYE" && b !== "BYE")
        round.push(r % 2 ? { home: b, away: a } : { home: a, away: b });
    }
    rounds.push(round);
    rot = [rot[0] as string, rot[n - 1] as string, ...rot.slice(1, n - 1)];
  }
  const second = rounds.map((round) => round.map((f) => ({ home: f.away, away: f.home })));
  return [...rounds, ...second];
}

let squadCache: { career: Career; map: Map<string, MPlayer[]> } | null = null;
/** Club powers already worked out, only while aiTransfers is running. Nothing
 *  they depend on changes in there except squads, which clear this too. */
let powerMemo: Map<string, number> | null = null;
export function invalidateSquads(): void { squadCache = null; powerMemo?.clear(); }
export const squadOf = (c: Career, club: string): MPlayer[] => {
  if (!squadCache || squadCache.career !== c) {
    const map = new Map<string, MPlayer[]>();
    for (const p of Object.values(c.players)) {
      if (p.loanTo) continue;
      const list = map.get(p.club);
      if (list) list.push(p); else map.set(p.club, [p]);
    }
    squadCache = { career: c, map };
  }
  return squadCache.map.get(club) ?? [];
};
export const clubStrength = (c: Career, club: string): number => {
  const top = squadOf(c, club).filter((p) => p.injured === 0)
    .sort((a, b) => b.rating - a.rating).slice(0, 11);
  return top.length ? top.reduce((s, p) => s + p.rating + (p.form - 6.5), 0) / top.length : 55;
};

/** How a player's condition reads to the manager. */
export const conditionLabel = (fitness: number): string =>
  fitness >= 92 ? "Fresh" : fitness >= 82 ? "Good" : fitness >= 70 ? "Tired"
  : fitness >= 58 ? "Jaded" : "Running on empty";
/** Effective strength right now: rating bent by form, morale, legs. */
export const effectiveRating = (p: MPlayer, energy?: number): number =>
  p.rating + (p.form - 6.5) * 1.1 + (p.morale - 65) * 0.02
  - (100 - (energy ?? p.fitness)) * 0.07;

export function autoPick(c: Career): void {
  const slots = formationSlots(c.formation);
  const squad = squadOf(c, c.userClub).filter((p) => p.injured === 0)
    .sort((a, b) => effectiveRating(b) - effectiveRating(a));
  const used = new Set<string>();
  c.xi = slots.map((pos) => {
    const pick = squad.find((p) => p.pos === pos && !used.has(p.id))
      ?? squad.find((p) => !used.has(p.id));
    if (pick) used.add(pick.id);
    return pick?.id ?? "";
  });
  c.subs = squad.filter((p) => !used.has(p.id)).slice(0, 6).map((p) => p.id);
}

function pickAI(c: Career, club: string): MPlayer[] {
  const slots = formationSlots(c.clubs[club]?.formation ?? "4-4-2");
  const squad = squadOf(c, club).filter((p) => p.injured === 0)
    .sort((a, b) => effectiveRating(b) - effectiveRating(a));
  const used = new Set<string>(); const xi: MPlayer[] = [];
  for (const pos of slots) {
    const pick = squad.find((p) => p.pos === pos && !used.has(p.id)) ?? squad.find((p) => !used.has(p.id));
    if (pick) { used.add(pick.id); xi.push(pick); }
  }
  return xi;
}
const teamRatings = (xi: MPlayer[], energy?: Record<string, number>) => {
  const avg = (ps: MPlayer[]) => ps.length ? ps.reduce((s, p) => s + effectiveRating(p, energy?.[p.id]), 0) / ps.length : 58;
  return {
    att: avg(xi.filter((p) => p.pos === "F" || p.pos === "M")),
    def: avg(xi.filter((p) => p.pos === "D" || p.pos === "G")),
    all: avg(xi),
  };
};

function simMatch(c: Career, f: Fixture): string {
  const homeXI = f.home === c.userClub ? c.xi.map((id) => c.players[id]).filter(Boolean) as MPlayer[] : pickAI(c, f.home);
  const awayXI = f.away === c.userClub ? c.xi.map((id) => c.players[id]).filter(Boolean) as MPlayer[] : pickAI(c, f.away);
  const H = teamRatings(homeXI), A = teamRatings(awayXI);
  let xgH = clamp(1.32 + (H.att - A.def) * 0.08 + 0.28, 0.15, 4.2);
  let xgA = clamp(1.18 + (A.att - H.def) * 0.08, 0.12, 4.0);
  // Your mentality/pressing shape quick-sim matches too, not just live.
  const attMult = c.mentality === "attacking" ? 1.24 : c.mentality === "defensive" ? 0.76 : 1;
  const defMult = c.mentality === "attacking" ? 1.2 : c.mentality === "defensive" ? 0.78 : 1;
  const pressAtt = c.pressing === "high" ? 1.1 : c.pressing === "low" ? 0.94 : 1;
  const pressDef = c.pressing === "high" ? 0.94 : c.pressing === "low" ? 1.05 : 1;
  if (f.home === c.userClub) { xgH *= attMult * pressAtt; xgA *= defMult * pressDef; }
  if (f.away === c.userClub) { xgA *= attMult * pressAtt; xgH *= defMult * pressDef; }
  f.hg = poisson(xgH); f.ag = poisson(xgA);
  f.scorers = [];
  const credit = (xi: MPlayer[], goals: number, conceded: number, club: string) => {
    for (const p of xi) {
      p.apps++; p.seasonApps++; p.playedWeek = c.week;
      const ageDrain = ageOf(p, c.season) >= 32 ? 4 : ageOf(p, c.season) <= 22 ? -2 : 0;
      const pressDrain = club === c.userClub
        ? (c.pressing === "high" ? 4 : c.pressing === "low" ? -2 : 0) : 0;
      p.fitness = clamp(p.fitness - irnd(10, 18) - ageDrain - pressDrain, 30, 100);
      if (conceded === 0 && (p.pos === "G" || p.pos === "D")) p.cs++;
      const won = (club === f.home && (f.hg ?? 0) > (f.ag ?? 0)) || (club === f.away && (f.ag ?? 0) > (f.hg ?? 0));
      const lost = (club === f.home && (f.hg ?? 0) < (f.ag ?? 0)) || (club === f.away && (f.ag ?? 0) < (f.hg ?? 0));
      p.form = clamp(p.form + (won ? 0.14 : lost ? -0.14 : 0.02) + rnd(-0.12, 0.12), 5.2, 8.6);
      p.morale = clamp(p.morale + (won ? 3 : lost ? -3 : 0.5), 5, 99);
      const injuryP = 0.016 * (p.fitness < 60 ? 1.9 : 1)
        * (club === c.userClub && c.training === "intense" ? 1.35 : 1)
        * (club === c.userClub ? 1 - injuryCut(c.staff) : 1);
      if (Math.random() < injuryP) {
        p.injured = Math.random() < 0.12 ? irnd(10, 28) : irnd(1, 6);
        if (club === c.userClub) p.injured = Math.max(1, Math.round(p.injured * (1 - durationCut(c.staff))));
        if (p.injured >= 10 && Math.random() < 0.5) {
          p.potential = Math.max(p.rating - 4, p.potential - irnd(2, 6));
          if (club === c.userClub) pushInbox(c, `Bad news: ${p.name} is out for around ${p.injured} weeks. A serious one — it may stall his development.`);
        } else if (club === c.userClub) {
          pushInbox(c, `${p.name} picked up a knock and misses about ${p.injured} week${p.injured > 1 ? "s" : ""}.`);
        }
      }
    }
    const weights = xi.map((p) => p.pos === "F" ? 10 + p.rating / 6 : p.pos === "M" ? 4.5 : p.pos === "D" ? 1.2 : 0.05);
    for (let g = 0; g < goals; g++) {
      let total = weights.reduce((s, w) => s + w, 0), roll = Math.random() * total, scorer = xi[10] ?? xi[0];
      for (let i = 0; i < xi.length; i++) { roll -= weights[i] as number; if (roll <= 0) { scorer = xi[i]; break; } }
      if (scorer) {
        scorer.goals++; scorer.seasonGoals++; scorer.form = clamp(scorer.form + 0.25, 5.2, 8.6);
        f.scorers?.push(`${scorer.name} (${club})`);
        const mates = xi.filter((p) => p !== scorer && p.pos !== "G");
        const assister = mates[irnd(0, Math.max(0, mates.length - 1))];
        if (assister && Math.random() < 0.72) { assister.assists++; assister.seasonAssists++; }
      }
    }
  };
  credit(homeXI, f.hg, f.ag, f.home);
  credit(awayXI, f.ag, f.hg, f.away);
  const hc = c.clubs[f.home], ac = c.clubs[f.away];
  if (hc && ac) {
    hc.p++; ac.p++; hc.gf += f.hg; hc.ga += f.ag; ac.gf += f.ag; ac.ga += f.hg;
    if (f.hg > f.ag) { hc.w++; ac.l++; hc.pts += 3; }
    else if (f.hg < f.ag) { ac.w++; hc.l++; ac.pts += 3; }
    else { hc.d++; ac.d++; hc.pts++; ac.pts++; }
  }
  return `${f.home} ${f.hg}-${f.ag} ${f.away}`;
}

let inboxSeq = 1000;
export function pushInbox(c: Career, text: string, offer?: InboxItem["offer"], counter?: InboxItem["counter"]): void {
  c.inbox.unshift({ id: inboxSeq++, season: c.season, week: c.week, text, offer, counter });
  c.inbox = c.inbox.slice(0, 60);
}
export const tableOf = (c: Career, league: LeagueId): MClub[] =>
  Object.values(c.clubs).filter((x) => x.league === league)
    .sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf || a.name.localeCompare(b.name));

function develop(c: Career): void {
  for (const p of Object.values(c.players)) {
    if (p.club === "MARKET" || p.club === "OUT") continue;
    const age = ageOf(p, c.season);
    const club = c.clubs[p.club];
    const leagueBoost = club && club.league !== "OUT" ? (LEAGUE_TIER[club.league] - 3.4) * 0.03 : 0;
    const playing = p.seasonApps >= Math.max(3, c.week * 0.45);
    let delta = 0;
    if (age <= 23 && p.rating < p.potential)
      delta = (playing ? rnd(0.05, 0.42) : rnd(-0.08, 0.06)) + leagueBoost + (p.form - 6.5) * 0.05;
    else if (age <= 28 && p.rating < p.potential)
      delta = playing ? rnd(0, 0.16) : rnd(-0.1, 0);
    else if (age >= 33) delta = -rnd(0.08, 0.34);
    else if (age >= 30) delta = -rnd(0.02, 0.16);
    if (p.injured > 6) delta -= 0.12;
    if (p.club === c.userClub && age <= 28)
      delta += c.training === "intense" ? 0.05 : c.training === "light" ? -0.03 : 0;
    if (p.fitness < 55) delta -= 0.04; // flogged players stall
    if (p.club === c.userClub && c.staff) {
      // Coaching: your own players gain a little more and lose a little less.
      if (delta > 0) delta *= 1 + devBonus(c.staff, p.pos);
      else if (delta < 0) delta *= 1 - declineCut(c.staff);
    }
    if (club && club.p > 8) {
      const pos = tableOf(c, club.league as LeagueId).findIndex((x) => x.name === club.name) + 1;
      const size = LEAGUE_SIZES[club.league as LeagueId];
      if (pos <= 4) delta += 0.035; else if (pos > size - 4) delta -= 0.045;
    }
    p.rating = clamp(round2(p.rating + delta), 42, 96);
    p.value = valueFor(p.rating, age, p.potential, c.season);
    if (p.wantaway) p.morale = clamp(p.morale - 1.5, 5, 99);
    // Frozen out: good players who never play sour on the club.
    if (p.club === c.userClub && c.week > 10 && p.seasonApps < c.week * 0.18 && age <= 30 && p.rating >= 68) {
      p.morale = clamp(p.morale - 2.2, 5, 99);
      if (p.morale < 38 && !p.wantaway && Math.random() < 0.3) {
        p.wantaway = true;
        pushInbox(c, `${p.name} is fed up with not playing and wants a move. Play him, loan him, or sell him.`);
      }
    }
  }
}

function weeklyFinances(c: Career): void { weeklyFinance(c); }

function boardTarget(club: MClub, league: LeagueId): number {
  const size = LEAGUE_SIZES[league];
  return club.expectation === "Title challenge" || club.expectation === "Automatic promotion" ? 2
    : club.expectation === "European places" || club.expectation === "Play-offs" ? Math.ceil(size * 0.3)
    : club.expectation === "Mid-table" ? Math.floor(size * 0.55) : size - 3;
}

function boardCheck(c: Career): void {
  const club = c.clubs[c.userClub];
  if (!club || club.p < 8) return;
  const league = club.league as LeagueId;
  const pos = tableOf(c, league).findIndex((x) => x.name === club.name) + 1;
  const diff = boardTarget(club, league) - pos;
  club.confidence = clamp(Math.round(club.confidence + diff * 0.20 + (52 - club.confidence) * 0.02 + rnd(-1, 1)), 0, 100);
  if (club.confidence <= 18 && club.p >= 12)
    pushInbox(c, `The board are losing patience. Confidence is at ${club.confidence}%. Results must improve, and quickly.`);
  if (club.confidence <= 6 && club.p >= 20) {
    c.phase = "sacked";
    pushInbox(c, `The board have sacked you. Confidence fell to ${club.confidence}% with the side ${pos}${pos === 1 ? "st" : pos === 2 ? "nd" : pos === 3 ? "rd" : "th"} and the brief was ${club.expectation.toLowerCase()}.`);
  }
}

/** End-of-season reckoning: a relegated or badly missed brief ends the spell. */
function boardSeasonReview(c: Career, userPos: number, userLeague: LeagueId): void {
  const club = c.clubs[c.userClub];
  if (!club || c.phase === "sacked") return;
  const size = LEAGUE_SIZES[userLeague];
  const relegated = userLeague === "PL" || userLeague === "CH" || userLeague === "L1" || userLeague === "L2"
    ? userPos > size - (PROMOTION[userLeague]?.down ?? 3)
    : userPos > size - 2;
  const missed = userPos >= boardTarget(club, userLeague) + 5;
  if ((relegated && club.confidence < 22) || (missed && club.confidence < 16) || club.confidence <= 8) {
    c.phase = "sacked";
    pushInbox(c, relegated
      ? `Relegation ends your spell. The board dismiss you after a ${userPos}${userPos === 1 ? "st" : userPos === 2 ? "nd" : userPos === 3 ? "rd" : "th"}-place finish.`
      : `The board have sacked you after a ${userPos}${userPos === 1 ? "st" : userPos === 2 ? "nd" : userPos === 3 ? "rd" : "th"}-place finish. The brief was ${club.expectation.toLowerCase()}.`);
  }
}

/** Sim every fixture this week except, optionally, the user's live one. */
function simWeekFixtures(c: Career, skip?: Fixture): { lines: string[]; userLine: string } {
  const lines: string[] = [];
  let userLine = "";
  for (const league of ALL_LEAGUES) {
    const round = c.fixtures[league][c.week];
    if (!round) continue;
    for (const f of round) {
      if (skip && f === skip) continue;
      if (f.hg != null) { // user's live match, already played
        const line = `${f.home} ${f.hg}-${f.ag} ${f.away}`;
        if (f.home === c.userClub || f.away === c.userClub) userLine = line;
        lines.push(line);
        continue;
      }
      const line = simMatch(c, f);
      if (f.home === c.userClub || f.away === c.userClub) userLine = line;
      lines.push(line);
    }
  }
  return { lines, userLine };
}

/** Everything that happens once a matchweek is complete: recovery,
 * finances, development, windows, board, season end. */
function postWeek(c: Career, lines: string[]): void {
  c.lastResults = { league: c.clubs[c.userClub]?.league as LeagueId, lines };
  const playedWeek = c.week;
  c.week++;
  for (const p of Object.values(c.players)) {
    if (p.injured > 0) {
      p.injured--;
      p.fitness = clamp(p.fitness - 2, 45, 100); // match sharpness fades
    } else {
      // Legs recover between matches: starters slower, rested men
      // quickly. Light training speeds it up, intense slows it down
      // (but sharpens development — see develop()).
      const played = p.playedWeek === playedWeek;
      let rec = played ? irnd(11, 17) : irnd(17, 26);
      if (p.club === c.userClub)
        rec += (c.training === "light" ? 5 : c.training === "intense" ? -4 : 0) + recoveryBonus(c.staff);
      if (ageOf(p, c.season) >= 32) rec -= 3;
      p.fitness = clamp(p.fitness + rec, 35, 100);
    }
    if (p.loanTo) { // loan development: minutes elsewhere
      p.seasonApps += Math.random() < 0.8 ? 1 : 0;
      if (ageOf(p, c.season) <= 23 && p.rating < p.potential)
        p.rating = clamp(round2(p.rating + rnd(0.02, 0.2)), 42, 96);
    }
  }
  weeklyFinances(c);
  if (c.week % 4 === 0) develop(c);
  if (c.week === 20) { c.phase = "january"; januaryWindow(c); }
  boardCheck(c);
  const total = Math.max(...ALL_LEAGUES.map((l) => c.fixtures[l]?.length ?? 0));
  // A last-week sacking still has to close the season, or history never records.
  if (c.week >= total && (c.phase === "season" || c.phase === "sacked" || c.phase === "january")) endSeason(c);
}

function repairXI(c: Career): void {
  const valid = c.xi.filter((id) => c.players[id] && c.players[id]?.club === c.userClub && c.players[id]?.injured === 0);
  if (valid.length < 11) autoPick(c);
}

/** Quick-sim one matchweek in every league. Returns user result line. */
export function playWeek(c: Career): string {
  if (c.liveMatch) return "Finish the live match first.";
  if (c.phase === "preseason" || c.phase === "january") c.phase = "season";
  if (c.phase !== "season") return "";
  const cupLine = cupSlot(c);
  if (cupLine !== null) return cupLine;
  repairXI(c);
  c.clock++;
  resolveBids(c);
  const { lines, userLine } = simWeekFixtures(c);
  postWeek(c, lines);
  return userLine;
}

// ---------- live matchday ----------
// Watch your match in 15-minute phases. Between phases you can change
// mentality/pressing and make substitutions. Energy drains by
// position, age and how hard you press; tired players make mistakes,
// pick up injuries and get overrun late on.
export const userFixture = (c: Career): Fixture | undefined => {
  const cupFx = userCupFixture(c);
  if (cupFx) return cupFx;
  const league = c.clubs[c.userClub]?.league;
  if (!league || league === "OUT") return undefined;
  return c.fixtures[league][c.week]
    ?.find((f) => f.home === c.userClub || f.away === c.userClub);
};

export function startLiveMatch(c: Career): string {
  if (c.liveMatch) return "You're already in a match.";
  if (c.phase === "preseason" || c.phase === "january") c.phase = "season";
  if (c.phase !== "season") return "No match to play right now.";
  const cupStart = startCupLive(c);
  if (cupStart) return cupStart;
  const f = userFixture(c);
  if (!f) return "No fixture for your club this week — quick-sim the week instead.";
  repairXI(c);
  c.clock++;
  resolveBids(c);
  const userHome = f.home === c.userClub;
  const opp = userHome ? f.away : f.home;
  const oppXI = pickAI(c, opp);
  const oppIds = new Set(oppXI.map((p) => p.id));
  const oppBench = squadOf(c, opp).filter((p) => p.injured === 0 && !oppIds.has(p.id))
    .sort((a, b) => effectiveRating(b) - effectiveRating(a)).slice(0, 6);
  const bench = c.subs.filter((id) => c.players[id] && c.players[id]?.injured === 0
    && c.players[id]?.club === c.userClub);
  const energy: Record<string, number> = {};
  for (const id of [...c.xi, ...bench]) {
    const p = c.players[id]; if (p) energy[id] = clamp(p.fitness, 35, 100);
  }
  for (const p of [...oppXI, ...oppBench]) energy[p.id] = clamp(p.fitness, 35, 100);
  c.liveMatch = {
    league: c.clubs[c.userClub]?.league as LeagueId,
    home: f.home, away: f.away, userHome,
    minute: 0, hg: 0, ag: 0,
    subsUsed: 0, maxSubs: c.season >= 2020 ? 5 : 3,
    userXI: [...c.xi], userBench: bench,
    oppXI: oppXI.map((p) => p.id), oppBench: oppBench.map((p) => p.id),
    appeared: [...c.xi, ...oppXI.map((p) => p.id)], energy,
    events: [{ minute: 0, kind: "info",
      text: `Kick-off: ${f.home} v ${f.away}. You're set up ${c.formation}, ${c.mentality}, ${c.pressing} press.` }],
    scorers: [], injuredIds: [], oppSubsDone: 0,
  };
  return `Kick-off at ${f.home}.`;
}

const CHANCE_LINES = [
  (n: string) => `${n} drags it wide from a good position.`,
  (n: string) => `${n} forces a sharp save low to the keeper's right.`,
  (n: string) => `${n} heads over from the corner.`,
  (n: string) => `${n} curls one inches past the post.`,
  (n: string) => `Blocked! ${n}'s shot is charged down in the box.`,
  (n: string) => `${n} breaks through but the keeper stands tall.`,
];
const GOAL_LINES = [
  (n: string) => `GOAL! ${n} finishes it off.`,
  (n: string) => `GOAL! ${n} buries it — no chance for the keeper.`,
  (n: string) => `GOAL! ${n} rises highest and heads home.`,
  (n: string) => `GOAL! ${n} slides it into the corner.`,
];

function liveStrengths(c: Career, lm: LiveMatch) {
  const userPlayers = lm.userXI.map((id) => c.players[id]).filter(Boolean) as MPlayer[];
  const oppPlayers = lm.oppXI.map((id) => c.players[id]).filter(Boolean) as MPlayer[];
  const U = teamRatings(userPlayers, lm.energy);
  const O = teamRatings(oppPlayers, lm.energy);
  const userGoals = lm.userHome ? lm.hg : lm.ag;
  const oppGoals = lm.userHome ? lm.ag : lm.hg;
  // Your dials: attacking creates more and concedes more; pressing
  // wins it back high but burns legs (drain handled per minute).
  let userAtt = c.mentality === "attacking" ? 1.24 : c.mentality === "defensive" ? 0.76 : 1;
  let userDef = c.mentality === "attacking" ? 1.2 : c.mentality === "defensive" ? 0.78 : 1;
  if (c.pressing === "high") { userAtt *= 1.1; userDef *= 0.94; }
  if (c.pressing === "low") { userAtt *= 0.94; userDef *= 1.05; }
  // The opposition reacts to the score, especially late.
  let oppAtt = 1, oppDef = 1;
  if (lm.minute >= 60) {
    if (oppGoals < userGoals) { oppAtt = 1.25; oppDef = 1.18; }
    else if (oppGoals > userGoals) { oppAtt = 0.8; oppDef = 0.85; }
  }
  const xgUser = clamp((1.25 + (U.att - O.def) * 0.08 + (lm.userHome ? 0.28 : 0)) * userAtt * oppDef, 0.1, 4.4);
  const xgOpp = clamp((1.25 + (O.att - U.def) * 0.08 + (lm.userHome ? 0 : 0.28)) * oppAtt * userDef, 0.1, 4.4);
  return { xgUser, xgOpp, userPlayers, oppPlayers };
}

function pickScorer(xi: MPlayer[], energy: Record<string, number>): MPlayer | undefined {
  const weights = xi.map((p) => (p.pos === "F" ? 10 + p.rating / 6 : p.pos === "M" ? 4.5 : p.pos === "D" ? 1.2 : 0.05)
    * clamp((energy[p.id] ?? 80) / 85, 0.45, 1.15));
  let roll = Math.random() * weights.reduce((s, w) => s + w, 0);
  for (let i = 0; i < xi.length; i++) { roll -= weights[i] as number; if (roll <= 0) return xi[i]; }
  return xi[xi.length - 1];
}

function drainEnergy(c: Career, lm: LiveMatch, ids: string[], isUser: boolean): void {
  for (const id of ids) {
    const p = c.players[id];
    if (!p) continue;
    let d = p.pos === "G" ? 0.07 : p.pos === "D" ? 0.33 : p.pos === "M" ? 0.44 : 0.4;
    const age = ageOf(p, c.season);
    if (age >= 32) d *= 1.18; else if (age <= 22) d *= 0.92;
    if (isUser) {
      if (c.pressing === "high") d *= 1.28; else if (c.pressing === "low") d *= 0.85;
      if (c.mentality === "attacking") d *= 1.1; else if (c.mentality === "defensive") d *= 0.93;
    }
    if (lm.injuredIds.includes(id)) d *= 1.8;
    lm.energy[id] = clamp((lm.energy[id] ?? p.fitness) - d * rnd(0.85, 1.15), 25, 100);
  }
}

function oppAutoSub(c: Career, lm: LiveMatch): void {
  const tired = [...lm.oppXI]
    .filter((id) => c.players[id]?.pos !== "G")
    .sort((a, b) => (lm.energy[a] ?? 80) - (lm.energy[b] ?? 80))[0];
  if (!tired) return;
  const off = c.players[tired];
  const onId = lm.oppBench.find((id) => c.players[id]?.pos === off?.pos) ?? lm.oppBench[0];
  if (!off || !onId) return;
  const on = c.players[onId];
  lm.oppXI = lm.oppXI.map((id) => id === tired ? onId : id);
  lm.oppBench = lm.oppBench.filter((id) => id !== onId);
  lm.appeared.push(onId);
  lm.events.push({ minute: lm.minute, kind: "sub", side: "opp",
    text: `${lm.minute}' Opposition change: ${on?.name} on for ${off.name}.` });
}

/** Play the next phase of the live match (default 15 minutes). At 90
 * the result is banked, the rest of the week sims, and the week ends. */
export function advanceLiveMatch(c: Career, minutes = 15): string {
  const lm = c.liveMatch;
  if (!lm) return "";
  const target = Math.min(90, lm.minute + minutes);
  let userChances = 0, oppChances = 0;
  while (lm.minute < target) {
    lm.minute++;
    const { xgUser, xgOpp, userPlayers, oppPlayers } = liveStrengths(c, lm);
    const roll = (xg: number) => Math.random() < xg / 90;
    const chanceRoll = (xg: number) => Math.random() < (xg / 90) * 2.4;
    if (roll(xgUser)) {
      const scorer = pickScorer(userPlayers, lm.energy);
      if (scorer) {
        if (lm.userHome) lm.hg++; else lm.ag++;
        const mates = userPlayers.filter((p) => p !== scorer && p.pos !== "G");
        const assister = Math.random() < 0.72 ? mates[irnd(0, Math.max(0, mates.length - 1))] : undefined;
        lm.scorers.push({ playerId: scorer.id, club: c.userClub, minute: lm.minute, assistId: assister?.id });
        lm.events.push({ minute: lm.minute, kind: "goal", side: "user",
          text: `${lm.minute}' ${GOAL_LINES[irnd(0, GOAL_LINES.length - 1)]?.(scorer.name)} ${lm.home} ${lm.hg}-${lm.ag} ${lm.away}.` });
      }
    } else if (chanceRoll(xgUser)) {
      const p = pickScorer(userPlayers, lm.energy);
      if (p) lm.events.push({ minute: lm.minute, kind: "chance", side: "user",
        text: `${lm.minute}' ${CHANCE_LINES[irnd(0, CHANCE_LINES.length - 1)]?.(p.name)}` });
    }
    if (roll(xgOpp)) {
      const scorer = pickScorer(oppPlayers, lm.energy);
      if (scorer) {
        if (lm.userHome) lm.ag++; else lm.hg++;
        const mates = oppPlayers.filter((p) => p !== scorer && p.pos !== "G");
        const assister = Math.random() < 0.72 ? mates[irnd(0, Math.max(0, mates.length - 1))] : undefined;
        lm.scorers.push({ playerId: scorer.id, club: lm.userHome ? lm.away : lm.home, minute: lm.minute, assistId: assister?.id });
        lm.events.push({ minute: lm.minute, kind: "goal", side: "opp",
          text: `${lm.minute}' ${GOAL_LINES[irnd(0, GOAL_LINES.length - 1)]?.(scorer.name)} ${lm.home} ${lm.hg}-${lm.ag} ${lm.away}.` });
      }
    } else if (chanceRoll(xgOpp)) {
      const p = pickScorer(oppPlayers, lm.energy);
      if (p) lm.events.push({ minute: lm.minute, kind: "chance", side: "opp",
        text: `${lm.minute}' ${CHANCE_LINES[irnd(0, CHANCE_LINES.length - 1)]?.(p.name)}` });
    }
    // Injuries: tired legs and intense training raise the risk.
    for (const [ids, isUser] of [[lm.userXI, true], [lm.oppXI, false]] as [string[], boolean][]) {
      for (const id of ids) {
        if (lm.injuredIds.includes(id)) continue;
        const e = lm.energy[id] ?? 80;
        const pInj = 0.00016 * (e < 55 ? 2.4 : e < 68 ? 1.5 : 1)
          * (isUser && c.training === "intense" ? 1.3 : 1);
        if (Math.random() < pInj) {
          lm.injuredIds.push(id);
          const p = c.players[id];
          lm.events.push({ minute: lm.minute, kind: "injury", side: isUser ? "user" : "opp",
            text: `${lm.minute}' ${p?.name} is down hurt${isUser ? " — he needs to come off" : ""}.` });
        }
      }
    }
    // Bookings and big tackles bring the feed to life. They don't change the result. Cup ties
    // settle their own bookings and bans after the match, so none are shown for those.
    for (const [ps, side] of [[userPlayers, "user"], [oppPlayers, "opp"]] as [MPlayer[], "user" | "opp"][]) {
      const out = ps.filter((p) => p.pos !== "G" && !lm.injuredIds.includes(p.id));
      if (!lm.cup && Math.random() < 0.018) {
        const p = out[irnd(0, out.length - 1)];
        if (p && !lm.events.some((e) => e.kind === "card" && e.text.includes(p.name)))
          lm.events.push({ minute: lm.minute, kind: "card", side, text: `${lm.minute}' ${p.name} is booked for a late challenge.` });
      }
      if (Math.random() < 0.016) {
        const ds = out.filter((p) => p.pos !== "F"), p = ds[irnd(0, ds.length - 1)];
        if (p) lm.events.push({ minute: lm.minute, kind: "tackle", side, text: `${lm.minute}' ${p.name} wins it back with a great tackle.` });
      }
    }
    drainEnergy(c, lm, lm.userXI, true);
    drainEnergy(c, lm, lm.oppXI, false);
    if ((lm.minute === 62 || lm.minute === 76) && lm.oppSubsDone < 3) {
      lm.oppSubsDone++;
      oppAutoSub(c, lm);
    }
    if (lm.minute === 45)
      lm.events.push({ minute: 45, kind: "info",
        text: `Half-time: ${lm.home} ${lm.hg}-${lm.ag} ${lm.away}.` });
  }
  if (lm.minute >= 90) return finishLiveMatch(c);
  // A mood line for each phase. Stepping minute by minute adds one only at the quarter hours,
  // so the feed does not fill with the same remark.
  if (minutes >= 5 || lm.minute % 15 === 0) {
    const since = lm.minute - 15;
    for (const e of lm.events) {
      if (e.kind !== "chance" || e.minute <= since) continue;
      if (e.side === "user") userChances++; else oppChances++;
    }
    const tired = lm.userXI.filter((id) => (lm.energy[id] ?? 80) < 62)
      .map((id) => c.players[id]?.name).filter(Boolean);
    const mood = userChances > oppChances + 1 ? "You're on top — keep the pressure on."
      : oppChances > userChances + 1 ? "You're being pushed back. Fresh legs or a shape change?"
      : "Evenly poised.";
    lm.events.push({ minute: lm.minute, kind: "info",
      text: `${lm.minute}' ${mood}${tired.length ? ` Running low: ${tired.join(", ")}.` : ""}` });
  }
  return `${lm.minute}' ${lm.home} ${lm.hg}-${lm.ag} ${lm.away}`;
}

/** Two-step team-management swap: pick any player in the XI, on the
 * bench or in the reserves, then pick who he swaps with. Handles
 * XI<->XI (positional), XI<->bench, XI<->reserves, bench<->reserves. */
export function swapSquadPlayers(c: Career, aId: string, bId: string): string {
  const a = c.players[aId], b = c.players[bId];
  if (!a || !b || aId === bId) return "";
  if (a.club !== c.userClub || b.club !== c.userClub || a.loanTo || b.loanTo)
    return "Both players must be in your squad.";
  const loc = (id: string) => {
    const xi = c.xi.indexOf(id);
    if (xi >= 0) return { kind: "xi" as const, idx: xi };
    const sub = c.subs.indexOf(id);
    if (sub >= 0) return { kind: "subs" as const, idx: sub };
    return { kind: "reserves" as const, idx: -1 };
  };
  const la = loc(aId), lb = loc(bId);
  const intoXI = (p: MPlayer, dest: ReturnType<typeof loc>) =>
    dest.kind === "xi" && p.injured > 0;
  if (intoXI(a, lb) || intoXI(b, la))
    return `${(intoXI(a, lb) ? a : b).name} is injured and can't start.`;
  const place = (id: string, dest: ReturnType<typeof loc>) => {
    if (dest.kind === "xi") c.xi[dest.idx] = id;
    else if (dest.kind === "subs") c.subs[dest.idx] = id;
    // reserves are implicit: simply absent from xi/subs
  };
  // Clear both first so reserve swaps don't leave duplicates.
  if (la.kind !== "reserves") place("", la);
  if (lb.kind !== "reserves") place("", lb);
  place(aId, lb);
  place(bId, la);
  c.xi = c.xi.filter(Boolean);
  c.subs = c.subs.filter(Boolean).slice(0, 6);
  const slots = formationSlots(c.formation);
  const fitNote = (p: MPlayer, dest: ReturnType<typeof loc>) =>
    dest.kind === "xi" && slots[dest.idx] !== p.pos
      ? ` ${p.name} will be playing out of position (${POS_NAME[p.pos]} at ${POS_NAME[slots[dest.idx] as Pos]}).`
      : "";
  const where = (dest: ReturnType<typeof loc>) =>
    dest.kind === "xi" ? "starts" : dest.kind === "subs" ? "goes to the bench" : "drops to the reserves";
  return `${a.name} ${where(lb)}, ${b.name} ${where(la)}.${fitNote(a, lb)}${fitNote(b, la)}`;
}
const POS_NAME: Record<Pos, string> = { G: "GK", D: "DEF", M: "MID", F: "FWD" };

export function makeLiveSub(c: Career, offId: string, onId: string): string {
  const lm = c.liveMatch;
  if (!lm) return "";
  if (lm.subsUsed >= lm.maxSubs) return `All ${lm.maxSubs} substitutions used.`;
  if (!lm.userXI.includes(offId) || !lm.userBench.includes(onId)) return "That change isn't available.";
  const off = c.players[offId], on = c.players[onId];
  if (!off || !on) return "";
  lm.userXI = lm.userXI.map((id) => id === offId ? onId : id);
  lm.userBench = lm.userBench.filter((id) => id !== onId);
  lm.appeared.push(onId);
  lm.subsUsed++;
  on.morale = clamp(on.morale + 2, 5, 99);
  if (lm.minute < 60 && !lm.injuredIds.includes(offId))
    off.morale = clamp(off.morale - 2, 5, 99);
  lm.events.push({ minute: lm.minute, kind: "sub", side: "user",
    text: `${lm.minute}' Substitution: ${on.name} on for ${off.name} (${lm.maxSubs - lm.subsUsed} left).` });
  return `${on.name} on for ${off.name}.`;
}

export function setTactics(c: Career, mentality?: Mentality, pressing?: Pressing): string {
  if (mentality) c.mentality = mentality;
  if (pressing) c.pressing = pressing;
  const msg = `Set up ${c.mentality}, ${c.pressing} press.`;
  if (c.liveMatch)
    c.liveMatch.events.push({ minute: c.liveMatch.minute, kind: "info",
      text: `${c.liveMatch.minute}' Touchline change: ${msg}` });
  return msg;
}

function finishLiveMatch(c: Career): string {
  const lm = c.liveMatch;
  if (!lm) return "";
  if (lm.cup) return finishCupLive(c);
  lm.events.push({ minute: 90, kind: "info",
    text: `Full time: ${lm.home} ${lm.hg}-${lm.ag} ${lm.away}.` });
  const f = c.fixtures[lm.league][c.week]
    ?.find((x) => x.home === lm.home && x.away === lm.away);
  if (f) {
    f.hg = lm.hg; f.ag = lm.ag;
    f.scorers = lm.scorers.map((s) => `${c.players[s.playerId]?.name ?? "?"} (${s.club}) ${s.minute}'`);
  }
  const userGoals = lm.userHome ? lm.hg : lm.ag;
  const oppGoals = lm.userHome ? lm.ag : lm.hg;
  for (const id of new Set(lm.appeared)) {
    const p = c.players[id];
    if (!p) continue;
    const isUser = p.club === c.userClub;
    const conceded = isUser ? oppGoals : userGoals;
    const won = isUser ? userGoals > oppGoals : oppGoals > userGoals;
    const lost = isUser ? userGoals < oppGoals : oppGoals < userGoals;
    p.apps++; p.seasonApps++; p.playedWeek = c.week;
    p.fitness = clamp(Math.round(lm.energy[id] ?? p.fitness), 25, 100);
    if (conceded === 0 && (p.pos === "G" || p.pos === "D")) p.cs++;
    p.form = clamp(p.form + (won ? 0.16 : lost ? -0.16 : 0.02) + rnd(-0.1, 0.1), 5.2, 8.6);
    p.morale = clamp(p.morale + (won ? 4 : lost ? -4 : 0.5), 5, 99);
    if (lm.injuredIds.includes(id)) {
      p.injured = Math.random() < 0.1 ? irnd(8, 24) : irnd(1, 5);
      if (p.injured >= 8 && Math.random() < 0.5)
        p.potential = Math.max(p.rating - 4, p.potential - irnd(2, 6));
      if (isUser) pushInbox(c, `${p.name} came off injured against ${lm.userHome ? lm.away : lm.home} — out for about ${p.injured} week${p.injured > 1 ? "s" : ""}.`);
    }
  }
  for (const s of lm.scorers) {
    const scorer = c.players[s.playerId];
    if (scorer) { scorer.goals++; scorer.seasonGoals++; scorer.form = clamp(scorer.form + 0.25, 5.2, 8.6); }
    const assister = s.assistId ? c.players[s.assistId] : undefined;
    if (assister) { assister.assists++; assister.seasonAssists++; }
  }
  const hc = c.clubs[lm.home], ac = c.clubs[lm.away];
  if (hc && ac) {
    hc.p++; ac.p++; hc.gf += lm.hg; hc.ga += lm.ag; ac.gf += lm.ag; ac.ga += lm.hg;
    if (lm.hg > lm.ag) { hc.w++; ac.l++; hc.pts += 3; }
    else if (lm.hg < lm.ag) { ac.w++; hc.l++; ac.pts += 3; }
    else { hc.d++; ac.d++; hc.pts++; ac.pts++; }
  }
  c.lastMatchEvents = lm.events;
  c.liveMatch = null;
  // Results from elsewhere come in, then the week closes.
  const { lines } = simWeekFixtures(c);
  postWeek(c, lines);
  return `Full time: ${lm.home} ${lm.hg}-${lm.ag} ${lm.away}`;
}

export function simTo(c: Career, targetWeek: number): void {
  let guard = 0;
  while (c.week < targetWeek && c.phase !== "review" && c.phase !== "sacked" && guard++ < 140) {
    if (c.phase === "january") c.phase = "season";
    if (c.phase === "preseason") c.phase = "season";
    playWeek(c);
  }
}

// ---------- transfers ----------
// Nothing is instant: a bid lodged this week is answered next week.
// Clubs may counter; players agree wages and contract length as part
// of the deal, and can still refuse.
const leagueRank = (l: LeagueId | "OUT") => l === "OUT" ? 3.8 : LEAGUE_TIER[l];
let bidSeq = 5000;
const POS_CAP: Record<Pos, number> = { G: 3, D: 11, M: 11, F: 8 };
const POS_MIN: Record<Pos, number> = { G: 2, D: 6, M: 6, F: 3 };
const POS_STARTERS: Record<Pos, number> = { G: 1, D: 4, M: 4, F: 2 };

const FOREIGN_POWER: Record<string, number> = {
  "Real Madrid": 5.4, Barcelona: 5.35, "Bayern Munich": 5.25, Juventus: 5.25, Inter: 5.15,
  Milan: 5.15, PSG: 5.05, "Atlético Madrid": 4.95, Dortmund: 4.9, "AC Milan": 5.15,
  "Man Utd": 5.35, Arsenal: 5.25, Liverpool: 5.2, Chelsea: 5.15, "Man City": 5.05,
};
function marketPower(name: string | undefined): number {
  if (!name || name === "Free agent" || name === "abroad") return 3.5;
  return FOREIGN_POWER[name] ?? 4.15;
}
function playerLeague(c: Career, p: MPlayer): LeagueId | "OUT" {
  if (p.club === "MARKET" || !c.clubs[p.club]) return "OUT";
  return (c.clubs[p.club]?.league ?? "OUT") as LeagueId | "OUT";
}
function playerPower(c: Career, p: MPlayer): number {
  if (p.club === "MARKET" || !c.clubs[p.club]) {
    if (p.marketClub === "Free agent" && p.lastClub) return Math.max(marketPower(p.lastClub), c.clubs[p.lastClub] ? clubPower(c, p.lastClub) : 3.5);
    return marketPower(p.marketClub);
  }
  if (c.clubs[p.club]?.league === "OUT") return Math.max(marketPower(p.club), clubPower(c, p.club));
  return clubPower(c, p.club);
}
function clubPower(c: Career, clubName: string): number {
  const known = powerMemo?.get(clubName);
  if (known !== undefined) return known;
  const power = workOutPower(c, clubName);
  powerMemo?.set(clubName, power);
  return power;
}
function workOutPower(c: Career, clubName: string): number {
  const club = c.clubs[clubName];
  if (!club || club.league === "OUT") return marketPower(clubName);
  const table = tableOf(c, club.league);
  const rank = Math.max(1, table.findIndex((x) => x.name === clubName) + 1);
  const size = Math.max(1, table.length);
  const elite = FOREIGN_POWER[clubName] ?? 0;
  const strength = clubStrength(c, clubName);
  const blended = LEAGUE_TIER[club.league] * 0.72 + (strength - 66) * 0.04
    + 0.25 * (1 - (rank - 1) / size) + (CLUB_PRESTIGE[clubName] ?? 0) * 0.08;
  return Math.max(elite, blended);
}
function posCount(c: Career, club: string, pos: Pos): number {
  return squadOf(c, club).filter((p) => p.pos === pos).length;
}
function isStarter(c: Career, p: MPlayer): boolean {
  if (!c.clubs[p.club]) return false;
  const ranked = squadOf(c, p.club).filter((x) => x.pos === p.pos)
    .sort((a, b) => b.rating - a.rating);
  return ranked.slice(0, POS_STARTERS[p.pos]).some((x) => x.id === p.id);
}
function askingFee(c: Career, p: MPlayer, buyerLeague: LeagueId | "OUT"): number {
  const age = ageOf(p, c.season);
  let v = Math.max(0.05, p.value);
  if (age <= 22 && p.potential >= p.rating + 5) v *= 1.18;
  else if (age <= 25 && p.potential > p.rating) v *= 1.08;
  if (age >= 33) v *= 0.55;
  else if (age >= 31) v *= 0.72;
  else if (age >= 29) v *= 0.88;
  if (p.contract <= 1) v *= 0.62;
  if (p.listed || p.wantaway) v *= 0.82;
  const gap = leagueRank(playerLeague(c, p)) - leagueRank(buyerLeague);
  if (gap > 0.4 && age < 31 && !p.listed && !p.wantaway)
    v *= 1.22 + gap * 0.16;
  if (p.rating >= 84 && age <= 31 && !p.listed) v *= 1.18;
  return round2(Math.max(0.05, v));
}
function sellerAllows(c: Career, p: MPlayer, buyerName: string, fee: number): boolean {
  const buyer = c.clubs[buyerName];
  const buyLeague = (buyer?.league ?? "OUT") as LeagueId | "OUT";
  const age = ageOf(p, c.season);
  const sellPower = playerPower(c, p);
  const buyPower = buyer ? clubPower(c, buyer.name) : marketPower(buyerName);
  if (p.club === "MARKET") {
    if (p.marketClub === "Free agent") {
      if (sellPower >= 5.2 && buyPower < 4.9 && age < 34) return false;
      if (sellPower - buyPower >= 1.0 && age < 33) return false;
      if (p.rating >= 70 && age <= 31 && buyPower < 4.75) return false;
      if (p.rating >= 76 && age <= 32 && buyPower < 5.0) return false;
      if (p.rating >= 64 && age <= 31 && buyPower < 3.45) return false;
      return true;
    }
    if (sellPower >= 4.6 && buyPower + 0.85 < sellPower && age < 32 && p.rating >= 68 && !p.listed && !p.wantaway)
      return false;
    if (sellPower - buyPower >= 1.2 && age < 32 && !p.listed && !p.wantaway) return false;
    if (sellPower >= 5.05 && buyPower < 4.35 && age < 32 && !p.listed && !p.wantaway) return false;
    if (sellPower >= 5.2 && buyPower < 4.9 && age < 34) return false;
    return true;
  }
  if (!c.clubs[p.club] || c.clubs[p.club]?.league === "OUT") {
    if (sellPower - buyPower >= 0.8 && age < 32 && !p.listed && !p.wantaway) return false;
    return buyPower + 0.3 >= sellPower || age >= 32 || !!p.listed || !!p.wantaway;
  }
  const seller = c.clubs[p.club] as MClub;
  const gap = sellPower - buyPower;
  const ask = askingFee(c, p, buyLeague);
  const starter = isStarter(c, p);
  const unhappy = !!(p.listed || p.wantaway) && !(age < 33 && (p.rating >= 70 || sellPower >= 5.2));
  const ageing = age >= 32;
  const have = posCount(c, seller.name, p.pos);
  // A big name can be a division or two down, so check the drop itself: a
  // settled good player in his prime does not leave a top league for it.
  const from = leagueRank(playerLeague(c, p));
  if (from >= 4.4 && from - leagueRank(buyLeague) >= 1 && p.rating >= 70 && age >= 22 && age <= 31
    && !p.listed && !p.wantaway) return false;
  if (p.pos === "G" && have <= POS_MIN.G && !p.listed) return false;
  if (starter && have <= POS_MIN[p.pos] && !unhappy) return false;
  const legend = p.rating >= 80 && age <= 32 && sellPower >= 4.6 && starter;
  if (legend && gap > 0.75) return false;
  if (legend && gap > 0.3 && fee < ask * 1.35) return false;
  if (sellPower >= 4.4 && gap >= 1.0 && age < 31 && !unhappy && p.rating >= 68) return false;
  if (gap >= 1.2 && age < 32 && !unhappy) return false;
  if (p.rating >= 74 && age < 31 && gap >= 1.15 && !p.listed && !p.wantaway) return false;
  if (sellPower >= 5.05 && buyPower < 4.35 && age < 32 && !unhappy) return false;
  if (sellPower >= 5.2 && buyPower < 4.9 && age < 34) return false;
  if (p.contract <= 1 && sellPower >= 4.5 && gap >= 0.9 && age < 32 && !unhappy && p.rating >= 72) return false;
  if (starter && !ageing && !unhappy && (p.rating >= 70 || sellPower >= 4.5)) {
    if (gap >= 1.05) return false;
    if (gap >= 0.65 && fee < ask * 1.12) return false;
  }
  if (!unhappy && !ageing && fee < ask * 0.7) return false;
  return true;
}
function buyerCanAdd(c: Career, club: MClub, pos: Pos): boolean {
  return posCount(c, club.name, pos) < POS_CAP[pos];
}
function playerAcceptsMove(c: Career, p: MPlayer, buyer: MClub): boolean {
  const age = ageOf(p, c.season);
  const from = playerPower(c, p);
  const to = clubPower(c, buyer.name);
  const settled = !(p.listed || p.wantaway) || (age < 33 && (p.rating >= 70 || from >= 5.2));
  if (p.rating >= 74 && age <= 31 && to + 0.85 < from && settled) return false;
  if (p.rating >= 80 && age <= 32 && to + 0.4 < from && Math.random() < 0.85) return false;
  if (from >= 4.7 && to + 1.05 < from && age <= 31 && settled) return false;
  if (from >= 5.2 && to < 4.9 && age < 34) return false;
  return true;
}
function needyPos(c: Career, club: MClub): Pos {
  const squad = squadOf(c, club.name);
  const counts: Record<Pos, number> = { G: 0, D: 0, M: 0, F: 0 };
  for (const p of squad) counts[p.pos]++;
  const short = (["G", "D", "M", "F"] as Pos[])
    .filter((pos) => counts[pos] < POS_MIN[pos] && counts[pos] < POS_CAP[pos]);
  if (short.length) return short[irnd(0, short.length - 1)] as Pos;
  const weakest = [...squad].sort((a, b) => a.rating - b.rating)[0];
  const pos = weakest?.pos ?? "M";
  return counts[pos] < POS_CAP[pos] ? pos : (["D", "M", "F", "G"] as Pos[]).find((x) => counts[x] < POS_CAP[x]) ?? "M";
}

export function placeBid(c: Career, playerId: string, fee: number, wage: number, years: number): string {
  const p = c.players[playerId];
  const buyer = c.clubs[c.userClub];
  if (!p || !buyer) return "That player is no longer available.";
  if (c.pendingBids.some((b) => b.playerId === playerId))
    return `You already have a live bid in for ${p.name}. Wait for the answer.`;
  const isFree = p.club === "MARKET" && p.marketClub === "Free agent";
  const finBlock = financeBidBlock(c, fee, wage, isFree);
  if (finBlock) return finBlock;
  if (wage <= 0 || years < 1 || years > 6) return "Offer a wage and a contract of 1-6 years.";
  c.pendingBids.push({
    id: bidSeq++, playerId, fee: isFree ? 0 : fee, wage, years,
    resolveAt: c.clock + 1, kind: isFree ? "free" : "transfer",
  });
  const seller = p.club === "MARKET" ? (p.marketClub ?? "his club") : p.club;
  return isFree
    ? `Contract offer lodged with free agent ${p.name}: £${wage}k/week for ${years} years. His agent replies next week.`
    : `Bid of ${money(fee)} lodged with ${seller} for ${p.name}, plus £${wage}k/week over ${years} years. Expect an answer next week.`;
}

export function renewContract(c: Career, playerId: string, wage: number, years: number): string {
  const p = c.players[playerId];
  if (!p || p.club !== c.userClub) return "";
  if (c.pendingBids.some((b) => b.playerId === playerId && b.kind === "renew"))
    return `${p.name}'s agent already has your renewal offer.`;
  c.pendingBids.push({ id: bidSeq++, playerId, fee: 0, wage, years, resolveAt: c.clock + 1, kind: "renew" });
  return `Renewal offer to ${p.name}: £${wage}k/week for ${years} years. Answer next week.`;
}

/** Advance one negotiation week without playing matches (windows). */
export function advanceWeek(c: Career): string {
  c.clock++;
  const before = c.inbox.length;
  resolveBids(c);
  if (Math.random() < 0.6) aiTransfers(c, "Transfer news");
  return c.inbox.length > before || c.pendingBids.length === 0
    ? "A week passes. Check your inbox for answers."
    : "A week passes. Still waiting on answers.";
}

function completeSigning(c: Career, bid: PendingBid): void {
  const p = c.players[bid.playerId];
  const buyer = c.clubs[c.userClub];
  if (!p || !buyer) return;
  const from = p.club === "MARKET" ? (p.marketClub ?? "abroad") : p.club;
  if (bid.kind === "renew") {
    p.wage = bid.wage; p.contract = bid.years; p.morale = clamp(p.morale + 12, 5, 99);
    p.wantaway = false;
    pushInbox(c, `${p.name} signs a new ${bid.years}-year deal at £${bid.wage}k/week.`);
    return;
  }
  if (c.clubs[p.club]) (c.clubs[p.club] as MClub).balance = round2((c.clubs[p.club] as MClub).balance + bid.fee);
  buyer.balance = round2(buyer.balance - bid.fee);
  noteTransfer(c, -bid.fee);
  try {
    recordMetric("career.bestSigningFeeM", bid.fee);
    localStorage.setItem("tm-career-signing-season", String(c.season));
  } catch { /* metrics never block */ }
  p.club = c.userClub; p.marketClub = undefined; p.wage = bid.wage;
  p.contract = bid.years; p.morale = irnd(70, 88); p.wantaway = false;
  p.listed = false; p.listReason = undefined;
  invalidateSquads();
  autoPick(c);
  pushInbox(c, bid.kind === "free"
    ? `Done deal: free agent ${p.name} signs for ${bid.years} years at £${bid.wage}k/week.`
    : `Done deal: ${p.name} signs from ${from} for ${money(bid.fee)}, ${bid.years} years at £${bid.wage}k/week.`);
}

function resolveBids(c: Career): void {
  const due = c.pendingBids.filter((b) => b.resolveAt <= c.clock);
  c.pendingBids = c.pendingBids.filter((b) => b.resolveAt > c.clock);
  for (const bid of due) {
    const p = c.players[bid.playerId];
    const buyer = c.clubs[c.userClub];
    if (!p || !buyer) continue;
    if (bid.kind !== "renew" && p.club === c.userClub) continue;
    const buyerLeague = buyer.league as LeagueId;
    const demand = wageFor(p.rating, buyerLeague, c.season);
    const wageRatio = bid.wage / Math.max(0.5, demand);
    if (bid.kind === "renew") {
      const acceptP = clamp(0.25 + (wageRatio - 0.85) * 1.1 + (p.morale - 55) * 0.006 - (p.wantaway ? 0.35 : 0), 0.05, 0.97);
      if (Math.random() < acceptP) completeSigning(c, bid);
      else pushInbox(c, `${p.name} rejects the renewal. His agent wants nearer £${Math.round(demand * 1.15)}k/week${p.wantaway ? " — and he still wants out" : ""}.`);
      continue;
    }
    if (bid.kind === "transfer") {
      const buyerLeague = buyer.league as LeagueId;
      const ask = askingFee(c, p, buyerLeague);
      const ratio = bid.fee / Math.max(0.05, ask);
      const acceptP = clamp(0.1 + (ratio - 0.8) * 0.95 + (p.wantaway ? 0.3 : 0) + (p.listed ? 0.3 : 0)
        + (p.contract <= 1 ? 0.18 : 0), 0.02, 0.97);
      const seller = p.club === "MARKET" ? (p.marketClub ?? "His club") : p.club;
      const allowed = sellerAllows(c, p, c.userClub, bid.fee);
      if (!allowed || Math.random() > acceptP) {
        if (allowed && ratio >= 0.62 && Math.random() < 0.75) {
          const counterFee = round2(Math.max(bid.fee * 1.12, ask * rnd(1.05, 1.3)));
          pushInbox(c, `${seller} counter on ${p.name}: they want ${money(counterFee)} (you bid ${money(bid.fee)}). Accept the counter and terms are agreed next week, or walk away.`,
            undefined, { bidId: bid.id, playerId: p.id, fee: counterFee, wage: bid.wage, years: bid.years });
        } else {
          pushInbox(c, `${seller} reject ${money(bid.fee)} for ${p.name}. They value him nearer ${money(ask)}.`);
        }
        continue;
      }
    }
    // Player terms: wages, contract, prestige.
    const sellerLeague = p.club === "MARKET" ? "OUT" : (c.clubs[p.club]?.league ?? "OUT");
    const prestigeGap = leagueRank(buyerLeague) - leagueRank(sellerLeague as LeagueId | "OUT");
    const joinP = clamp(0.5 + prestigeGap * 0.16 + (wageRatio - 1) * 0.55
      + (bid.years >= 4 ? 0.06 : 0) - Math.max(0, p.rating - 82) * 0.03
      - (LEAGUE_TIER[buyerLeague] < 3.4 && p.rating > 78 ? 0.3 : 0), 0.04, 0.97);
    if (Math.random() > joinP) {
      pushInbox(c, `${p.name} turns you down. ${wageRatio < 0.95 ? "The wages weren't enough." : "He isn't convinced by the move."}`);
      continue;
    }
    completeSigning(c, bid);
  }
}

export function acceptCounter(c: Career, inboxId: number): string {
  const item = c.inbox.find((i) => i.id === inboxId);
  if (!item?.counter) return "";
  const p = c.players[item.counter.playerId];
  if (!p) return "That deal has lapsed.";
  if (item.counter.fee > (c.clubs[c.userClub]?.balance ?? 0))
    return `You can't cover ${money(item.counter.fee)} — balance is ${money(c.clubs[c.userClub]?.balance ?? 0)}.`;
  c.inbox = c.inbox.filter((i) => i.id !== inboxId);
  c.pendingBids.push({
    id: bidSeq++, playerId: p.id, fee: item.counter.fee,
    wage: item.counter.wage, years: item.counter.years,
    resolveAt: c.clock + 1, kind: "transfer",
  });
  // Counter accepted by club; only player terms remain, so mark listed
  // to make the club side a formality next week.
  p.listed = true;
  return `Counter accepted at ${money(item.counter.fee)}. Personal terms with ${p.name} are finalised next week.`;
}
export function rejectCounter(c: Career, inboxId: number): string {
  c.inbox = c.inbox.filter((i) => i.id !== inboxId);
  return "You walk away from the deal.";
}

/** AI clubs transfer-list fringe, expiring and unsettled players. */
export function aiListPlayers(c: Career): void {
  const reasons = ["Surplus to requirements", "Contract running down", "Needs a fresh start",
    "Wages off the books", "Manager doesn't fancy him", "Available for the right price"];
  for (const club of Object.values(c.clubs)) {
    if (club.league === "OUT" || club.name === c.userClub) continue;
    const squad = squadOf(c, club.name).sort((a, b) => a.rating - b.rating);
    const fringe = squad.slice(0, 9);
    for (const pos of ["G", "D", "M", "F"] as Pos[]) {
      const group = squad.filter((p) => p.pos === pos).sort((a, b) => a.rating - b.rating);
      while (group.length > POS_CAP[pos]) {
        const extra = group.shift();
        if (!extra || isStarter(c, extra)) break;
        extra.listed = true;
        extra.listReason = "Surplus to requirements";
      }
    }
    for (const p of fringe) {
      const age = ageOf(p, c.season);
      const starter = isStarter(c, p);
      const have = posCount(c, club.name, p.pos);
      if (starter && !p.wantaway && age < 32 && (p.contract > 1 || p.rating >= 72)) continue;
      if (have <= POS_MIN[p.pos] && !p.wantaway && p.contract > 1) continue;
      const chance = p.contract <= 1 ? 0.4 : p.wantaway ? 0.6 : age >= 32 ? 0.28 : 0.16;
      if (Math.random() < chance) {
        p.listed = true;
        p.listReason = p.contract <= 1 ? "Contract running down"
          : p.wantaway ? "Wants a move" : reasons[irnd(0, reasons.length - 1)];
      }
    }
  }
}
export const freeAgents = (c: Career): MPlayer[] =>
  Object.values(c.players).filter((p) => p.club === "MARKET" && p.marketClub === "Free agent");

export function listPlayer(c: Career, playerId: string): string {
  const p = c.players[playerId];
  if (!p) return "";
  p.listed = true;
  const offers = irnd(0, 2);
  for (let i = 0; i < offers; i++) makeOffer(c, p);
  return offers ? `${p.name} is on the transfer list. Interest is coming in — check your inbox.` :
    `${p.name} is on the transfer list. No takers yet.`;
}
function makeOffer(c: Career, p: MPlayer): void {
  const age = ageOf(p, c.season);
  const sellerPower = clubPower(c, c.userClub);
  const dropOk = !!(p.listed || p.wantaway || p.contract <= 1 || age >= 32);
  const foreign = Math.random() < 0.35 && (p.rating >= 78 || dropOk);
  const suitors = Object.values(c.clubs).filter((x) => x.league !== "OUT" && x.name !== c.userClub
    && x.balance > p.value * 0.7 && buyerCanAdd(c, x, p.pos)
    && (dropOk || clubPower(c, x.name) + 1.05 >= sellerPower));
  const from = foreign || !suitors.length ? ["Real Madrid","Barcelona","Bayern Munich","PSG","Juventus","Inter","Dortmund","Atlético Madrid"][irnd(0, 7)] as string
    : (suitors[irnd(0, suitors.length - 1)] as MClub).name;
  const buyerLeague = (c.clubs[from]?.league ?? "OUT") as LeagueId | "OUT";
  const ask = askingFee(c, p, buyerLeague);
  const fee = round2(ask * (p.listed || p.wantaway ? rnd(0.82, 1.12) : rnd(0.95, 1.4)));
  pushInbox(c, `${from} offer ${money(fee)} for ${p.name} (valued ${money(p.value)}).`,
    { playerId: p.id, from, fee });
}
export function acceptOffer(c: Career, inboxId: number): string {
  const item = c.inbox.find((i) => i.id === inboxId);
  if (!item?.offer) return "";
  const p = c.players[item.offer.playerId];
  if (!p || p.club !== c.userClub) return "That offer has lapsed.";
  const club = c.clubs[c.userClub] as MClub;
  club.balance = round2(club.balance + item.offer.fee);
  noteTransfer(c, item.offer.fee);
  try {
    recordMetric("career.sales", 1, {}, "add");
    recordMetric("career.bestSaleProfitM", Math.max(0, item.offer.fee - p.value));
    const top = Math.max(0, ...Object.values(c.players).filter((x) => x.club === c.userClub).map((x) => x.seasonGoals));
    if (p.seasonGoals > 0 && p.seasonGoals >= top)
      localStorage.setItem("tm-career-sold-top-scorer-season", String(c.season));
  } catch { /* metrics never block */ }
  const buyerClub = c.clubs[item.offer.from];
  if (buyerClub) { buyerClub.balance = round2(buyerClub.balance - item.offer.fee); p.club = item.offer.from; }
  else { p.club = "MARKET"; p.marketClub = item.offer.from; }
  p.listed = false; p.wantaway = false;
  invalidateSquads();
  c.inbox = c.inbox.filter((i) => i.id !== inboxId);
  autoPick(c);
  return `${p.name} sold to ${item.offer.from} for ${money(item.offer.fee)}.`;
}
export function rejectOffer(c: Career, inboxId: number): string {
  const item = c.inbox.find((i) => i.id === inboxId);
  if (item?.offer) {
    const p = c.players[item.offer.playerId];
    if (p && Math.random() < 0.4) { p.wantaway = true; p.morale = clamp(p.morale - 18, 5, 99); }
  }
  c.inbox = c.inbox.filter((i) => i.id !== inboxId);
  return "Offer rejected.";
}
export function loanOut(c: Career, playerId: string): string {
  const p = c.players[playerId];
  if (!p) return "";
  if (c.loansOut >= 3) return "You already have three players out on loan — that's the limit.";
  const tier = LEAGUE_TIER[(c.clubs[c.userClub]?.league ?? "CH") as LeagueId];
  const dest = tier >= 4.4 ? "a Championship club" : tier >= 3.4 ? "a League One club"
    : tier >= 2.6 ? "a League Two club" : "a non-league club";
  p.loanTo = dest; p.loanFrom = c.userClub; c.loansOut++; invalidateSquads();
  autoPick(c);
  return `${p.name} joins ${dest} on loan for the season. Regular football should do him good.`;
}
export function recallLoan(c: Career, playerId: string): string {
  const p = c.players[playerId];
  if (!p?.loanTo) return "";
  p.loanTo = undefined; p.loanFrom = undefined; c.loansOut = Math.max(0, c.loansOut - 1); invalidateSquads();
  return `${p.name} recalled from his loan.`;
}

function releaseSurplusKeepers(c: Career): void {
  for (const club of Object.values(c.clubs)) {
    if (club.league === "OUT" || club.name === c.userClub) continue;
    const keepers = squadOf(c, club.name).filter((p) => p.pos === "G")
      .sort((a, b) => b.rating - a.rating);
    for (const extra of keepers.slice(3)) {
      extra.lastClub = extra.club;
      extra.marketClub = "Free agent";
      extra.club = "MARKET";
      extra.contract = 0;
      extra.listed = false;
    }
  }
  invalidateSquads();
}

function aiTransfers(c: Career, label: string): void {
  powerMemo = new Map();
  try { runAiTransfers(c, label); } finally { powerMemo = null; }
}
function runAiTransfers(c: Career, label: string): void {
  invalidateSquads();
  releaseSurplusKeepers(c);
  const deals: string[] = [];
  const clubs = shuffle(Object.values(c.clubs).filter((x) => x.league !== "OUT" && x.name !== c.userClub));
  for (const club of clubs) {
    if (Math.random() > 0.58) continue;
    if (!buyerCanAdd(c, club, "G") && !buyerCanAdd(c, club, "D") && !buyerCanAdd(c, club, "M") && !buyerCanAdd(c, club, "F"))
      continue;
    const targetPos = needyPos(c, club);
    if (!buyerCanAdd(c, club, targetPos)) continue;
    const incumbents = squadOf(c, club.name).filter((p) => p.pos === targetPos)
      .sort((a, b) => b.rating - a.rating);
    const bar = incumbents[Math.min(POS_STARTERS[targetPos] - 1, Math.max(0, incumbents.length - 1))]?.rating ?? 55;
    const buyPower = clubPower(c, club.name);
    const pool = Object.values(c.players).filter((p) => {
      if (p.pos !== targetPos || p.club === club.name || p.club === c.userClub || p.loanTo) return false;
      if (p.rating < bar - 1 && !(p.listed || p.wantaway || ageOf(p, c.season) <= 21)) return false;
      const ask = askingFee(c, p, club.league);
      if (ask > club.balance * 0.78) return false;
      if (p.club === "MARKET" || !c.clubs[p.club] || c.clubs[p.club]?.league === "OUT")
        return p.rating >= 58 && sellerAllows(c, p, club.name, ask) && playerAcceptsMove(c, p, club);
      const sellPower = playerPower(c, p);
      const age = ageOf(p, c.season);
      const settled = !(p.listed || p.wantaway) || (age < 33 && (p.rating >= 70 || sellPower >= 5.2));
      if (sellPower >= buyPower + 0.85 && age < 32 && settled) return false;
      if (sellPower >= 5.05 && buyPower < 4.35 && age < 32 && settled) return false;
      if (sellPower >= 5.2 && buyPower < 4.9 && age < 34) return false;
      if (Math.random() > 0.62) return false;
      return sellerAllows(c, p, club.name, ask) && playerAcceptsMove(c, p, club);
    });
    if (!pool.length) continue;
    const ranked = pool.sort((a, b) => {
      const bargain = (x: MPlayer) => (x.listed || x.wantaway || ageOf(x, c.season) >= 32 ? 4 : 0)
        + (ageOf(x, c.season) <= 22 && x.potential >= x.rating + 6 ? 3 : 0);
      return (b.rating + bargain(b) + (clubPower(c, b.club === "MARKET" ? "" : b.club) <= buyPower + 0.3 ? 1 : 0))
        - (a.rating + bargain(a) + (clubPower(c, a.club === "MARKET" ? "" : a.club) <= buyPower + 0.3 ? 1 : 0));
    });
    const target = ranked[irnd(0, Math.min(4, ranked.length - 1))] as MPlayer;
    const ask = askingFee(c, target, club.league);
    const fee = round2(ask * (target.listed || target.wantaway || ageOf(target, c.season) >= 32 ? rnd(0.78, 1.05) : rnd(0.96, 1.28)));
    if (fee > club.balance || !sellerAllows(c, target, club.name, fee) || !playerAcceptsMove(c, target, club)) continue;
    const from = target.club === "MARKET" ? (target.marketClub ?? "abroad") : target.club;
    if (c.clubs[target.club]) (c.clubs[target.club] as MClub).balance = round2((c.clubs[target.club] as MClub).balance + fee);
    club.balance = round2(club.balance - fee);
    target.club = club.name; target.marketClub = undefined; target.lastClub = undefined;
    target.wage = wageFor(target.rating, club.league, c.season);
    target.contract = irnd(3, 5); target.wantaway = false; target.listed = false;
    deals.push(`${club.name} sign ${target.name} from ${from} (${money(fee)})`);
    invalidateSquads();
    if (deals.length >= 16) break;
  }
  // Foreign giants bid for stars; fees stay in line with the asking curve.
  const poachable = Object.values(c.players).filter((p) =>
    c.clubs[p.club] && p.club !== c.userClub && p.rating >= 82 && Math.random() < 0.045);
  for (const p of poachable.slice(0, 3)) {
    const dest = ["Real Madrid","Barcelona","Bayern Munich","PSG","Juventus"][irnd(0, 4)] as string;
    const fee = askingFee(c, p, "OUT");
    if (!sellerAllows(c, p, dest, fee * 1.15) && !(p.listed || p.wantaway || ageOf(p, c.season) >= 32)) continue;
    const paid = round2(fee * rnd(1.12, 1.45));
    (c.clubs[p.club] as MClub).balance = round2((c.clubs[p.club] as MClub).balance + paid);
    deals.push(`${p.name} leaves ${p.club} for ${dest} (${money(paid)})`);
    p.marketClub = dest;
    p.club = "MARKET";
  }
  const yours = squadOf(c, c.userClub).filter((p) => p.listed || p.wantaway || p.rating >= 82);
  for (const p of shuffle(yours).slice(0, 2)) if (Math.random() < 0.7) makeOffer(c, p);
  invalidateSquads();
  if (deals.length) c.news = [`${label}: ${deals.slice(0, 6).join(" · ")}`, ...c.news].slice(0, 12);
}
function januaryWindow(c: Career): void {
  // AI squads thinned by sales/expiries top up with academy lads so
  // nobody is fielding a skeleton side by spring.
  invalidateSquads();
  for (const club of Object.values(c.clubs)) {
    if (club.league === "OUT" || club.name === c.userClub) continue;
    const squad = squadOf(c, club.name);
    if (squad.length < 18) {
      const need: Record<Pos, number> = { G: 2, D: 6, M: 6, F: 4 };
      for (const pos of ["G", "D", "M", "F"] as Pos[]) {
        let have = squad.filter((p) => p.pos === pos).length;
        while (have < need[pos]) {
          const g = generatedPlayer(club.name, club.league, pos, c.season);
          c.players[g.id] = g; have++;
        }
      }
    }
  }
  invalidateSquads();
  aiListPlayers(c);
  aiTransfers(c, "January window");
  pushInbox(c, "The January window is open. Strengthen now, or trust the squad? Press on when ready.");
}

// ---------- youth academy ----------
const TRAITS = ["Two-footed","Rapid over five yards","Reads the game early","Aerially dominant","Dead-ball specialist","Never hides from the ball","Schooled at a big academy","Late developer","Street footballer","Captain material","Injury-prone","Raw but fearless"];
export function makeYouthChoice(season: number, c?: Career): Prospect[] {
  if (c) return youthIntake(c.staff, season, Math.random);
  return Array.from({ length: 3 }, (_, i) => {
    const pos = (["G","D","D","M","M","F"] as Pos[])[irnd(0, 5)] as Pos;
    const trueRating = clamp(Math.round(rnd(52, 68)), 48, 72);
    const truePotential = clamp(trueRating + irnd(4, 24), trueRating, 94);
    return {
      id: `youth${season}-${i}-${irnd(1000, 9999)}`,
      name: `${FIRST[irnd(0, FIRST.length-1)]} ${LAST[irnd(0, LAST.length-1)]}`,
      pos, age: irnd(16, 18),
      ratingLo: Math.max(45, trueRating - irnd(2, 5)), ratingHi: trueRating + irnd(2, 5),
      potentialStars: clamp(Math.round((truePotential - 58) / 7), 1, 5),
      trait: TRAITS[irnd(0, TRAITS.length-1)] as string,
      trueRating, truePotential,
    };
  });
}
export function pickYouth(c: Career, prospectId: string): string {
  if (!c.youthChoice) return "";
  const chosen = c.youthChoice.find((p) => p.id === prospectId);
  if (!chosen) return "";
  const mk = (pr: Prospect, club: string): MPlayer => ({
    id: pr.id, name: pr.name, pos: pr.pos, dob: `${c.season - pr.age}-03-10`, nat: "England",
    club, rating: pr.trueRating, potential: pr.truePotential,
    value: valueFor(pr.trueRating, pr.age, pr.truePotential, c.season),
    wage: 1, form: 6.5, morale: 75, fitness: 100, injured: 0, contract: 3,
    youth: true, generated: true, apps: 0, goals: 0, assists: 0, cs: 0,
    seasonApps: 0, seasonGoals: 0, seasonAssists: 0,
  });
  c.players[chosen.id] = mk(chosen, c.userClub);
  const others = c.youthChoice.filter((p) => p.id !== prospectId);
  const aiClubs = shuffle(Object.values(c.clubs).filter((x) => x.league !== "OUT" && x.name !== c.userClub));
  others.forEach((pr, i) => {
    const dest = aiClubs[i]?.name ?? "MARKET";
    c.players[pr.id] = mk(pr, dest);
  });
  c.youthChoice = null; invalidateSquads();
  return `${chosen.name}, ${chosen.age}, signs academy terms. The other two prospects have been snapped up elsewhere — you may meet them again.`;
}

// ---------- season rollover ----------
const PYRAMID: LeagueId[] = ["PL", "CH", "L1", "L2"];
/** The real English ladder, linked all the way down:
 * Premier League: bottom 3 relegated.
 * Championship: top 2 up, 3rd-6th play-offs, bottom 3 down.
 * League One: top 2 up, 3rd-6th play-offs, bottom 4 down.
 * League Two: top 3 up, 4th-7th play-offs, bottom 2 out of the league
 * (replaced by promoted clubs from below the simulated world). */
export const PROMOTION: Record<string, { auto: number; playoffFrom: number; down: number }> = {
  PL: { auto: 0, playoffFrom: 0, down: 3 },
  CH: { auto: 2, playoffFrom: 3, down: 3 },
  L1: { auto: 2, playoffFrom: 3, down: 4 },
  L2: { auto: 3, playoffFrom: 4, down: 2 },
};
function playoffWinner(c: Career, league: LeagueId): MClub | undefined {
  const table = tableOf(c, league);
  const from = (PROMOTION[league]?.playoffFrom ?? 3) - 1;
  const teams = table.slice(from, from + 4);
  // Two-legged semis and a Wembley final, compressed into form +
  // strength + Wembley nerves.
  const semi = (a?: MClub, b?: MClub) => !a ? b : !b ? a
    : (clubStrength(c, a.name) + rnd(-5, 5)) >= (clubStrength(c, b.name) + rnd(-5, 5)) ? a : b;
  return semi(semi(teams[0], teams[3]), semi(teams[1], teams[2]));
}
function endSeason(c: Career): void {
  const userLeague = c.clubs[c.userClub]?.league as LeagueId;
  const userTable = tableOf(c, userLeague);
  const userPos = userTable.findIndex((x) => x.name === c.userClub) + 1;
  c.history.push({ season: c.season, club: c.userClub, league: userLeague, pos: userPos, pts: c.clubs[c.userClub]?.pts ?? 0 });
  c.seasonsPlayed++;
  closeSeasonCups(c);
  if (userPos === 1) c.trophies.push(`${LEAGUE_NAMES[userLeague]} ${seasonLabel(c.season)}`);
  const moves: Record<string, string> = {};
  const summary: string[] = [];
  for (const league of ALL_LEAGUES) {
    const table = tableOf(c, league);
    if (!table.length) continue;
    const tier = LEAGUE_TIER[league];
    table.forEach((club, i) => {
      settleSeasonMoney(c, league, club, i, table.length);
    });
    summary.push(`${table[0]?.name} win the ${LEAGUE_NAMES[league]}.`);
  }
  // English pyramid, real rules at every rung (see PROMOTION).
  for (let i = 0; i < PYRAMID.length; i++) {
    const league = PYRAMID[i] as LeagueId;
    const rules = PROMOTION[league] as { auto: number; playoffFrom: number; down: number };
    const table = tableOf(c, league);
    if (i > 0 && rules.auto > 0) {
      const auto = table.slice(0, rules.auto);
      const po = playoffWinner(c, league);
      const up = [...auto, ...(po ? [po] : [])];
      for (const club of up) {
        moves[club.name] = PYRAMID[i - 1] as string;
        club.balance = round2(club.balance + LEAGUE_TIER[PYRAMID[i - 1] as LeagueId] * 5 * eraScale(c.season));
      }
      summary.push(`Promoted to the ${LEAGUE_NAMES[PYRAMID[i - 1] as LeagueId]}: ${auto.map((x) => x.name).join(", ")}${po ? `, and ${po.name} via the play-offs` : ""}.`);
    }
    const down = table.slice(-rules.down);
    for (const club of down) moves[club.name] = i < PYRAMID.length - 1 ? PYRAMID[i + 1] as string : "OUT";
    summary.push(league === "L2"
      ? `Relegated out of League Two: ${down.map((x) => x.name).join(", ")}.`
      : `Relegated from the ${LEAGUE_NAMES[league]} to ${LEAGUE_NAMES[PYRAMID[i + 1] as LeagueId]}: ${down.map((x) => x.name).join(", ")}.`);
  }
  // Foreign leagues: bottom clubs drop out of the simulated world,
  // replaced next season by real entrants where we hold them.
  for (const league of ["ES", "DE", "IT", "FR", "NL", "SC"] as LeagueId[]) {
    const table = tableOf(c, league);
    for (const club of table.slice(-2)) moves[club.name] = "OUT";
  }
  summary.push(`You finished ${userPos}${userPos === 1 ? "st" : userPos === 2 ? "nd" : userPos === 3 ? "rd" : "th"} in the ${LEAGUE_NAMES[userLeague]} with ${c.clubs[c.userClub]?.pts} points. Board expectation was ${c.clubs[c.userClub]?.expectation}.`);
  for (const line of summary) pushInbox(c, line);
  c.pendingMoves = moves;
  boardSeasonReview(c, userPos, userLeague);
  if (c.phase !== "sacked") c.phase = "review";
}

export function startNextSeason(c: Career): string {
  const moves = c.pendingMoves ?? {};
  c.pendingMoves = undefined;
  if (c.seasonsPlayed >= 25 || c.season >= 2049) { c.phase = "retired"; return "Twenty-five seasons. What a career."; }
  c.season++;
  c.week = 0;
  c.pendingBids = [];
  for (const [name, dest] of Object.entries(moves)) {
    if (c.clubs[name]) (c.clubs[name] as MClub).league = dest as LeagueId | "OUT";
  }
  // Refill leagues that lost clubs: real entrants that season first,
  // then clubs returning from outside the simulated world.
  const realClubs = clubsForSeason(Math.min(c.season, 2024));
  for (const league of ALL_LEAGUES) {
    let have = Object.values(c.clubs).filter((x) => x.league === league).length;
    const want = LEAGUE_SIZES[league];
    // Safeguard: a league never starts oversized (your club is safe).
    if (have > want) {
      const extras = Object.values(c.clubs).filter((x) => x.league === league && x.name !== c.userClub)
        .sort((a, b) => clubStrength(c, a.name) - clubStrength(c, b.name));
      for (const club of extras) {
        if (have <= want) break;
        club.league = "OUT"; have--;
      }
    }
    const candidates = shuffle(realClubs[league].filter((name) =>
      !c.clubs[name] || c.clubs[name]?.league === "OUT"));
    for (const name of candidates) {
      if (have >= want) break;
      if (!c.clubs[name]) {
        c.clubs[name] = { name, league, balance: round2(rnd(1, 6) * Math.exp((LEAGUE_TIER[league] - 3) * 0.9) * eraScale(c.season)),
          expectation: "Survival", confidence: 65, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, formation: "4-4-2" };
        seedRealSquad(c, name, league);
      } else (c.clubs[name] as MClub).league = league;
      have++;
    }
    // Last resort: bring back any OUT club.
    if (have < want) {
      for (const club of shuffle(Object.values(c.clubs).filter((x) => x.league === "OUT"))) {
        if (have >= want) break;
        club.league = league; have++;
      }
    }
  }
  // Loans return; contracts tick; free agents hit the market.
  c.loansOut = 0;
  for (const p of Object.values(c.players)) {
    if (p.loanTo) { p.loanTo = undefined; p.loanFrom = undefined; }
    p.seasonApps = 0; p.seasonGoals = 0; p.seasonAssists = 0;
    p.fitness = irnd(88, 100); p.injured = 0; p.form = 6.5; p.playedWeek = undefined;
    p.listed = false; p.listReason = undefined;
    if (c.clubs[p.club] && c.clubs[p.club]?.league !== "OUT") {
      // AI clubs renew most expiring deals rather than lose squads.
      if (p.contract <= 1 && p.club !== c.userClub && (p.rating >= 68 || isStarter(c, p) || Math.random() < 0.72))
        p.contract = irnd(2, 4);
      p.contract--;
      if (p.contract <= 0) {
        if (p.club === c.userClub) pushInbox(c, `${p.name}'s contract has expired and he has left on a free.`);
        p.lastClub = p.club; p.marketClub = "Free agent"; p.club = "MARKET"; p.contract = 0;
      } else if (p.contract === 1 && p.club === c.userClub) {
        pushInbox(c, `${p.name} has one year left on his contract. Renew him or risk losing him for nothing.`);
      }
    }
  }
  // Retirements.
  let retired = 0;
  for (const p of Object.values(c.players)) {
    const age = ageOf(p, c.season);
    let lastSeason = 9999;
    const rec = PLAYERS.get(p.id);
    if (rec) lastSeason = Math.max(...Object.keys(rec.s).map(Number));
    const champRec = CHAMP.players[p.id];
    if (champRec) lastSeason = Math.max(lastSeason === 9999 ? 0 : lastSeason, ...Object.keys(champRec.s).map(Number));
    const leagueRec = LEAGUES_DATA.players[p.id];
    if (leagueRec) lastSeason = Math.max(lastSeason === 9999 ? 0 : lastSeason, ...Object.keys(leagueRec.s).map(Number));
    const shouldRetire = age >= 39 || (age >= 33 && c.season > lastSeason)
      || (p.generated && age >= 36) || (age >= 35 && Math.random() < 0.5);
    if (shouldRetire && p.club !== "OUT") {
      if (p.club === c.userClub) pushInbox(c, `${p.name} retires aged ${age}. ${p.apps} appearances, ${p.goals} goals for you and before.`);
      p.club = "OUT"; retired++;
    }
  }
  // Real entrants join their real clubs.
  let entrants = 0;
  for (const rec of DATA.players) {
    if (c.players[rec.i] && c.players[rec.i]?.club !== "OUT") continue;
    const row = rec.s[String(c.season)];
    if (!row) continue;
    if (Math.min(...Object.keys(rec.s).map(Number)) !== c.season) continue;
    const league = row[10] as LeagueId;
    const club = canonClub(row[1]);
    if (ALL_LEAGUES.includes(league) && c.clubs[club]?.league === league && row[2] >= 3) {
      c.players[rec.i] = makePlayer(rec, club, league, c.season, row[2], row[3], row[4], row[5]);
      entrants++;
    } else if (row[2] >= 8) {
      const m = makePlayer(rec, "MARKET", "OUT", c.season, row[2], row[3], row[4], row[5]);
      m.marketClub = row[1];
      if (m.rating >= 64) { c.players[rec.i] = m; entrants++; }
    }
  }
  for (const [pid, cp] of Object.entries(CHAMP.players)) {
    if (c.players[pid] && c.players[pid]?.club !== "OUT") continue;
    const row = cp.s[String(c.season)];
    if (!row || c.clubs[row[0]]?.league !== "CH") continue;
    if (Math.min(...Object.keys(cp.s).map(Number)) !== c.season) continue;
    c.players[pid] = playerFromRecord(pid, cp, row[0], "CH", c.season, row[1], row[2], row[3], row[4]);
    entrants++;
  }
  for (const [pid, lp] of Object.entries(LEAGUES_DATA.players)) {
    if (c.players[pid] && c.players[pid]?.club !== "OUT") continue;
    const row = lp.s[String(c.season)];
    if (!row || c.clubs[row[1]]?.league !== row[0]) continue;
    if (Math.min(...Object.keys(lp.s).map(Number)) !== c.season) continue;
    c.players[pid] = playerFromRecord(pid, lp, row[1], row[0] as LeagueId, c.season, row[2], row[3], row[4], row[5]);
    entrants++;
  }
  // Top up squads; reset tables and expectations. The squad cache
  // must be rebuilt first or departed players still count.
  invalidateSquads();
  for (const club of Object.values(c.clubs)) {
    if (club.league === "OUT") continue;
    const squad = squadOf(c, club.name);
    const need: Record<Pos, number> = { G: 3, D: 8, M: 8, F: 5 };
    for (const pos of ["G","D","M","F"] as Pos[]) {
      let have = squad.filter((p) => p.pos === pos).length;
      while (have < need[pos]) {
        const g = generatedPlayer(club.name, club.league, pos, c.season);
        c.players[g.id] = g; have++;
      }
    }
    club.p = club.w = club.d = club.l = club.gf = club.ga = club.pts = 0;
  }
  for (const league of ALL_LEAGUES) {
    const ranked = Object.values(c.clubs).filter((x) => x.league === league)
      .sort((a, b) => clubStrength(c, b.name) - clubStrength(c, a.name));
    ranked.forEach((club, i) => { club.expectation = expectationFor(i + 1, league); });
    c.fixtures[league] = makeFixtures(ranked.map((x) => x.name));
  }
  if (c.staff) for (const l of staffSeasonEnd(c.staff, c.season, 0.5)) pushInbox(c, l);
  c.youthChoice = makeYouthChoice(c.season, c);
  c.phase = "preseason";
  if (c.clubs[c.userClub]?.league === "OUT") {
    c.phase = "sacked";
    pushInbox(c, `${c.userClub} drop out of the simulated leagues. Your reputation survives — clubs are calling.`);
  }
  const uc = c.clubs[c.userClub];
  if (uc) uc.confidence = clamp(uc.confidence + 18, 35, 90);
  invalidateSquads();
  aiListPlayers(c);
  aiTransfers(c, "Summer window");
  startSeasonCups(c);
  pushInbox(c, `${seasonLabel(c.season)}: ${entrants} new faces enter the game at their real clubs, ${retired} retire. Board expectation: ${uc?.expectation}. Balance ${money(uc?.balance ?? 0)}.`);
  autoPick(c);
  initFinance(c);
  return `Season ${seasonLabel(c.season)} is ready.`;
}

function seedRealSquad(c: Career, club: string, league: LeagueId): void {
  const season = Math.min(c.season, 2024);
  if (league === "CH") {
    for (const [pid, cp] of Object.entries(CHAMP.players)) {
      const row = cp.s[String(season)];
      if (row && row[0] === club && !c.players[pid])
        c.players[pid] = playerFromRecord(pid, cp, club, league, c.season, row[1], row[2], row[3], row[4]);
    }
  } else if (league === "L1" || league === "L2" || league === "NL" || league === "SC") {
    for (const [pid, lp] of Object.entries(LEAGUES_DATA.players)) {
      const row = lp.s[String(season)];
      if (row && row[0] === league && row[1] === club && !c.players[pid])
        c.players[pid] = playerFromRecord(pid, lp, club, league, c.season, row[2], row[3], row[4], row[5]);
    }
  } else {
    for (const rec of DATA.players) {
      const row = rec.s[String(season)];
      if (row && row[10] === league && canonClub(row[1]) === club && row[2] >= 3 && !c.players[rec.i])
        c.players[rec.i] = makePlayer(rec, club, league, c.season, row[2], row[3], row[4], row[5]);
    }
  }
}

export function jobOffers(c: Career): string[] {
  const others = Object.values(c.clubs).filter((x) => x.league !== "OUT" && x.name !== c.userClub);
  return shuffle(others).slice(0, 3).map((x) => x.name);
}
export function takeJob(c: Career, club: string): void {
  c.userClub = club;
  const total = Math.max(...ALL_LEAGUES.map((l) => c.fixtures[l]?.length ?? 0));
  const seasonDone = c.week >= total;
  c.phase = c.week === 0 ? "preseason" : seasonDone ? "review" : "season";
  const mc = c.clubs[club];
  if (mc) mc.confidence = 65;
  c.staff = undefined; // the new club has its own backroom
  initFinance(c); // fix the join week and budgets now, not at the next matchweek
  pushInbox(c, `You take charge of ${club}. Board expectation: ${mc?.expectation}.`);
  autoPick(c);
}
export const marketPlayers = (c: Career): MPlayer[] =>
  Object.values(c.players).filter((p) => p.club !== c.userClub && !p.loanTo
    && (p.club === "MARKET" || (c.clubs[p.club] && c.clubs[p.club]?.league !== "OUT")));
