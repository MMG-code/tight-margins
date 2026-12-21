// Tight Margins — content depth pack 2 (Muse content lane).
// Additive only: no engine, balance, save-shape or styling changes. Every
// line is template-driven from real in-game state (career table/squad, clue
// count, cup run); the colour around it is invented in-world broadcast copy
// aligned with Gamer's Floodlight UI — studio desk, under the lights, back
// pages — with no real-world claims. Pack 1 lives in hub.ts/complexity.ts;
// this module only adds variety on top and never overrides it.
import { ageOf, squadOf, tableOf, type Career, type MPlayer } from "./career";
import { hubOf, squadHub, type DiscourseEvent, type HubState, type NewsItem } from "./hub";

interface Content2State extends HubState {
  lastContentWeek?: number; lastContentSeason?: number;
  lastDiscourse2Week?: number; lastDiscourse2Season?: number;
}
const cx2Of = (c: Career): Content2State => hubOf(c) as Content2State;

// Deterministic per career/week/salt, same approach as hub.ts, so copy does
// not reshuffle on re-render and rigs can assert exact behaviour.
function seeded(c: Career, salt: number): () => number {
  let s = (c.startSeason * 7919 + c.season * 104729 + c.week * 1299709 + salt * 2246822519) >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
const pick = <T,>(rng: () => number, arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)] as T;
const hash = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
};
const pickSeeded = <T,>(seed: string, arr: readonly T[]): T => arr[hash(seed) % arr.length] as T;
const ord = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th"}`;

// ---------------------------------------------------------------- manager news
// Each pool is [headline, body] templates over a shared context. A story only
// fires when its trigger is true in the career, so the back pages always
// describe the season actually being played.
interface NewsCtx {
  club: string; manager: string; pos: number; size: number; pts: number;
  p: number; w: number; d: number; l: number; gf: number; ga: number;
  confidence: number; expectation: string; fanMood: number;
  morale: number; fitness: number; chemistry: number;
  star?: MPlayer; scorer?: MPlayer; creator?: MPlayer; keeper?: MPlayer;
  kid?: MPlayer; veteran?: MPlayer; captain?: MPlayer | null;
  injured: number; expiring: number; wantaway: number;
}
type NewsTpl = [(x: NewsCtx) => string, (x: NewsCtx) => string];

const TERRACE_HIGH: NewsTpl[] = [
  [(x) => `Under the lights, ${x.club} believe`, (x) => `${ord(x.pos)} in the table, ${x.pts} points on the board, and the away end is singing the manager's name. Fan mood ${x.fanMood}/100 and climbing.`],
  [(x) => `The studio desk is talking about ${x.club}`, (x) => `Pundits who wrote ${x.manager} off in August are quietly rewriting their notes. ${x.w} wins from ${x.p} will do that.`],
  [(x) => `Scarves up: ${x.club} fans dare to dream`, (x) => `Expectation was ${x.expectation.toLowerCase()}. The terrace has upgraded its ambitions, and who can blame them at ${ord(x.pos)}?`],
  [(x) => `${x.club} ticket office cannot keep up`, (x) => `Demand is surging with the team ${ord(x.pos)} and scoring ${x.gf} already. The queue tells its own story.`],
];
const TERRACE_LOW: NewsTpl[] = [
  [(x) => `Boos under the floodlights at ${x.club}`, (x) => `${ord(x.pos)}, ${x.l} defeats, and patience is thinning. Fan mood down at ${x.fanMood}/100 — ${x.manager} needs a result, fast.`],
  [(x) => `The phone-ins have turned on ${x.manager}`, (x) => `Callers want answers after ${x.p} games and only ${x.w} wins. The board expectation — ${x.expectation.toLowerCase()} — feels a long way off.`],
  [(x) => `${x.club} fans vote with their feet`, (x) => `Empty seats are appearing with the side ${ord(x.pos)}. Nothing concentrates a boardroom mind like a quiet stadium.`],
  [(x) => `Banner watch: pressure builds at ${x.club}`, (x) => `Supporters are organising, and not for a party. Confidence in the dugout stands at ${x.confidence}%.`],
];
const DRESSING_ROOM: NewsTpl[] = [
  [(x) => `Inside the ${x.club} dressing room`, (x) => `Morale ${x.morale}/100, chemistry ${x.chemistry}/100. ${x.morale >= 65 ? "This is a group that would run through walls for each other right now." : x.morale >= 50 ? "Steady, professional, waiting for a spark." : "Heads are down and the senior players know it."}`],
  [(x) => `Training-ground whispers at ${x.club}`, (x) => `Fitness across the XI averages ${x.fitness}/100. ${x.fitness >= 88 ? "Sharp legs, sharper passing — the tempo in training is fierce." : "Heavy legs are showing; expect rotation before long."}`],
  [(x) => `${x.captain?.name ?? "The captain"} sets the standard`, (x) => `The armband is doing quiet work at ${x.club}. Standards in training, standards on matchday — the squad follows.`],
  [(x) => `No egos, no passengers at ${x.club}`, (x) => `Chemistry ${x.chemistry}/100 does not happen by accident. ${x.manager} has built a group, not just a team sheet.`],
];
const PLAYER_STORY: NewsTpl[] = [
  [(x) => `${x.scorer?.name} cannot stop scoring`, (x) => `${x.scorer?.seasonGoals} goals this season and defenders are backing off him. The golden-boot chatter has started early.`],
  [(x) => `The creator: ${x.creator?.name} pulls the strings`, (x) => `${x.creator?.seasonAssists} assists already. Every ${x.club} attack seems to pass through him first.`],
  [(x) => `${x.keeper?.name}, the last line`, (x) => `Form ${x.keeper?.form.toFixed(1)} between the sticks. ${x.club} have conceded ${x.ga}; without him, it could be far worse.`],
  [(x) => `Wonderkid watch, part two: ${x.kid?.name}`, (x) => `Still a teenager in football terms and already ${x.kid?.seasonApps} appearances deep. The academy coaches are beaming; the scouts are circling.`],
  [(x) => `The old head: ${x.veteran?.name} rolls on`, (x) => `${x.veteran?.seasonApps} appearances this season from a man written off years ago. Experience is the one stat you cannot buy.`],
  [(x) => `${x.star?.name} is box office`, (x) => `Form ${x.star?.form.toFixed(1)}, ${x.star?.seasonGoals} goals, ${x.star?.seasonAssists} assists. Neutral fans are tuning in for him alone.`],
];
const SEASON_PHASE: NewsTpl[] = [
  [(x) => `Opening chapters: ${x.club} set their stall out`, (x) => `${x.p} games in, ${ord(x.pos)} in the table. Early tables lie, but habits do not — and ${x.manager}'s habits look sound.`],
  [(x) => `The winter grind arrives for ${x.club}`, (x) => `Mud, floodlights and three games a week. Squad depth, not star power, decides this stretch. ${x.injured} currently in the treatment room.`],
  [(x) => `Run-in nerves at ${x.club}`, (x) => `Every point is magnified now. ${ord(x.pos)} with ${x.pts} points — ${x.manager} will not sleep properly until May.`],
  [(x) => `Final-stretch fever grips ${x.club}`, (x) => `The maths is on every supporter's phone. ${x.w} wins, ${x.d} draws, ${x.l} defeats: the story of the season in three numbers.`],
];
const SQUAD_NEWS: NewsTpl[] = [
  [(x) => `Contract watch: ${x.expiring} deals running down`, (x) => `${x.expiring} ${x.club} players are into the final stretch of their contracts. Renew, sell, or watch value walk away for free.`],
  [(x) => `Treatment room bulletin at ${x.club}`, (x) => `${x.injured} players sidelined. The physio department is earning its money; ${x.manager} is earning his grey hairs.`],
  [(x) => `Wantaway watch at ${x.club}`, (x) => `${x.wantaway} player${x.wantaway === 1 ? "" : "s"} would rather be elsewhere. Handle it well and the squad rallies; handle it badly and it spreads.`],
  [(x) => `Goals at both ends for ${x.club}`, (x) => `${x.gf} scored, ${x.ga} conceded in ${x.p} games. ${x.gf > x.ga ? "Entertainment guaranteed — the neutrals love it." : "The neutrals love it. The manager, rather less so."}`],
];
const BOARDROOM: NewsTpl[] = [
  [(x) => `Boardroom watch: confidence at ${x.confidence}%`, (x) => `${x.confidence >= 70 ? "Smiles in the directors' box and talk of backing the manager further." : x.confidence >= 45 ? "Neither panic nor celebration upstairs — a watching brief." : "Silence from the board is never a good sign. The next fortnight matters."}`],
  [(x) => `The expectation game at ${x.club}`, (x) => `The brief was ${x.expectation.toLowerCase()}. Sitting ${ord(x.pos)}, ${x.manager} is ${x.confidence >= 60 ? "ahead of schedule" : "feeling the gap between brief and reality"}.`],
];

export const MANAGER_NEWS_POOLS = { TERRACE_HIGH, TERRACE_LOW, DRESSING_ROOM, PLAYER_STORY, SEASON_PHASE, SQUAD_NEWS, BOARDROOM };

/** Pack-2 back pages: up to two extra stories a week, idempotent per week. */
export function contentNews(c: Career): NewsItem[] {
  const st = cx2Of(c);
  if (st.lastContentWeek === c.week && st.lastContentSeason === c.season) return [];
  st.lastContentWeek = c.week; st.lastContentSeason = c.season;
  const club = c.clubs[c.userClub];
  if (!club || club.league === "OUT" || club.p < 2) return [];
  const table = tableOf(c, club.league);
  const pos = table.findIndex((t) => t.name === c.userClub) + 1;
  if (pos < 1) return [];
  const squad = squadOf(c, c.userClub);
  const hub = squadHub(c);
  const by = (f: (p: MPlayer) => number) => [...squad].sort((a, b) => f(b) - f(a))[0];
  const x: NewsCtx = {
    club: c.userClub, manager: c.managerName, pos, size: table.length,
    pts: club.pts, p: club.p, w: club.w, d: club.d, l: club.l, gf: club.gf, ga: club.ga,
    confidence: club.confidence, expectation: club.expectation,
    fanMood: Math.round(st.fanMood ?? 60), morale: hub.morale,
    fitness: hub.fitness, chemistry: hub.chemistry,
    star: by((p) => p.form), scorer: by((p) => p.seasonGoals),
    creator: by((p) => p.seasonAssists),
    keeper: squad.filter((p) => p.pos === "G").sort((a, b) => b.form - a.form)[0],
    kid: squad.filter((p) => ageOf(p, c.season) <= 20 && p.seasonApps >= 3)
      .sort((a, b) => b.seasonApps - a.seasonApps)[0],
    veteran: squad.filter((p) => ageOf(p, c.season) >= 33 && p.seasonApps >= 5)
      .sort((a, b) => b.seasonApps - a.seasonApps)[0],
    captain: hub.captain,
    injured: squad.filter((p) => p.injured > 0).length,
    expiring: squad.filter((p) => p.contract <= 1).length,
    wantaway: squad.filter((p) => p.wantaway).length,
  };
  const rng = seeded(c, 71);
  const candidates: { kind: NewsItem["kind"]; tpl: NewsTpl }[] = [];
  const add = (kind: NewsItem["kind"], pool: NewsTpl[], when: boolean) => {
    if (when && pool.length) candidates.push({ kind, tpl: pick(rng, pool) });
  };
  add("fans", TERRACE_HIGH, x.fanMood >= 68 || pos <= 4);
  add("fans", TERRACE_LOW, x.fanMood <= 42 || pos >= table.length - 2);
  add("player", DRESSING_ROOM, true);
  add("player", PLAYER_STORY.filter((_, i) =>
    [x.scorer && x.scorer.seasonGoals >= 5, x.creator && x.creator.seasonAssists >= 4,
     x.keeper && x.keeper.form >= 7.2, !!x.kid, !!x.veteran,
     x.star && x.star.form >= 7.4][i]), true);
  add("press", SEASON_PHASE, true);
  add("press", SQUAD_NEWS.filter((_, i) =>
    [x.expiring >= 3, x.injured >= 2, x.wantaway >= 1, club.p >= 8][i]), true);
  add("board", BOARDROOM, club.p >= 5);
  // Two stories max, shuffled deterministically so pools rotate week to week.
  const chosen = candidates
    .map((cand) => ({ cand, k: rng() })).sort((a, b) => a.k - b.k)
    .slice(0, 2).map((y) => y.cand);
  let id = (st.newsFeed?.[0]?.id ?? 0) + 500;
  const items: NewsItem[] = chosen.map(({ kind, tpl }) => ({
    id: id++, season: c.season, week: c.week, kind,
    headline: tpl[0](x), body: tpl[1](x),
  }));
  if (items.length) st.newsFeed = [...items.reverse(), ...(st.newsFeed ?? [])].slice(0, 60);
  return items;
}

// ------------------------------------------------------------- discourse pack 2
// New conversations pack 1 does not raise. Kinds reuse the existing union so
// resolveDiscourse effects stay exactly as labelled: praise = public/grounded,
// captain = back him/standards, minutes = promise/honest/loan,
// contract = talks/prove it/silence.
interface DiscourseTpl {
  kind: DiscourseEvent["kind"];
  find: (c: Career, squad: MPlayer[]) => MPlayer | undefined;
  title: (p: MPlayer, c: Career) => string;
  body: (p: MPlayer, c: Career) => string;
  choices: { label: string; effect: string }[];
}
const PRAISE_CHOICES = [
  { label: "Praise him publicly", effect: "morale+5, fans love it" },
  { label: "Keep his feet on the ground", effect: "morale+1, focus stays" },
];
export const DISCOURSE2: DiscourseTpl[] = [
  { kind: "praise",
    find: (c, s) => s.filter((p) => p.pos === "G" && p.form >= 7.4 && p.seasonApps >= 5)
      .sort((a, b) => b.form - a.form)[0],
    title: (p) => `${p.name} is a wall right now`,
    body: (p) => `Form ${p.form.toFixed(1)} in goal. Keepers notice when a manager notices.`,
    choices: PRAISE_CHOICES },
  { kind: "praise",
    find: (c, s) => s.filter((p) => ageOf(p, c.season) <= 20 && p.seasonApps >= 5 && p.form >= 7.0)
      .sort((a, b) => b.form - a.form)[0],
    title: (p) => `${p.name} has arrived`,
    body: (p, c) => `Age ${ageOf(p, c.season)}, ${p.seasonApps} appearances, and he looks like he belongs. The academy staff are taking a bow.`,
    choices: PRAISE_CHOICES },
  { kind: "praise",
    find: (c, s) => s.filter((p) => ageOf(p, c.season) >= 33 && p.seasonApps >= 8 && p.morale >= 60)
      .sort((a, b) => b.seasonApps - a.seasonApps)[0],
    title: (p) => `${p.name}, the dressing-room elder`,
    body: (p) => `${p.seasonApps} appearances this season and the young lads hang on his every word. A word of thanks goes a long way.`,
    choices: PRAISE_CHOICES },
  { kind: "captain",
    find: (c, s) => { const h = squadHub(c); return h.captain && h.morale >= 72 ? h.captain : undefined; },
    title: () => "The captain brings good news",
    body: (p, c) => `${p.name} says the dressing room has never been tighter. Squad morale ${squadHub(c).morale}/100. Credit where it is due?`,
    choices: [
      { label: "Back the captain, team meeting", effect: "squad morale+3" },
      { label: "Tell him standards come first", effect: "captain morale-4, discipline up" }] },
  { kind: "minutes",
    find: (c, s) => s.filter((p) => p.injured >= 6 && p.rating >= 70)
      .sort((a, b) => b.injured - a.injured)[0],
    title: (p) => `${p.name} fears being forgotten`,
    body: (p) => `Out for around ${p.injured} more weeks and watching others take his shirt. Injured players need managing too.`,
    choices: [
      { label: "Promise him a run in the side", effect: "morale+6" },
      { label: "Be honest: others are ahead of him", effect: "morale-3, no false hope" },
      { label: "Offer a loan move", effect: "morale+2, loan interest" }] },
  { kind: "contract",
    find: (c, s) => s.filter((p) => p.contract <= 1 && p.rating < 72 && p.seasonApps >= 10)
      .sort((a, b) => b.seasonApps - a.seasonApps)[0],
    title: (p) => `${p.name} wants security`,
    body: (p) => `${p.seasonApps} appearances this season from a squad man whose deal is running down. Loyalty, or leverage?`,
    choices: [
      { label: "Open renewal talks now", effect: "morale+5" },
      { label: "Ask him to prove it on the pitch", effect: "form push, morale-2" },
      { label: "Stay silent for now", effect: "morale-4, rumours grow" }] },
];

/** At most one pack-2 conversation a week, and never alongside an open one. */
export function maybeDiscourse2(c: Career): DiscourseEvent | null {
  const st = cx2Of(c);
  st.discourse ??= [];
  if (st.lastDiscourse2Week === c.week && st.lastDiscourse2Season === c.season) return null;
  if (st.discourse.some((d) => !d.resolved)) return null;
  st.lastDiscourse2Week = c.week; st.lastDiscourse2Season = c.season;
  const squad = squadOf(c, c.userClub);
  const rng = seeded(c, 83);
  const live = DISCOURSE2
    .map((tpl) => ({ tpl, p: tpl.find(c, squad) }))
    .filter((y): y is { tpl: DiscourseTpl; p: MPlayer } => !!y.p);
  if (!live.length || rng() < 0.35) return null;
  const { tpl, p } = pick(rng, live);
  const ev: DiscourseEvent = {
    id: (st.discourse[0]?.id ?? 0) + 500, season: c.season, week: c.week,
    playerId: p.id, kind: tpl.kind, title: tpl.title(p, c), body: tpl.body(p, c),
    choices: tpl.choices,
  };
  st.discourse = [ev, ...st.discourse].slice(0, 40);
  return ev;
}

// ------------------------------------------------------------------ Guess Who
export interface Beat { kicker: string; line: string }
const GUESS_EARLY = [
  "First clue, first instincts. The studio desk is watching.",
  "One clue in and the silhouette already looks familiar.",
  "Under the lights, every guess is a statement.",
  "The floodlights are on. Trust the first name that came to mind?",
];
const GUESS_MID = [
  "Halfway through the clues. The picture is sharpening.",
  "The trail is warm now — one club badge could crack it.",
  "Somewhere in your memory, this career is filed away.",
  "The desk is split. This is where good players earn it.",
];
const GUESS_LATE = [
  "Last clues, last chances. Name him or lose him.",
  "The silhouette is nearly a face. Say the name.",
  "Everything is on the table now — no hiding place.",
  "Final stretch under the lights. Commit.",
];
const GUESS_WON_FAST = [
  "Solved in a flash. That is elite recall.",
  "Barely needed the clues. The desk applauds.",
  "Instant recognition — a proper football brain.",
];
const GUESS_WON = [
  "Got him. The clues fell into place.",
  "Correct — patience and memory win the day.",
  "Named under the lights. Well played.",
];
const GUESS_WON_LATE = [
  "At the death! The last clue did the heavy lifting.",
  "Scraped home, but they all count.",
  "Down to the wire — and you held your nerve.",
];
const GUESS_LOST = [
  "The silhouette keeps its secret this time.",
  "So close, yet the name stayed hidden.",
  "The desk got it. You will get the next one.",
];
const GUESS_GAVE_UP = [
  "White flag raised. Some silhouettes are just cruel.",
  "You waved it through — the reveal still stings.",
];
export const GUESS_POOLS = { GUESS_EARLY, GUESS_MID, GUESS_LATE, GUESS_WON_FAST, GUESS_WON, GUESS_WON_LATE, GUESS_LOST, GUESS_GAVE_UP };

/** Narrative beat for a Guess Who round, from clue count and outcome only. */
export function guessBeat(o: {
  shown: number; total: number; done: boolean; won: boolean; gaveUp?: boolean; seed: string;
}): Beat {
  const s = `${o.seed}|${o.shown}|${o.done}|${o.won}`;
  if (o.done && o.won)
    return { kicker: "Full time · solved",
      line: pickSeeded(s, o.shown <= 3 ? GUESS_WON_FAST : o.shown >= o.total - 1 ? GUESS_WON_LATE : GUESS_WON) };
  if (o.done)
    return { kicker: o.gaveUp ? "Full time · waved through" : "Full time · unsolved",
      line: pickSeeded(s, o.gaveUp ? GUESS_GAVE_UP : GUESS_LOST) };
  const frac = o.total > 0 ? o.shown / o.total : 0;
  return frac >= 0.75
    ? { kicker: "Final clues", line: pickSeeded(s, GUESS_LATE) }
    : frac >= 0.4
      ? { kicker: "The trail warms", line: pickSeeded(s, GUESS_MID) }
      : { kicker: "Under the lights", line: pickSeeded(s, GUESS_EARLY) };
}

// ------------------------------------------------------------------ Draft Cup
const CUP_WON = [
  "Champions under the lights. Drafted, built, delivered.",
  "The trophy lift, studio lights blazing. What a run.",
  "From first pick to final whistle — a masterclass in squad building.",
  "Silverware secured. The desk is calling it a drafting clinic.",
];
const CUP_FINAL_LOSS = [
  "So close to the trophy. The final is the cruellest round.",
  "Beaten at the last hurdle — but what a cup run.",
  "Runners-up under the lights. Draft again and finish the job.",
];
const CUP_DEEP = [
  "A deep run, ended by fine margins. The bracket is merciless.",
  "Knocked out late on. One more scorer and who knows?",
  "The dream dies in the latter rounds — margins, always margins.",
];
const CUP_EARLY = [
  "Out early. The draft board giveth, the bracket taketh away.",
  "A short cup story this time. Rebuild and go again.",
  "First hurdles are the slipperiest. Shake it off.",
];
const CUP_BLOWOUT_WIN = [
  "A rout on the road to glory — goals everywhere.",
  "Clinical. The opposition never laid a glove on you.",
];
const CUP_SHUTOUT = [
  "Clean sheets win cups. Your back line was a wall.",
  "Nothing got past that defence all tournament.",
];
export const CUP_POOLS = { CUP_WON, CUP_FINAL_LOSS, CUP_DEEP, CUP_EARLY, CUP_BLOWOUT_WIN, CUP_SHUTOUT };

/** Narrative beat for a finished Draft Cup run, from results only. */
export function cupBeat(o: {
  won: boolean; played: number; totalRounds: number; gf: number; ga: number; seed: string;
}): Beat {
  const s = `${o.seed}|${o.played}|${o.gf}|${o.ga}`;
  if (o.won && o.ga === 0 && o.played >= 3)
    return { kicker: "Champions · shutout run", line: pickSeeded(s, CUP_SHUTOUT) };
  if (o.won && o.played > 0 && o.gf / o.played >= 3)
    return { kicker: "Champions · goal rush", line: pickSeeded(s, CUP_BLOWOUT_WIN) };
  if (o.won) return { kicker: "Champions", line: pickSeeded(s, CUP_WON) };
  if (o.played >= o.totalRounds) return { kicker: "Beaten finalists", line: pickSeeded(s, CUP_FINAL_LOSS) };
  if (o.played >= Math.max(2, o.totalRounds - 1)) return { kicker: "Deep run", line: pickSeeded(s, CUP_DEEP) };
  return { kicker: "Early exit", line: pickSeeded(s, CUP_EARLY) };
}

// --------------------------------------------------------------------- counts
const countPools = (pools: Record<string, readonly unknown[]>) =>
  Object.values(pools).reduce((a, p) => a + p.length, 0);
export const CONTENT2_COUNTS = {
  managerNewsTemplates: countPools(MANAGER_NEWS_POOLS),
  discourseTemplates: DISCOURSE2.length,
  guessWhoLines: countPools(GUESS_POOLS),
  draftCupLines: countPools(CUP_POOLS),
};
