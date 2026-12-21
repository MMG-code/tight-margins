// The Long Haul: club assets. Stadium, matchday revenue and sponsorship.
// Pure TypeScript, no framework. All state is plain JSON on `career.club`.
//
// Money is balanced so an untouched club earns what it always did:
//  - gateFactor() is exactly 1 at the starting ticket price, mood and facilities.
//  - commercialFactor() is exactly 1 with the starting sponsor deals.
// Upgrades, prices and deals then move income up or down from that baseline.
// Stadium and sponsor names are fake, built as puns on the real ones.

export type Fac = "pitch" | "lights" | "hospitality" | "fanzone" | "training";
export const FACILITIES: Fac[] = ["pitch", "lights", "hospitality", "fanzone", "training"];
export const FAC_LABEL: Record<Fac, string> = {
  pitch: "Pitch", lights: "Floodlights", hospitality: "Hospitality", fanzone: "Fan zone", training: "Training ground",
};
export const MAX_FAC = 5;
export const START_FAC = 1;

export type ProjectKind = "capacity" | Fac;
export interface Project { kind: ProjectKind; weeksLeft: number; weeksTotal: number; cost: number; addCap: number; to: number }
export interface Stadium {
  name: string; baseName: string; capacity: number; baseCapacity: number;
  condition: number; // 0..100, falls with age, restored by pitch work
  fac: Record<Fac, number>; project?: Project;
}
export type Slot = "shirt" | "stadium" | "kit";
export const SLOTS: Slot[] = ["shirt", "stadium", "kit"];
export const SLOT_LABEL: Record<Slot, string> = { shirt: "Shirt sponsor", stadium: "Stadium naming", kit: "Kit maker" };
/** Share of a club's commercial income that a slot is worth at a fair price. */
export const SLOT_SHARE: Record<Slot, number> = { shirt: 0.30, stadium: 0.12, kit: 0.10 };
const REST_SHARE = 1 - SLOTS.reduce((s, k) => s + SLOT_SHARE[k], 0); // merchandise and other
export const NO_DEAL_PREMIUM = 0.55; // a slot with no deal earns a small local fee

export type BonusKind = "league_top" | "cup_round";
export interface Bonus { kind: BonusKind; target: number; amount: number } // amount in £m, paid at season end
export interface Deal {
  id: number; slot: Slot; brand: string; category: string;
  premium: number; // 1 = fair value. Annual money is premium x slot share x commercial income
  weeksLeft: number; weeksTotal: number; bonus?: Bonus;
  named?: boolean; // a signed stadium deal that puts the brand on the ground
}
export interface ClubState {
  v: 1; club: string; league: string; r: number; nextId: number;
  stadium: Stadium;
  ticket: number; // price index, 1 = the normal price
  mood: number; // fan mood 0..100
  deals: Deal[]; offers: Deal[]; offerWeek: number;
  history: { season: number; gates: number; avgAtt: number; sold: number }[];
}

// ---------------------------------------------------------------- rng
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
export function seedOf(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// ---------------------------------------------------------------- names
// Fake grounds that pun on the real ones. Matched on a lowercase fragment of the club name.
const STADIUM_PUNS: [string, string][] = [
  ["leeds", "Ellen Road"], ["man utd", "New Trafford"], ["manchester utd", "New Trafford"], ["manchester united", "New Trafford"],
  ["man city", "Ethyad Stadium"], ["manchester city", "Ethyad Stadium"], ["arsenal", "Emirald Park"],
  ["liverpool", "Anfeld"], ["everton", "Goodish Park"], ["chelsea", "Stanford Bridge"], ["tottenham", "Hotspot Stadium"],
  ["spurs", "Hotspot Stadium"], ["newcastle", "St Jim's Park"], ["west ham", "Lundun Stadium"], ["aston villa", "Vila Park"],
  ["leicester", "Kingpin Power Stadium"], ["wolves", "Molyneaux Ground"], ["wolverhampton", "Molyneaux Ground"],
  ["southampton", "St Mary's Gate"], ["sunderland", "Stadium of Night"], ["sheffield utd", "Bramall Lame"],
  ["sheffield united", "Bramall Lame"], ["sheffield w", "Hillsborough Hall"], ["nottingham", "City Grounded"],
  ["forest", "City Grounded"], ["middlesbrough", "Riverside Stage"], ["burnley", "Turf Mooer"], ["brighton", "Amex Arena"],
  ["fulham", "Craven Cottage Pie"], ["crystal palace", "Selhurst Parc"], ["bournemouth", "Vitality Vale"],
  ["brentford", "Community Stadium Two"], ["watford", "Vicarage Lane"], ["norwich", "Carrow Roadworks"],
  ["celtic", "Keltic Park"], ["rangers", "Ibrock"], ["hearts", "Tynecastle Tower"], ["hibernian", "Easter Road Runner"],
  ["barcelona", "Camp Noo"], ["real madrid", "Bernabeau Bowl"], ["atletico", "Metropolitan Wanda"], ["sevilla", "Ramon Sanchez Pisjuan"],
  ["valencia", "Mestalla Mesa"], ["bayern", "Alliance Arena"], ["dortmund", "Signal Iguana Park"], ["leverkusen", "BayAren"],
  ["juventus", "Juvenile Stadium"], ["milan", "San Sirro"], ["inter", "San Sirro"], ["roma", "Olimpico Ruins"], ["napoli", "Diego Maradonna"],
  ["lazio", "Olimpico Lite"], ["psg", "Parc des Prances"], ["paris", "Parc des Prances"], ["marseille", "Velodrome Vel"],
  ["lyon", "Groupama Grandma"], ["ajax", "Johan Cruiff Arena"], ["psv", "Philips Fillips"], ["feyenoord", "De Kooip"],
  ["benfica", "Estadio da Loose"], ["porto", "Dragao Dragon"], ["sporting", "Alvalade Alley"],
];
const GROUND_END = ["Park", "Road", "Lane", "Ground", "Stadium", "Arena", "Fields", "Gardens", "Street"];
const GROUND_MOD = ["Old", "New", "Upper", "Lower", "Grand", "Royal", "Green", "Red"];

/** A fake stadium name for a club. Stable for the same club and seed. */
export function stadiumNameFor(club: string, seed = 0): string {
  const key = club.toLowerCase();
  for (const [frag, name] of STADIUM_PUNS) if (key.includes(frag)) return name;
  const rng = { r: seedOf(club) ^ seed };
  const words = club.replace(/\b(FC|AFC|CF|SC|United|Utd|City|Town|Athletic|Wanderers)\b/gi, "").trim().split(/\s+/).filter(Boolean);
  const head = words[0] ?? club.split(/\s+/)[0] ?? "Town";
  const mod = rand(rng) < 0.35 ? `${GROUND_MOD[ri(rng, GROUND_MOD.length)]} ` : "";
  return `${mod}${head} ${GROUND_END[ri(rng, GROUND_END.length)]}`;
}

// Fake brands that sound like the real thing. Parody, never an exact name or logo.
export const BRANDS: Record<Slot, { category: string; names: string[] }[]> = {
  shirt: [
    { category: "Airline", names: ["Emirald Airways", "Ryanwhere", "EasyGlide", "Turkish Delite Air", "Fly Qatarr", "Skylark Air"] },
    { category: "Betting", names: ["Bet364", "Bet Ted", "Bill Hill Bets", "Paddy's Pals", "Lad Brokes", "Sky Bat"] },
    { category: "Bank", names: ["Barkleys", "Santandem", "HSBD", "Standard Chattered", "Loyds", "NatWet"] },
    { category: "Telecom", names: ["Vodafoam", "EEE", "O3", "Four Mobile", "Skye Mobile", "BT Spirit"] },
    { category: "Insurance", names: ["Aviva Voter", "Admirable", "Direct Liner", "Churchhill", "Legal and Gentle"] },
  ],
  stadium: [
    { category: "Energy", names: ["Octupus Energy", "E.ON Heaven", "Brit Gas", "Shelly Power"] },
    { category: "Tech", names: ["Sumsung", "Sonny", "Microsoftt", "Googol", "Appel"] },
    { category: "Finance", names: ["Alliance Trust", "Aegon Wealth", "Vitality Lite", "Amex Express"] },
    { category: "Retail", names: ["Tesko", "Sainsbury's Sisters", "Aldy", "Morrisons Market"] },
  ],
  kit: [
    { category: "Sportswear", names: ["Adidos", "Nikey", "Pumba", "Umbra", "Kapper", "Hummell", "Macrone", "Joma Joe", "Under Armor"] },
  ],
};

// ---------------------------------------------------------------- build
/** Create the club state. `baseCapacity` comes from the club's size in finance.ts. */
export function newClubState(club: string, league: string, baseCapacity: number, seed: number): ClubState {
  const rng = { r: (seedOf(club) ^ seed) >>> 0 };
  const name = stadiumNameFor(club, seed);
  const cap = Math.max(1500, Math.round(baseCapacity / 100) * 100);
  const s: ClubState = {
    v: 1, club, league, r: rng.r, nextId: 1,
    stadium: {
      name, baseName: name, capacity: cap, baseCapacity: cap, condition: 70,
      fac: { pitch: START_FAC, lights: START_FAC, hospitality: START_FAC, fanzone: START_FAC, training: START_FAC },
    },
    ticket: 1, mood: 50, deals: [], offers: [], offerWeek: 0, history: [],
  };
  for (const slot of SLOTS) s.deals.push(makeDeal(s, slot, 1, 104, false));
  syncStadiumName(s);
  return s;
}

/** Repair or fill a saved state. Old careers have none, so it can be undefined. */
export function normalizeClub(s: ClubState | undefined, club: string, league: string, baseCapacity: number, seed: number): ClubState {
  if (!s || s.v !== 1 || s.club !== club || !s.stadium) return newClubState(club, league, baseCapacity, seed);
  s.league = league;
  s.ticket = clamp(Number.isFinite(s.ticket) ? s.ticket : 1, 0.6, 1.6);
  s.mood = clamp(Number.isFinite(s.mood) ? s.mood : 50, 0, 100);
  s.deals = Array.isArray(s.deals) ? s.deals : [];
  s.offers = Array.isArray(s.offers) ? s.offers : [];
  s.history = Array.isArray(s.history) ? s.history : [];
  for (const f of FACILITIES) s.stadium.fac[f] = clamp(Math.round(s.stadium.fac[f] ?? START_FAC), 1, MAX_FAC);
  s.stadium.capacity = Math.max(1000, Math.round(s.stadium.capacity));
  return s;
}

function pickBrand(s: ClubState, slot: Slot): { brand: string; category: string } {
  const cats = BRANDS[slot];
  const used = new Set([...s.deals, ...s.offers].map((d) => d.brand));
  for (let tries = 0; tries < 20; tries++) {
    const cat = cats[ri(s, cats.length)]!;
    const brand = cat.names[ri(s, cat.names.length)]!;
    if (!used.has(brand)) return { brand, category: cat.category };
  }
  const cat = cats[0]!;
  return { brand: cat.names[0]!, category: cat.category };
}

function makeDeal(s: ClubState, slot: Slot, premium: number, weeks: number, withBonus: boolean): Deal {
  const b = pickBrand(s, slot);
  const d: Deal = { id: s.nextId++, slot, brand: b.brand, category: b.category, premium: r2(premium), weeksLeft: weeks, weeksTotal: weeks };
  if (withBonus) {
    // A bonus trades a lower base for a payout when you do well. Cup-round bonuses are not offered yet.
    d.bonus = { kind: "league_top", target: 1 + ri(s, 5), amount: r2(0.1 + rand(s) * 0.3) };
  }
  return d;
}

// ---------------------------------------------------------------- stadium
/** The ground carries the sponsor's name only while a signed naming deal runs. */
export function syncStadiumName(s: ClubState): void {
  const naming = s.deals.find((d) => d.slot === "stadium" && d.named);
  s.stadium.name = naming ? `${naming.brand} ${s.stadium.baseName}` : s.stadium.baseName;
}

export interface ProjectQuote { ok: boolean; why?: string; cost: number; weeks: number; addCap: number; to: number }
/** Cost and time of a project. `rev` is the club's annual revenue in £m. */
export function quoteProject(s: ClubState, kind: ProjectKind, rev: number): ProjectQuote {
  const st = s.stadium;
  if (st.project) return { ok: false, why: "Another project is already under way.", cost: 0, weeks: 0, addCap: 0, to: 0 };
  if (kind === "capacity") {
    const addCap = Math.max(500, Math.round(st.capacity * 0.1 / 100) * 100);
    const cost = r2(0.30 * rev * (addCap / st.baseCapacity) * 4);
    return { ok: true, cost, weeks: 30 + Math.round(addCap / st.baseCapacity * 40), addCap, to: st.capacity + addCap };
  }
  const lvl = st.fac[kind];
  if (lvl >= MAX_FAC) return { ok: false, why: `${FAC_LABEL[kind]} is already at the top level.`, cost: 0, weeks: 0, addCap: 0, to: lvl };
  return { ok: true, cost: r2(0.07 * rev * lvl), weeks: 12 + lvl * 4, addCap: 0, to: lvl + 1 };
}

/** Start a project. The cost is returned for the caller to take from the club balance. */
export function startProject(s: ClubState, kind: ProjectKind, rev: number): { ok: boolean; msg: string; cost: number } {
  const q = quoteProject(s, kind, rev);
  if (!q.ok) return { ok: false, msg: q.why ?? "Can't start that.", cost: 0 };
  s.stadium.project = { kind, weeksLeft: q.weeks, weeksTotal: q.weeks, cost: q.cost, addCap: q.addCap, to: q.to };
  const what = kind === "capacity" ? `an extra ${q.addCap.toLocaleString("en-GB")} seats` : `${FAC_LABEL[kind]} level ${q.to}`;
  return { ok: true, msg: `Work starts on ${what}. It takes ${q.weeks} weeks.`, cost: q.cost };
}

/** The capacity that can be used while building: a stand under work loses seats. */
export function usableCapacity(s: ClubState): number {
  const p = s.stadium.project;
  if (p && p.kind === "capacity") return Math.round(s.stadium.capacity * 0.92);
  return s.stadium.capacity;
}

// ---------------------------------------------------------------- matchday
/** Share of seats a normal club fills, by league position (posFrac 1 = top, 0 = bottom). Same as finance.ts. */
export const baseFill = (posFrac: number) => clamp(0.80 + 0.17 * posFrac, 0.5, 1);

export interface Matchday { demand: number; attendance: number; fill: number; sellout: boolean }
/** Attendance for one home match. */
export function attendanceFor(s: ClubState, posFrac: number): Matchday {
  const st = s.stadium;
  const price = Math.pow(1 / s.ticket, 1.2);
  const mood = 0.85 + (s.mood / 100) * 0.30; // 1.0 at mood 50
  const comfort = 1 + 0.025 * (st.fac.fanzone - 1) + 0.01 * (st.fac.lights - 1) + (st.condition - 70) / 1000;
  const demand = st.baseCapacity * baseFill(posFrac) * price * mood * comfort;
  const cap = usableCapacity(s);
  const attendance = Math.round(Math.min(cap, demand));
  return { demand: Math.round(demand), attendance, fill: attendance / cap, sellout: demand >= cap };
}

/** Gate income multiplier against the normal club at this form. Exactly 1 at defaults. */
export function gateFactor(s: ClubState, posFrac: number): number {
  const base = s.stadium.baseCapacity * baseFill(posFrac);
  const m = attendanceFor(s, posFrac);
  const hosp = 1 + 0.06 * (s.stadium.fac.hospitality - 1);
  return (s.ticket * m.attendance * hosp) / base;
}

/** Fan mood moves with results and prices. Call after each home or away match. */
export function noteResult(s: ClubState, won: boolean, drew: boolean, goalsFor: number, goalsAgainst: number): void {
  let d = won ? 2.2 : drew ? 0.2 : -2.2;
  d += clamp((goalsFor - goalsAgainst) * 0.3, -1, 1);
  if (s.ticket > 1.15) d -= (s.ticket - 1.15) * 3;
  if (s.ticket < 0.95) d += (0.95 - s.ticket) * 3;
  s.mood = clamp(s.mood + d + (50 - s.mood) * 0.03, 0, 100);
}

// ---------------------------------------------------------------- sponsors
/** Commercial income multiplier from deals. Exactly 1 with the starting deals. */
export function commercialFactor(s: ClubState): number {
  let sum = REST_SHARE;
  for (const slot of SLOTS) {
    const d = s.deals.find((x) => x.slot === slot);
    sum += SLOT_SHARE[slot] * (d ? d.premium : NO_DEAL_PREMIUM);
  }
  return sum;
}

/** New offers for open or soon-ending slots. Better form and a fuller ground raise the premium. */
export function makeOffers(s: ClubState, posFrac: number, season: number): Deal[] {
  s.offers = [];
  const fame = clamp(0.85 + 0.25 * posFrac + (s.mood - 50) / 250 + (s.stadium.capacity / s.stadium.baseCapacity - 1) * 0.5, 0.7, 1.45);
  for (const slot of SLOTS) {
    const cur = s.deals.find((d) => d.slot === slot);
    if (cur && cur.weeksLeft > 26) continue;
    const n = 1 + ri(s, 2);
    for (let i = 0; i < n; i++) {
      const weeks = [52, 104, 156][ri(s, 3)]!;
      const bonus = rand(s) < 0.45;
      const lenAdj = weeks === 156 ? 0.96 : weeks === 52 ? 1.04 : 1;
      const premium = clamp(fame * lenAdj * (0.9 + rand(s) * 0.25) * (bonus ? 0.9 : 1), 0.5, 1.7);
      const d = makeDeal(s, slot, premium, weeks, bonus);
      s.offers.push(d);
    }
  }
  s.offerWeek = season;
  return s.offers;
}

/** Sign an offer. It replaces the deal in that slot. */
export function signOffer(s: ClubState, id: number): string {
  const i = s.offers.findIndex((d) => d.id === id);
  if (i < 0) return "That offer has gone.";
  const d = s.offers[i]!;
  s.deals = s.deals.filter((x) => x.slot !== d.slot);
  if (d.slot === "stadium") d.named = true;
  s.deals.push(d);
  s.offers = s.offers.filter((x) => x.slot !== d.slot);
  syncStadiumName(s);
  return `${d.brand} sign as your ${SLOT_LABEL[d.slot].toLowerCase()} for ${Math.round(d.weeksTotal / 52)} year${d.weeksTotal >= 104 ? "s" : ""}.`;
}

/** Annual money of a deal in £m, given the club's yearly commercial income. */
export const dealAnnual = (d: Deal, commercial: number) => r2(d.premium * SLOT_SHARE[d.slot] * commercial);

// ---------------------------------------------------------------- weekly and season
export interface WeekEvents { done?: string; expired: Deal[]; upkeep: number }
/** One matchweek. Returns what happened and the extra weekly upkeep in £m (for levels above the start). */
export function advanceWeek(s: ClubState, rev: number, weeksInSeason: number): WeekEvents {
  const out: WeekEvents = { expired: [], upkeep: 0 };
  const st = s.stadium;
  const p = st.project;
  if (p) {
    p.weeksLeft -= 1;
    if (p.weeksLeft <= 0) {
      if (p.kind === "capacity") { st.capacity += p.addCap; out.done = `The new stand opens. Capacity is now ${st.capacity.toLocaleString("en-GB")}.`; }
      else { st.fac[p.kind] = p.to; if (p.kind === "pitch") st.condition = clamp(st.condition + 12, 0, 100); out.done = `${FAC_LABEL[p.kind]} upgrade finished, level ${p.to}.`; }
      st.project = undefined;
    }
  }
  st.condition = clamp(st.condition - 0.12 + 0.03 * (st.fac.pitch - 1), 20, 100);
  for (const d of s.deals) d.weeksLeft -= 1;
  const gone = s.deals.filter((d) => d.weeksLeft <= 0);
  if (gone.length) {
    out.expired = gone;
    s.deals = s.deals.filter((d) => d.weeksLeft > 0);
    // A lapsed deal is renewed at fair value with a new brand so no slot sits empty for long.
    for (const g of gone) s.deals.push(makeDeal(s, g.slot, 0.9 + rand(s) * 0.2, 52, false));
    syncStadiumName(s);
  }
  const levels = FACILITIES.reduce((sum, f) => sum + (st.fac[f] - START_FAC), 0);
  out.upkeep = r2(0.004 * rev * levels / Math.max(1, weeksInSeason));
  return out;
}

/** Season end bonuses in £m. `leaguePos` is 1-indexed. `cupRound` is the furthest round reached (0 if none). */
export function settleBonuses(s: ClubState, leaguePos: number, cupRound: number, commercial: number): { total: number; lines: string[] } {
  let total = 0;
  const lines: string[] = [];
  for (const d of s.deals) {
    const b = d.bonus;
    if (!b) continue;
    const hit = b.kind === "league_top" ? leaguePos <= b.target : cupRound >= b.target;
    if (hit) {
      const pay = r2(b.amount * Math.max(0.5, commercial / 10));
      total += pay;
      lines.push(`${d.brand} bonus: £${pay.toFixed(2)}m`);
    }
  }
  return { total: r2(total), lines };
}
