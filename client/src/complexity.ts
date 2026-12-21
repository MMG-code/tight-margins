// Tight Margins: The Long Haul — manager complexity, slice 2 (Muse lane).
// Board archetypes, press conferences, promises and news-cycle articles.
// Additive only: state hangs off Career.hub (optional fields), old saves load
// untouched. Template-driven from real career state; invented in-world colour,
// no real-world claims. Theme-agnostic: UI uses existing panel/chip classes.
import { ageOf, squadOf, tableOf, seasonLabel, type Career, type MPlayer } from "./career";
import { hubOf, squadHub, type HubState, type NewsItem } from "./hub";

export type BoardArchetype =
  | "patient" | "trigger-happy" | "ambitious" | "frugal" | "interfering" | "local-hero";

export interface BoardProfile {
  id: BoardArchetype; label: string; blurb: string;
  patience: number;      // weeks of poor form tolerated before pressure bites
  ambition: number;      // 0-100, how hard expectation pushes
  spending: number;      // 0-100, appetite for fees/wages
  interference: number;  // 0-100, how often they meddle
  sackLine: number;      // confidence % at which sacking talk starts (display/hook)
}
export const BOARD_PROFILES: Record<BoardArchetype, BoardProfile> = {
  patient: { id: "patient", label: "The Patient Project", patience: 14, ambition: 45, spending: 50, interference: 15, sackLine: 8,
    blurb: "Long-term builders. They judge the direction of travel, not one bad month." },
  "trigger-happy": { id: "trigger-happy", label: "The Revolving Door", patience: 5, ambition: 70, spending: 65, interference: 55, sackLine: 28,
    blurb: "Three bad results and the statement is already drafted. Win, or else." },
  ambitious: { id: "ambitious", label: "The Climbers", patience: 9, ambition: 92, spending: 80, interference: 40, sackLine: 18,
    blurb: "Promotion, Europe, silverware — and they want it this season, not next." },
  frugal: { id: "frugal", label: "The Bean Counters", patience: 11, ambition: 35, spending: 18, interference: 30, sackLine: 14,
    blurb: "Every pound is accounted for. Sell high, buy smart, never panic-buy." },
  interfering: { id: "interfering", label: "The Meddlers", patience: 8, ambition: 60, spending: 55, interference: 92, sackLine: 20,
    blurb: "Team news by text message. They have opinions on your XI, daily." },
  "local-hero": { id: "local-hero", label: "The Local Heroes", patience: 12, ambition: 50, spending: 40, interference: 25, sackLine: 10,
    blurb: "Community first. Youth, local lads and honest graft matter as much as points." },
};

export interface Promise {
  id: number; season: number; week: number;
  kind: "minutes" | "contract" | "signing" | "youth" | "result";
  text: string; playerId?: string; dueWeek: number; kept?: boolean;
}
export interface PressEvent {
  id: number; season: number; week: number;
  question: string; context: string;
  answers: { label: string; effect: string }[];
  resolved?: string;
}
// HubState extension (declared here to avoid editing hub.ts shape in two places;
// fields are optional and serialize with the career).
export interface ComplexityState extends HubState {
  boardArchetype?: BoardArchetype;
  boardClub?: string;
  promises?: Promise[];
  press?: PressEvent[];
  lastPressWeek?: number;
  sagaPlayerId?: string; sagaWeeks?: number;
}
export const cxOf = (c: Career): ComplexityState => hubOf(c) as ComplexityState;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
function seeded(c: Career, salt: number): () => number {
  let s = (c.startSeason * 7919 + c.season * 104729 + c.week * 1299709 + salt * 2654435761) >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
const pick = <T,>(rng: () => number, arr: T[]): T => arr[Math.floor(rng() * arr.length)] as T;
function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Board personality is stable per club+career, re-rolled when you change club. */
export function boardProfile(c: Career): BoardProfile {
  const cx = cxOf(c);
  if (!cx.boardArchetype || cx.boardClub !== c.userClub) {
    const ids = Object.keys(BOARD_PROFILES) as BoardArchetype[];
    cx.boardArchetype = ids[hashStr(`${c.userClub}|${c.startSeason}`) % ids.length];
    cx.boardClub = c.userClub;
  }
  return BOARD_PROFILES[cx.boardArchetype as BoardArchetype];
}

const BOARD_LINES: Record<BoardArchetype, { good: string[]; bad: string[]; meddle: string[] }> = {
  patient: {
    good: ["The board see the plan taking shape and say so publicly.",
      "A quiet word of backing: keep building, the project is on track."],
    bad: ["Results are poor, but the board preach patience — for now.",
      "The board ask for signs of progress, not miracles. Yet."],
    meddle: ["The board suggest a fans' forum to explain the project."] },
  "trigger-happy": {
    good: ["The board are delighted — this week. They always are, briefly.",
      "A rare vote of confidence, delivered with a smile that doesn't reach the eyes."],
    bad: ["Emergency board meeting called. Nobody will say why.",
      "Sources say a shortlist of replacements already exists."],
    meddle: ["A director has been seen in the dressing-room corridor. Again."] },
  ambitious: {
    good: ["The board are talking about the next level already. Spend it well.",
      "Ambition is contagious in the boardroom this week."],
    bad: ["Second best is not the brief. The board want answers.",
      "The board remind you: this club does not do nearly."],
    meddle: ["The board have a marquee name in mind. It is not your name."] },
  frugal: {
    good: ["The accounts look healthy and the board are quietly pleased.",
      "Value for money: the board's favourite trophy, retained."],
    bad: ["The board audit the wage bill before they audit results.",
      "Every expensive substitute is being counted in the boardroom."],
    meddle: ["The board ask why the third-choice keeper earns that much."] },
  interfering: {
    good: ["The board take partial credit for the run of form. Naturally.",
      "A director claims his half-time text changed the game."],
    bad: ["Team selection 'suggestions' arrive before training.",
      "The board want a say in January. A big say."],
    meddle: ["Why isn't the young lad starting? The board are asking. Loudly."] },
  "local-hero": {
    good: ["The board praise the academy lads and the away end in one breath.",
      "Community day at the ground; the manager is front and centre."],
    bad: ["The board worry the club is losing its identity.",
      "Season-ticket holders are restless; the board feel it first."],
    meddle: ["The board would love a local debut before Christmas."] },
};

/** Weekly board action: one legible line + a small confidence nudge. Idempotent
 *  per week via lastBoardWeek stored on the complexity state. */
export function boardAction(c: Career): string | null {
  const cx = cxOf(c) as ComplexityState & { lastBoardWeek?: number; lastBoardSeason?: number };
  if (cx.lastBoardWeek === c.week && cx.lastBoardSeason === c.season) return null;
  cx.lastBoardWeek = c.week; cx.lastBoardSeason = c.season;
  const club = c.clubs[c.userClub];
  if (!club) return null;
  const profile = boardProfile(c);
  const rng = seeded(c, 31);
  const lines = BOARD_LINES[profile.id];
  const meddling = rng() * 100 < profile.interference * 0.35;
  const line = meddling ? pick(rng, lines.meddle)
    : club.confidence >= 60 ? pick(rng, lines.good)
    : club.confidence <= 38 ? pick(rng, lines.bad) : null;
  if (!line) return null;
  // Archetype pressure: trigger-happy/ambitious boards erode confidence faster
  // when below expectation; patient/local boards cushion it. Capped, legible.
  const drift = club.confidence <= 38
    ? (profile.id === "trigger-happy" ? -2 : profile.id === "ambitious" ? -1
      : profile.id === "patient" || profile.id === "local-hero" ? 1 : 0)
    : club.confidence >= 75 && profile.id === "ambitious" ? 1 : 0;
  if (drift) club.confidence = clamp(club.confidence + drift, 0, 100);
  const item: NewsItem = {
    id: ((cx.newsFeed?.[0]?.id ?? 0) + 1), season: c.season, week: c.week,
    kind: "board", headline: `${profile.label}: boardroom watch`,
    body: `${line} Confidence ${club.confidence}%. Patience: about ${profile.patience} poor weeks before pressure bites; sack talk starts near ${profile.sackLine}%.`,
  };
  cx.newsFeed = [item, ...(cx.newsFeed ?? [])].slice(0, 60);
  return line;
}

/** News-cycle articles from real career state: sagas, pressure, hype, dogfights. */
export function newsCycle(c: Career): NewsItem[] {
  const cx = cxOf(c) as ComplexityState & { lastCycleWeek?: number; lastCycleSeason?: number };
  if (cx.lastCycleWeek === c.week && cx.lastCycleSeason === c.season) return [];
  cx.lastCycleWeek = c.week; cx.lastCycleSeason = c.season;
  const rng = seeded(c, 47);
  const club = c.clubs[c.userClub];
  const squad = squadOf(c, c.userClub);
  const out: NewsItem[] = [];
  let id = (cx.newsFeed?.[0]?.id ?? 0) + 100;
  const push = (kind: NewsItem["kind"], headline: string, body: string,
    reliability?: NewsItem["reliability"]) =>
    out.push({ id: id++, season: c.season, week: c.week, kind, headline, body, reliability });

  // Transfer saga: same wantaway/listed star, week after week, escalating.
  const saga = squad.find((p) => p.wantaway) ?? squad.find((p) => p.listed);
  if (saga) {
    cx.sagaWeeks = cx.sagaPlayerId === saga.id ? (cx.sagaWeeks ?? 0) + 1 : 1;
    cx.sagaPlayerId = saga.id;
    const stage = Math.min(cx.sagaWeeks, 4);
    push("rumour", [
      `${saga.name} saga begins`, `${saga.name} saga rumbles on`,
      `${saga.name} saga: crunch talks`, `${saga.name} saga reaches endgame`][stage - 1] as string,
      [`${saga.name} wants a new challenge and the papers have noticed.`,
       `Week ${cx.sagaWeeks} of the ${saga.name} story. Every press conference, same question.`,
       `Representatives, denials, a training-ground photograph. The saga has everything except an ending.`,
       `Something has to give. Sell, settle, or let it poison the season.`][stage - 1] as string,
      stage >= 3 ? "solid" : "whispers");
  } else { cx.sagaPlayerId = undefined; cx.sagaWeeks = 0; }

  // Manager pressure / title race / relegation dogfight from the table.
  if (club && club.league !== "OUT" && club.p >= 6) {
    const table = tableOf(c, club.league);
    const pos = table.findIndex((x) => x.name === c.userClub) + 1;
    const top = table[0]; const bottom = table[table.length - 1];
    if (club.confidence <= 32)
      push("press", `Pressure mounts on ${c.managerName}`,
        `${c.userClub} sit ${pos}th with board confidence at ${club.confidence}%. The next fortnight could decide everything.`);
    else if (pos <= 3 && top && top.pts - club.pts <= 6)
      push("press", `Title race: ${c.userClub} in the hunt`,
        `${club.pts} points, ${top.pts - club.pts} off the top. Every weekend is a final now.`);
    else if (pos >= table.length - 3 && bottom)
      push("press", `Relegation dogfight grips ${c.userClub}`,
        `${pos}th, ${club.pts} points, and the trapdoor is creaking. Six-pointers everywhere you look.`);
  }

  // Wonderkid hype / injury crisis.
  const kid = squad.filter((p) => ageOf(p, c.season) <= 20 && p.potential - p.rating >= 8)
    .sort((a, b) => b.potential - a.potential)[0];
  if (kid && rng() < 0.7)
    push("player", `Wonderkid watch: ${kid.name}`,
      `Age ${ageOf(kid, c.season)}, already ${kid.seasonApps} appearances. Scouts from bigger clubs have started appearing in the stand. Handle with care.`);
  const injured = squad.filter((p) => p.injured > 0);
  if (injured.length >= 4)
    push("player", `Injury crisis at ${c.userClub}`,
      `${injured.length} players in the treatment room, including ${injured.slice(0, 3).map((p) => p.name).join(", ")}. The physio is man of the match by default.`);

  if (out.length) cx.newsFeed = [...out.reverse(), ...(cx.newsFeed ?? [])].slice(0, 60);
  return out;
}

const PRESS_QA: { q: (c: Career) => string; ctx: string;
  a: { label: string; effect: string; morale: number; fans: number; conf: number }[] }[] = [
  { q: (c) => `Is ${c.userClub}'s season going to plan?`, ctx: "The room wants a headline.",
    a: [{ label: "Defiant: we are exactly where we need to be", effect: "fans+3, board confidence+1", morale: 1, fans: 3, conf: 1 },
        { label: "Honest: it has not been good enough", effect: "squad morale+2, fans-1", morale: 2, fans: -1, conf: 0 },
        { label: "Deflect: next question", effect: "nothing changes, story rumbles", morale: 0, fans: 0, conf: 0 }] },
  { q: () => "Will you be backed in the transfer window?", ctx: "Every manager answers this one carefully.",
    a: [{ label: "Promise signings are coming", effect: "fans+4, board confidence-2, promise logged", morale: 1, fans: 4, conf: -2 },
        { label: "Trust the squad you have", effect: "squad morale+3", morale: 3, fans: 0, conf: 1 },
        { label: "Ask the board, not me", effect: "fans+1, board confidence-3", morale: 0, fans: 1, conf: -3 }] },
  { q: () => "Are the young players going to get their chance?", ctx: "The academy question, as ever.",
    a: [{ label: "Promise youth minutes", effect: "young players morale+4, promise logged", morale: 2, fans: 2, conf: 0 },
        { label: "They play when they are ready", effect: "no change", morale: 0, fans: 0, conf: 0 },
        { label: "Experience wins matches", effect: "seniors morale+2, fans-2", morale: 1, fans: -2, conf: 0 }] },
];

export function maybePress(c: Career): PressEvent | null {
  const cx = cxOf(c);
  cx.press ??= [];
  if (cx.lastPressWeek === c.week) return null;
  if (cx.press.some((p) => p.week === c.week && p.season === c.season && !p.resolved)) return null;
  const rng = seeded(c, 59);
  if (rng() < 0.35 && c.week > 0) { cx.lastPressWeek = c.week; return null; }
  const tpl = pick(rng, PRESS_QA);
  const ev: PressEvent = {
    id: (cx.press[0]?.id ?? 0) + 1, season: c.season, week: c.week,
    question: tpl.q(c), context: tpl.ctx,
    answers: tpl.a.map((x) => ({ label: x.label, effect: x.effect })),
  };
  cx.press = [ev, ...cx.press].slice(0, 30);
  cx.lastPressWeek = c.week;
  return ev;
}

export function answerPress(c: Career, eventId: number, answerIdx: number): string {
  const cx = cxOf(c);
  const ev = cx.press?.find((p) => p.id === eventId);
  if (!ev || ev.resolved) return "That press conference is over.";
  const tpl = PRESS_QA.find((t) => t.q(c) === ev.question) ?? PRESS_QA[0] as typeof PRESS_QA[number];
  const ans = tpl.a[answerIdx];
  if (!ans) return "Pick an answer.";
  const squad = squadOf(c, c.userClub);
  squad.forEach((p) => { p.morale = clamp(p.morale + ans.morale, 5, 99); });
  cx.fanMood = clamp((cx.fanMood ?? 60) + ans.fans, 5, 99);
  const club = c.clubs[c.userClub];
  if (club) club.confidence = clamp(club.confidence + ans.conf, 0, 100);
  // Promises are logged and judged later — words have consequences.
  if (/Promise signings/.test(ans.label)) addPromise(c, "signing",
    "You promised signings are coming.", c.week + 8);
  if (/Promise youth/.test(ans.label)) addPromise(c, "youth",
    "You promised young players minutes.", c.week + 6);
  ev.resolved = ans.label;
  return `Press: “${ans.label}.” (${ans.effect})`;
}

export function addPromise(c: Career, kind: Promise["kind"], text: string,
  dueWeek: number, playerId?: string): Promise {
  const cx = cxOf(c);
  cx.promises ??= [];
  const p: Promise = { id: (cx.promises[0]?.id ?? 0) + 1, season: c.season,
    week: c.week, kind, text, playerId, dueWeek };
  cx.promises = [p, ...cx.promises].slice(0, 30);
  return p;
}

/** Judge due promises from real state; broken promises cost morale/fans. */
export function judgePromises(c: Career): string[] {
  const cx = cxOf(c);
  const notes: string[] = [];
  for (const p of cx.promises ?? []) {
    if (p.kept !== undefined || c.week < p.dueWeek || p.season !== c.season) continue;
    let kept = false;
    if (p.kind === "youth")
      kept = squadOf(c, c.userClub).some((pl) => ageOf(pl, c.season) <= 21 && pl.seasonApps >= 3);
    else if (p.kind === "minutes" && p.playerId)
      kept = (c.players[p.playerId]?.seasonApps ?? 0) >= 5;
    else if (p.kind === "signing") kept = true; // judged by Claude engine hook later
    else kept = true;
    p.kept = kept;
    if (!kept) {
      squadOf(c, c.userClub).forEach((pl) => { pl.morale = clamp(pl.morale - 2, 5, 99); });
      cx.fanMood = clamp((cx.fanMood ?? 60) - 3, 5, 99);
      notes.push(`Broken promise: ${p.text} The dressing room noticed.`);
    } else notes.push(`Promise kept: ${p.text}`);
  }
  return notes;
}

export const boardSummary = (c: Career): string => {
  const p = boardProfile(c); const club = c.clubs[c.userClub];
  return `${p.label} — patience ~${p.patience} poor weeks, ambition ${p.ambition}/100, ` +
    `spending appetite ${p.spending}/100, interference ${p.interference}/100. ` +
    `Confidence ${club?.confidence ?? 0}%, sack talk near ${p.sackLine}%.`;
};
export { seasonLabel };
export type { MPlayer };
