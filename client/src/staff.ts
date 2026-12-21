// The Long Haul: backroom staff, scouts and the youth academy.
// Pure TypeScript, no framework. All state is plain JSON on `career.staff`.
//
// Nothing here changes a club that hires nobody. Every multiplier is exactly 1
// (and every bonus exactly 0) with an empty staff and academy level 1.
// Each effect is small and capped, so no single hire wins the game.
// Staff names are generated, never real people.

import type { Career, MPlayer, Pos, Prospect } from "./career";

export type Role = "assistant" | "fitness" | "attack" | "defence" | "gk" | "physio" | "youth" | "chief" | "scout";
export const ROLES: Role[] = ["assistant", "fitness", "attack", "defence", "gk", "physio", "youth", "chief", "scout"];
export const ROLE_LABEL: Record<Role, string> = {
  assistant: "Assistant manager", fitness: "Fitness coach", attack: "Attack coach", defence: "Defence coach",
  gk: "Goalkeeping coach", physio: "Physio", youth: "Head of youth", chief: "Chief scout", scout: "Scout",
};
export const ROLE_BLURB: Record<Role, string> = {
  assistant: "Helps every player develop a little faster.",
  fitness: "Legs recover quicker and fewer players pick up knocks.",
  attack: "Develops forwards and midfielders.",
  defence: "Develops defenders.",
  gk: "Develops goalkeepers.",
  physio: "Cuts injuries and gets players back sooner.",
  youth: "Better academy prospects and clearer reports on them.",
  chief: "Sharpens every scout's reports and helps in all regions.",
  scout: "Reports on players in one region.",
};
export const MAX_SCOUTS = 3;

export type Region = "UK" | "Europe" | "Americas" | "Africa" | "Asia";
export const REGIONS: Region[] = ["UK", "Europe", "Americas", "Africa", "Asia"];

export interface Staffer {
  id: number; name: string; role: Role; rating: number; // 40..95
  age: number; years: number; // contract years left
  region?: Region; // scouts only
  note: string; // a line of flavour
}
export interface AcademyProject { weeksLeft: number; weeksTotal: number; cost: number; to: number }
export interface StaffState {
  v: 1; club: string; r: number; nextId: number;
  staff: Staffer[]; pool: Staffer[]; poolSeason: number;
  academy: number; // level 1..5
  project?: AcademyProject;
  scoutSeed: number; // fixes each report's error so a player's range doesn't jump about
}

// ---------------------------------------------------------------- rng and names
function rand(s: { r: number }): number {
  s.r = (s.r + 0x6d2b79f5) >>> 0;
  let t = s.r;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const ri = (s: { r: number }, n: number) => Math.floor(rand(s) * n);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const r2 = (v: number) => Math.round(v * 100) / 100;
function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

const FIRST = ["Gary", "Dave", "Steve", "Mick", "Terry", "Colin", "Brian", "Ian", "Paul", "Kevin", "Alan", "Roy", "Nigel", "Gordon", "Marco", "Luis", "Jorge", "Pierre", "Hans", "Sven", "Carlos", "Diego", "Tomas", "Andre", "Kofi", "Yusuf", "Kenji", "Ruben", "Matteo", "Stefan"];
const LAST = ["Hartley", "Whitmore", "Pemberton", "Rafferty", "Dunmore", "Ashby", "Kettle", "Brannigan", "Oakes", "Thorne", "Vance", "Caldwell", "Moreau", "Ibarra", "Lindqvist", "Okafor", "Tanaka", "Ferraro", "Novak", "Duarte", "Hendry", "Mulligan", "Sutcliffe", "Pryce", "Lazenby", "Quinn", "Barrow", "Fenwick", "Rowntree", "Delacroix"];
const NOTES: Record<Role, string[]> = {
  assistant: ["Ran training at two clubs, never lost a dressing room.", "Quiet, thorough, writes everything down.", "Brings a whiteboard to every meeting."],
  fitness: ["Believes in sports science and ice baths.", "Old school, runs players on the beach.", "Tracks every sprint and every heartbeat."],
  attack: ["Obsessed with movement in the box.", "Spends hours on finishing drills.", "Wants quick passing and brave runs."],
  defence: ["Drills the back line until they move as one.", "A former centre half who hated conceding.", "Wants a high line and no excuses."],
  gk: ["A goalkeeper's goalkeeper, loves a shot-stopping drill.", "Works on footwork and distribution.", "Never stops talking to the back line."],
  physio: ["Gets players fit faster than the club doctor expects.", "Careful, cautious and rarely wrong.", "Swears by cold water and patience."],
  youth: ["Has a good eye for a raw talent.", "Spends weekends watching under-16s.", "Built an academy from nothing at a small club."],
  chief: ["Knows every scout in Europe by first name.", "Reads a player in ten minutes.", "Keeps a notebook of players he's watched."],
  scout: ["Always on a train to somewhere.", "Has a contact in every dugout.", "Hard to impress, so worth listening to."],
};

// Nationality to region, for scouting coverage. Anything not listed counts as Europe.
const REGION_OF: [Region, string[]][] = [
  ["UK", ["England", "Scotland", "Wales", "Northern Ireland", "Ireland", "Republic of Ireland"]],
  ["Americas", ["Brazil", "Argentina", "Uruguay", "Colombia", "Chile", "Paraguay", "Peru", "Ecuador", "Venezuela", "Bolivia", "Mexico", "United States", "USA", "Canada", "Costa Rica", "Jamaica", "Honduras", "Panama"]],
  ["Africa", ["Nigeria", "Ghana", "Senegal", "Cameroon", "Ivory Coast", "Côte d'Ivoire", "Morocco", "Algeria", "Tunisia", "Egypt", "Mali", "DR Congo", "Guinea", "South Africa", "Zimbabwe", "Gabon", "Burkina Faso", "Cape Verde", "Togo", "Zambia", "Kenya"]],
  ["Asia", ["Japan", "South Korea", "Korea", "China", "Australia", "Iran", "Saudi Arabia", "Qatar", "Uzbekistan", "Thailand", "India", "Indonesia", "Iraq", "Jordan", "United Arab Emirates", "New Zealand"]],
];
export function regionOf(nat: string | undefined): Region {
  if (!nat) return "Europe";
  for (const [r, list] of REGION_OF) if (list.includes(nat)) return r;
  return "Europe";
}

// ---------------------------------------------------------------- creation
export function newStaffState(club: string, season: number, seed: number): StaffState {
  const s: StaffState = {
    v: 1, club, r: (hash(club) ^ seed ^ (season * 2654435761)) >>> 0, nextId: 1,
    staff: [], pool: [], poolSeason: -1, academy: 1, scoutSeed: (hash(club) ^ seed) >>> 0,
  };
  refreshPool(s, season);
  return s;
}

/** Repair or fill a saved state. Old careers have none, so it can be undefined. */
export function normalizeStaff(s: StaffState | undefined, club: string, season: number, seed: number): StaffState {
  if (!s || s.v !== 1 || s.club !== club) return newStaffState(club, season, seed);
  s.staff = Array.isArray(s.staff) ? s.staff.filter((x) => x && ROLES.includes(x.role)) : [];
  s.pool = Array.isArray(s.pool) ? s.pool : [];
  s.academy = clamp(Math.round(Number.isFinite(s.academy) ? s.academy : 1), 1, 5);
  for (const x of s.staff) x.rating = clamp(Number.isFinite(x.rating) ? x.rating : 55, 40, 95);
  if (s.poolSeason !== season && !s.pool.length) refreshPool(s, season);
  return s;
}

function makeStaffer(s: StaffState, role: Role, rating: number): Staffer {
  const notes = NOTES[role];
  return {
    id: s.nextId++, name: `${FIRST[ri(s, FIRST.length)]} ${LAST[ri(s, LAST.length)]}`, role,
    rating: Math.round(clamp(rating, 40, 95)), age: 34 + ri(s, 30), years: 2 + ri(s, 2),
    region: role === "scout" ? REGIONS[ri(s, REGIONS.length)] : undefined,
    note: notes[ri(s, notes.length)]!,
  };
}

/** A fresh shortlist of people looking for work. Two or three per role, scouts across the regions. */
export function refreshPool(s: StaffState, season: number): void {
  s.pool = [];
  for (const role of ROLES) {
    const n = role === "scout" ? 4 : 2 + ri(s, 2);
    for (let i = 0; i < n; i++) {
      // Mostly modest, now and then someone special.
      const base = 48 + rand(s) * 24 + (rand(s) < 0.15 ? 10 + rand(s) * 12 : 0);
      s.pool.push(makeStaffer(s, role, base));
    }
  }
  s.poolSeason = season;
}

// ---------------------------------------------------------------- money
/** Annual cost of a staffer in £m, given the club's yearly revenue. Rises steeply with rating. */
export function annualCost(rating: number, rev: number): number {
  const k = Math.max(0, rating - 40) / 15;
  return r2(Math.max(0.01, rev * 0.0025 * k * k));
}
export function staffBill(s: StaffState, rev: number): number {
  return r2(s.staff.reduce((sum, x) => sum + annualCost(x.rating, rev), 0));
}

// ---------------------------------------------------------------- effects
/** How good a staffer is, as a number from 0 (average or worse) to 1 (the best). */
const q = (x: Staffer | undefined): number => (x ? clamp((x.rating - 55) / 40, 0, 1) : 0);
const best = (s: StaffState, role: Role): Staffer | undefined =>
  s.staff.filter((x) => x.role === role).sort((a, b) => b.rating - a.rating)[0];

export const CAPS = { devUp: 0.30, declineCut: 0.20, injuryCut: 0.20, durationCut: 0.25, recovery: 4 } as const;

/** Positive development is multiplied by 1 + this. Zero with no staff. */
export function devBonus(s: StaffState | undefined, pos: Pos): number {
  if (!s) return 0;
  const pos_coach = pos === "G" ? best(s, "gk") : pos === "D" ? best(s, "defence") : best(s, "attack");
  const v = 0.18 * q(pos_coach) + 0.12 * q(best(s, "assistant"));
  return clamp(v, 0, CAPS.devUp);
}
/** Decline is multiplied by 1 minus this, so older players hold their level a little longer. */
export function declineCut(s: StaffState | undefined): number {
  if (!s) return 0;
  return clamp(0.12 * q(best(s, "fitness")) + 0.08 * q(best(s, "assistant")), 0, CAPS.declineCut);
}
/** Chance of picking up an injury is multiplied by 1 minus this. */
export function injuryCut(s: StaffState | undefined): number {
  if (!s) return 0;
  return clamp(0.12 * q(best(s, "fitness")) + 0.08 * q(best(s, "physio")), 0, CAPS.injuryCut);
}
/** Weeks out are multiplied by 1 minus this. */
export function durationCut(s: StaffState | undefined): number {
  if (!s) return 0;
  return clamp(0.25 * q(best(s, "physio")), 0, CAPS.durationCut);
}
/** Extra fitness recovered between matches, in points. */
export function recoveryBonus(s: StaffState | undefined): number {
  if (!s) return 0;
  return clamp(CAPS.recovery * q(best(s, "fitness")), 0, CAPS.recovery);
}

// ---------------------------------------------------------------- hiring
export interface Quote { ok: boolean; why?: string; cost: number }

export function canHire(s: StaffState, st: Staffer): { ok: boolean; why?: string } {
  if (st.role === "scout") {
    const scouts = s.staff.filter((x) => x.role === "scout");
    if (scouts.length >= MAX_SCOUTS) return { ok: false, why: `You already have ${MAX_SCOUTS} scouts.` };
    if (scouts.some((x) => x.region === st.region)) return { ok: false, why: `You already have a scout in ${st.region}.` };
    return { ok: true };
  }
  if (s.staff.some((x) => x.role === st.role)) return { ok: false, why: `You already have a ${ROLE_LABEL[st.role].toLowerCase()}. Let him go first.` };
  return { ok: true };
}

/** Sign someone from the shortlist. Wages are paid weekly from then on. */
export function hire(s: StaffState, id: number): { ok: boolean; msg: string } {
  const i = s.pool.findIndex((x) => x.id === id);
  if (i < 0) return { ok: false, msg: "He has taken another job." };
  const st = s.pool[i]!;
  const c = canHire(s, st);
  if (!c.ok) return { ok: false, msg: c.why ?? "Can't hire him." };
  s.pool.splice(i, 1);
  s.staff.push(st);
  return { ok: true, msg: `${st.name} joins as ${ROLE_LABEL[st.role].toLowerCase()}${st.region ? ` for ${st.region}` : ""}, on a ${st.years}-year deal.` };
}

/** Let someone go. Returns the pay-off in £m: half of what is left on his contract. */
export function dismiss(s: StaffState, id: number, rev: number): { ok: boolean; msg: string; payoff: number } {
  const i = s.staff.findIndex((x) => x.id === id);
  if (i < 0) return { ok: false, msg: "He isn't on your staff.", payoff: 0 };
  const st = s.staff[i]!;
  const payoff = r2(annualCost(st.rating, rev) * st.years * 0.5);
  s.staff.splice(i, 1);
  return { ok: true, msg: `${st.name} leaves. The pay-off is £${payoff.toFixed(2)}m.`, payoff };
}

// ---------------------------------------------------------------- academy
export const ACADEMY_MAX = 5;
export interface AcademyQuote { ok: boolean; why?: string; cost: number; weeks: number; to: number }
export function quoteAcademy(s: StaffState, rev: number): AcademyQuote {
  if (s.project) return { ok: false, why: "Building work on the academy is already under way.", cost: 0, weeks: 0, to: s.academy };
  if (s.academy >= ACADEMY_MAX) return { ok: false, why: "The academy is already at the top level.", cost: 0, weeks: 0, to: s.academy };
  return { ok: true, cost: r2(0.10 * rev * s.academy), weeks: 30 + s.academy * 10, to: s.academy + 1 };
}
export function startAcademy(s: StaffState, rev: number): { ok: boolean; msg: string; cost: number } {
  const quote = quoteAcademy(s, rev);
  if (!quote.ok) return { ok: false, msg: quote.why ?? "Can't start that.", cost: 0 };
  s.project = { weeksLeft: quote.weeks, weeksTotal: quote.weeks, cost: quote.cost, to: quote.to };
  return { ok: true, msg: `Work starts on academy level ${quote.to}. It takes ${quote.weeks} weeks.`, cost: quote.cost };
}

/** Prospects each summer: 3 at levels 1 and 2, 4 at levels 3 and 4, 5 at level 5. */
export const intakeSize = (level: number): number => 3 + Math.floor((clamp(Math.round(level), 1, ACADEMY_MAX) - 1) / 2);

/** One week of work. Returns a message when something finishes. */
export function advanceAcademy(s: StaffState): string | undefined {
  const p = s.project;
  if (!p) return undefined;
  p.weeksLeft -= 1;
  if (p.weeksLeft > 0) return undefined;
  s.academy = p.to;
  s.project = undefined;
  return `The academy upgrade is finished. It is now level ${s.academy}.`;
}

const PROSPECT_TRAITS = ["Two-footed", "Rapid over five yards", "Reads the game early", "Aerially dominant", "Dead-ball specialist", "Never hides from the ball", "Schooled at a big academy", "Late developer", "Street footballer", "Captain material", "Injury-prone", "Raw but fearless"];
const P_FIRST = ["Jack", "Harry", "George", "Charlie", "Alfie", "Leo", "Oscar", "Arthur", "Noah", "Reggie", "Teddy", "Archie", "Henry", "Josh", "Liam", "Callum", "Ryan", "Adam", "Ben", "Sam", "Luke", "Joe", "Dan", "Tom", "Will", "Alex", "Chris", "Matt", "Jamie", "Kyle"];
const P_LAST = ["Smith", "Jones", "Taylor", "Brown", "Williams", "Wilson", "Johnson", "Davies", "Robinson", "Wright", "Thompson", "Evans", "Walker", "White", "Roberts", "Green", "Hall", "Wood", "Harris", "Martin", "Clarke", "Lewis", "Young", "King", "Baker", "Adams", "Nelson", "Hill", "Campbell", "Mitchell"];
const POSES: Pos[] = ["G", "D", "D", "M", "M", "F"];

/** This summer's academy prospects. At level 1 with no head of youth this matches the old distribution. */
export function youthIntake(s: StaffState | undefined, season: number, rng: () => number): Prospect[] {
  const level = s?.academy ?? 1;
  const head = q(s ? best(s, "youth") : undefined);
  const n = intakeSize(level);
  const rnd = (a: number, b: number) => a + rng() * (b - a);
  const irnd = (a: number, b: number) => Math.floor(rnd(a, b + 1));
  return Array.from({ length: n }, (_, i) => {
    const pos = POSES[irnd(0, 5)] as Pos;
    const lift = (level - 1) * 1.6 + head * 2.5; // rating lift for a better academy and head of youth
    const trueRating = clamp(Math.round(rnd(52, 68) + lift), 48, 78);
    const truePotential = clamp(trueRating + irnd(4, 24) + Math.round((level - 1) * 1.2 + head * 2), trueRating, 95);
    // A head of youth narrows the range shown to you.
    const wig = () => Math.max(1, Math.round(irnd(2, 5) * (1 - 0.6 * head)));
    return {
      id: `youth${season}-${i}-${irnd(1000, 9999)}`,
      name: `${P_FIRST[irnd(0, P_FIRST.length - 1)]} ${P_LAST[irnd(0, P_LAST.length - 1)]}`,
      pos, age: irnd(16, 18),
      ratingLo: Math.max(45, trueRating - wig()), ratingHi: trueRating + wig(),
      potentialStars: clamp(Math.round((truePotential - 58) / 7), 1, 5),
      trait: PROSPECT_TRAITS[irnd(0, PROSPECT_TRAITS.length - 1)] as string,
      trueRating, truePotential,
    };
  });
}

// ---------------------------------------------------------------- scouting
export interface ScoutView { lo: number; hi: number; exact: boolean; coverage: number; region: Region }

/** How well the club can see a region: 0 for nobody, up to 1 for a top scout and a top chief scout. */
export function coverage(s: StaffState | undefined, region: Region): number {
  if (!s) return 0;
  const scout = s.staff.filter((x) => x.role === "scout" && x.region === region).sort((a, b) => b.rating - a.rating)[0];
  const chief = best(s, "chief");
  // A chief scout sees a little everywhere. A scout in the region sees most of it.
  const local = scout ? 0.35 + 0.45 * q(scout) + (scout.rating >= 55 ? 0.05 : 0) : 0;
  const general = 0.25 * q(chief);
  return clamp(local + general + (scout && chief ? 0.1 * q(chief) : 0), 0, 1);
}

/** The rating range a report shows. Your own players are exact. The truth is always inside the range. */
export function scoutView(s: StaffState | undefined, c: Career, p: MPlayer): ScoutView {
  const region = regionOf(p.nat);
  if (p.club === c.userClub) return { lo: p.rating, hi: p.rating, exact: true, coverage: 1, region };
  const cov = coverage(s, region);
  const half = Math.max(1, Math.round(6 * (1 - 0.72 * cov)));
  // A fixed offset per player, so the range is stable week to week and doesn't leak the answer.
  const h = hash(`${s?.scoutSeed ?? 0}:${p.id}`);
  const off = Math.round(((h % 1000) / 1000 - 0.5) * 2 * (half - 0.5));
  const lo = Math.round(p.rating) - half + off, hi = Math.round(p.rating) + half + off;
  const trueLo = Math.min(lo, Math.floor(p.rating)), trueHi = Math.max(hi, Math.ceil(p.rating));
  return { lo: clamp(trueLo, 30, 99), hi: clamp(trueHi, 30, 99), exact: false, coverage: cov, region };
}

// ---------------------------------------------------------------- season turn
/** Once a year: contracts run down, staff age, good ones may be poached, the shortlist is refreshed. */
export function staffSeasonEnd(s: StaffState, season: number, prestige: number): string[] {
  const lines: string[] = [];
  const keep: Staffer[] = [];
  for (const x of s.staff) {
    x.years -= 1;
    x.age += 1;
    // A good coach tends to improve, an old one slips.
    x.rating = clamp(x.rating + (rand(s) < 0.35 ? 1 : 0) - (x.age > 60 && rand(s) < 0.4 ? 1 : 0), 40, 95);
    if (x.years <= 0) { lines.push(`${x.name}'s contract as ${ROLE_LABEL[x.role].toLowerCase()} has run out and he has left.`); continue; }
    // Poaching: a top name at a smaller club is a target.
    const lure = Math.max(0, x.rating - 70) / 25 * clamp(1 - prestige, 0.1, 1) * 0.3;
    if (rand(s) < lure) { lines.push(`${x.name} (${ROLE_LABEL[x.role].toLowerCase()}) has been tempted away by a bigger club.`); continue; }
    keep.push(x);
  }
  s.staff = keep;
  refreshPool(s, season);
  return lines;
}
