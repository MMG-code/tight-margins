// Tight Margins: The Long Haul — manager enrichment, first slice.
// Squad Hub metrics, generated news, training focus and player discourse.
// Additive only: every new Career field is optional and old saves load
// untouched (serializeCareer spreads the career, so these persist as-is).
// Full design for Claude: docs/MANAGER-ENRICHMENT-SPEC.md.
import {
  ageOf, squadOf, tableOf, seasonLabel,
  type Career, type MPlayer,
} from "./career";

export type TrainingFocus =
  | "balanced" | "attacking" | "defensive" | "fitness" | "youth" | "setpieces";
export const TRAINING_FOCI: { id: TrainingFocus; label: string; blurb: string }[] = [
  { id: "balanced", label: "Balanced", blurb: "A bit of everything. No bonus, no risk." },
  { id: "attacking", label: "Attacking patterns", blurb: "Forwards and midfielders sharpen; small morale lift for attackers." },
  { id: "defensive", label: "Defensive shape", blurb: "Back line drills; defenders and keeper gain confidence." },
  { id: "fitness", label: "Fitness block", blurb: "Legs and lungs. Fitness up, injury risk up if intensity is intense." },
  { id: "youth", label: "Youth pathway", blurb: "Under-23s get extra coaching; seniors may grumble." },
  { id: "setpieces", label: "Set pieces", blurb: "Corners and free-kicks, both boxes. Quiet, steady gains." },
];

export interface NewsItem {
  id: number; season: number; week: number;
  kind: "match" | "rumour" | "board" | "fans" | "player" | "press";
  headline: string; body: string;
  reliability?: "solid" | "whispers" | "paper-talk";
}
export interface DiscourseEvent {
  id: number; season: number; week: number; playerId: string;
  kind: "wantaway" | "contract" | "praise" | "captain" | "minutes";
  title: string; body: string;
  choices: { label: string; effect: string }[];
  resolved?: string;
}

/** Optional enrichment state hung off Career (see career.ts hub fields). */
export interface HubState {
  trainingFocus?: TrainingFocus;
  newsFeed?: NewsItem[];
  discourse?: DiscourseEvent[];
  captainId?: string;
  fanMood?: number; // 0-100
  lastNewsWeek?: number;
  focusWeek?: number; focusSeason?: number;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
// Deterministic per career/week so news doesn't reshuffle on re-render.
function seeded(c: Career, salt: number): () => number {
  let s = (c.startSeason * 7919 + c.season * 104729 + c.week * 1299709 + salt * 15485863) >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
const pick = <T,>(rng: () => number, arr: T[]): T => arr[Math.floor(rng() * arr.length)] as T;

export const hubOf = (c: Career): HubState => (c.hub ??= {});

export interface SquadHub {
  morale: number; form: number; fitness: number; chemistry: number;
  leadership: number; captain: MPlayer | null;
  contractWatch: MPlayer[]; wantaway: MPlayer[]; unhappy: MPlayer[];
  rising: MPlayer[]; fading: MPlayer[]; injured: MPlayer[];
  roles: { label: string; player: MPlayer }[];
}

export function squadHub(c: Career): SquadHub {
  const squad = squadOf(c, c.userClub);
  const xi = c.xi.map((id) => c.players[id]).filter(Boolean) as MPlayer[];
  const avg = (xs: number[], d = 0) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : d);
  const morale = Math.round(avg(squad.map((p) => p.morale), 65));
  const form = Math.round(avg(xi.map((p) => p.form), 6.5) * 10) / 10;
  const fitness = Math.round(avg(xi.map((p) => p.fitness), 90));
  // Chemistry: shared seasons proxy (apps together), nationality mix, morale spread.
  const moraleSpread = squad.length
    ? Math.sqrt(avg(squad.map((p) => (p.morale - morale) ** 2))) : 0;
  const settled = clamp(avg(xi.map((p) => Math.min(p.seasonApps, 20))) / 20, 0, 1);
  const chemistry = Math.round(clamp(45 + settled * 35 - moraleSpread * 0.8 + (morale - 65) * 0.3, 5, 99));
  const hub = hubOf(c);
  const captain = (hub.captainId && c.players[hub.captainId]?.club === c.userClub
    ? c.players[hub.captainId] : null)
    ?? [...squad].sort((a, b) => (b.apps + b.rating * 4) - (a.apps + a.rating * 4))[0] ?? null;
  const leadership = captain
    ? Math.round(clamp(40 + Math.min(captain.apps, 300) / 6 + (captain.morale - 65) * 0.4, 5, 99)) : 0;
  const byDev = [...squad].sort((a, b) =>
    (b.potential - b.rating) - (a.potential - a.rating));
  const roles: SquadHub["roles"] = [];
  const addRole = (label: string, p?: MPlayer) => { if (p) roles.push({ label, player: p }); };
  addRole("Captain", captain ?? undefined);
  addRole("Top scorer", [...squad].sort((a, b) => b.seasonGoals - a.seasonGoals)[0]);
  addRole("Creator", [...squad].sort((a, b) => b.seasonAssists - a.seasonAssists)[0]);
  addRole("Ever-present", [...squad].sort((a, b) => b.seasonApps - a.seasonApps)[0]);
  addRole("Prospect", byDev.find((p) => ageOf(p, c.season) <= 21));
  return {
    morale, form, fitness, chemistry, leadership, captain,
    contractWatch: squad.filter((p) => p.contract <= 1).sort((a, b) => b.rating - a.rating),
    wantaway: squad.filter((p) => p.wantaway),
    unhappy: squad.filter((p) => p.morale < 45 && !p.wantaway).sort((a, b) => a.morale - b.morale),
    rising: byDev.filter((p) => p.potential - p.rating >= 4 && ageOf(p, c.season) <= 24).slice(0, 5),
    fading: squad.filter((p) => ageOf(p, c.season) >= 32).sort((a, b) => b.rating - a.rating).slice(0, 5),
    injured: squad.filter((p) => p.injured > 0),
    roles,
  };
}

export function setCaptain(c: Career, playerId: string): string {
  const p = c.players[playerId];
  if (!p || p.club !== c.userClub) return "He is not in your squad.";
  hubOf(c).captainId = playerId;
  p.morale = clamp(p.morale + 4, 5, 99);
  return `${p.name} takes the armband.`;
}

export function setTrainingFocus(c: Career, focus: TrainingFocus): string {
  const hub = hubOf(c);
  if (hub.trainingFocus === focus)
    return `Training focus already ${TRAINING_FOCI.find((x) => x.id === focus)?.label}.`;
  // Effects apply once per week, so toggling foci cannot farm morale/fitness.
  const applyEffects = hub.focusWeek !== c.week || hub.focusSeason !== c.season;
  hub.trainingFocus = focus;
  hub.focusWeek = c.week; hub.focusSeason = c.season;
  const squad = squadOf(c, c.userClub);
  // Small, immediate, legible effects; weekly development stays in career.ts.
  for (const p of applyEffects ? squad : []) {
    const age = ageOf(p, c.season);
    if (focus === "attacking" && (p.pos === "F" || p.pos === "M")) p.morale = clamp(p.morale + 1, 5, 99);
    if (focus === "defensive" && (p.pos === "D" || p.pos === "G")) p.morale = clamp(p.morale + 1, 5, 99);
    if (focus === "fitness") p.fitness = clamp(p.fitness + (c.training === "intense" ? 0 : 2), 5, 100);
    if (focus === "youth") p.morale = clamp(p.morale + (age <= 23 ? 2 : age >= 30 ? -1 : 0), 5, 99);
  }
  const f = TRAINING_FOCI.find((x) => x.id === focus);
  return `Training focus: ${f?.label}. ${f?.blurb}`;
}

/** Generate this week's news from real career state. Idempotent per week. */
export function generateNews(c: Career): NewsItem[] {
  const hub = hubOf(c);
  hub.newsFeed ??= [];
  if (hub.lastNewsWeek === c.week && hub.newsFeed.some((n) => n.week === c.week && n.season === c.season))
    return hub.newsFeed;
  const rng = seeded(c, 7);
  const club = c.clubs[c.userClub];
  const league = club?.league;
  const items: NewsItem[] = [];
  let id = (hub.newsFeed[0]?.id ?? 0) + 1;
  const push = (kind: NewsItem["kind"], headline: string, body: string,
    reliability?: NewsItem["reliability"]) =>
    items.push({ id: id++, season: c.season, week: c.week, kind, headline, body, reliability });

  // Match report from last results involving the user club.
  const lines = c.lastResults?.lines ?? [];
  const mine = lines.find((l) => l.includes(c.userClub));
  if (mine) push("match", pick(rng, [
    `${c.userClub}: the story of the weekend`, `Full time at ${c.userClub}`,
    `${c.userClub} in the programme notes`]), mine);

  // Table context.
  if (league && league !== "OUT") {
    const table = tableOf(c, league);
    const pos = table.findIndex((x) => x.name === c.userClub) + 1;
    if (pos > 0 && club && club.p >= 3) {
      const mood = pos <= 4 ? "dreaming" : pos <= table.length / 2 ? "content" : "restless";
      hub.fanMood = clamp(60 + (table.length / 2 - pos) * 2 + (club.confidence - 60) * 0.2, 5, 99);
      push("fans", `Supporters ${mood} as ${c.userClub} sit ${pos}${pos === 1 ? "st" : pos === 2 ? "nd" : pos === 3 ? "rd" : "th"}`,
        `Fan mood is ${Math.round(hub.fanMood ?? 60)}/100. The board expect ${club.expectation.toLowerCase()}; confidence stands at ${club.confidence}%.`);
    }
  }
  // Board line when confidence is noteworthy.
  if (club && (club.confidence <= 35 || club.confidence >= 85))
    push("board", club.confidence <= 35
      ? `Board patience wearing thin at ${c.userClub}`
      : `Board delighted with ${c.managerName}`,
      `Confidence in the manager is ${club.confidence}%. Expectation: ${club.expectation}.`);

  // Transfer rumour: a listed or wantaway player, or a market name.
  const squad = squadOf(c, c.userClub);
  const subject = squad.find((p) => p.wantaway) ?? squad.find((p) => p.listed)
    ?? [...squad].sort((a, b) => b.value - a.value)[0];
  if (subject && rng() < 0.8) {
    const rel = pick(rng, ["solid", "whispers", "paper-talk"] as const);
    push("rumour", pick(rng, [
      `${subject.name} linked with a move away`, `Interest grows in ${subject.name}`,
      `${subject.name} future under the microscope`]),
      subject.wantaway
        ? `${subject.name} has made no secret of wanting a new challenge. ${c.userClub} will not sell cheaply.`
        : `${subject.name} (${subject.seasonApps} apps this season) is attracting admirers. No bid has landed yet.`,
      rel);
  }
  // Player story: form or contract.
  const inForm = [...squad].sort((a, b) => b.form - a.form)[0];
  if (inForm && inForm.form >= 7.4)
    push("player", `${inForm.name} is flying`,
      `Form rating ${inForm.form.toFixed(1)}, ${inForm.seasonGoals} goals and ${inForm.seasonAssists} assists this season. The programme cover writes itself.`);
  const expiring = squad.filter((p) => p.contract <= 1 && p.rating >= 70)
    .sort((a, b) => b.rating - a.rating)[0];
  if (expiring)
    push("press", `Contract clock ticking on ${expiring.name}`,
      `${expiring.contract <= 0 ? "Out of contract this summer" : "Into the final year of his deal"}. Renewal talks, or a sale while there is value?`);

  hub.newsFeed = [...items.reverse(), ...hub.newsFeed].slice(0, 60);
  hub.lastNewsWeek = c.week;
  return hub.newsFeed;
}

/** Raise at most one new discourse event per week, from real triggers. */
export function maybeDiscourse(c: Career): DiscourseEvent | null {
  const hub = hubOf(c);
  hub.discourse ??= [];
  if (hub.discourse.some((d) => d.week === c.week && d.season === c.season && !d.resolved)) return null;
  const squad = squadOf(c, c.userClub);
  const rng = seeded(c, 13);
  const mk = (p: MPlayer, kind: DiscourseEvent["kind"], title: string, body: string,
    choices: DiscourseEvent["choices"]): DiscourseEvent => {
    const ev: DiscourseEvent = {
      id: (hub.discourse?.[0]?.id ?? 0) + 1, season: c.season, week: c.week,
      playerId: p.id, kind, title, body, choices,
    };
    hub.discourse = [ev, ...(hub.discourse ?? [])].slice(0, 40);
    return ev;
  };
  const want = squad.find((p) => p.wantaway);
  if (want) return mk(want, "wantaway", `${want.name} wants out`,
    `${want.name} has asked to leave. The dressing room is watching how you handle it.`,
    [{ label: "Promise him a move if the price is right", effect: "morale+6, stays professional" },
     { label: "Tell him he is going nowhere", effect: "morale-8, squad respects the stance" },
     { label: "Offer improved terms", effect: "morale+4, wage pressure later" }]);
  const expiring = squad.filter((p) => p.contract <= 1 && p.rating >= 72)
    .sort((a, b) => b.rating - a.rating)[0];
  if (expiring) return mk(expiring, "contract", `${expiring.name} wants talks`,
    `Into the final stretch of his contract, ${expiring.name} wants to know where he stands.`,
    [{ label: "Open renewal talks now", effect: "morale+5" },
     { label: "Ask him to prove it on the pitch", effect: "form push, morale-2" },
     { label: "Stay silent for now", effect: "morale-4, rumours grow" }]);
  const frozen = squad.filter((p) => p.seasonApps <= 2 && c.week >= 10 && p.rating >= 68 && !p.injured)
    .sort((a, b) => b.rating - a.rating)[0];
  if (frozen) return mk(frozen, "minutes", `${frozen.name} is frustrated`,
    `Only ${frozen.seasonApps} appearances this season. ${frozen.name} feels he deserves minutes.`,
    [{ label: "Promise him a run in the side", effect: "morale+6" },
     { label: "Be honest: others are ahead of him", effect: "morale-3, no false hope" },
     { label: "Offer a loan move", effect: "morale+2, loan interest" }]);
  const star = [...squad].sort((a, b) => b.form - a.form)[0];
  if (star && star.form >= 7.6 && rng() < 0.6) return mk(star, "praise", `${star.name} is in the form of his life`,
    `Form ${star.form.toFixed(1)}. A word from you now lands differently.`,
    [{ label: "Praise him publicly", effect: "morale+5, fans love it" },
     { label: "Keep his feet on the ground", effect: "morale+1, focus stays" }]);
  const hubState = squadHub(c);
  if (hubState.captain && hubState.morale < 50) return mk(hubState.captain, "captain",
    `The captain wants a word`,
    `${hubState.captain.name} says the dressing room is flat. Squad morale is ${hubState.morale}/100.`,
    [{ label: "Back the captain, team meeting", effect: "squad morale+3" },
     { label: "Tell him standards come first", effect: "captain morale-4, discipline up" }]);
  return null;
}

export function resolveDiscourse(c: Career, eventId: number, choiceIdx: number): string {
  const hub = hubOf(c);
  const ev = hub.discourse?.find((d) => d.id === eventId);
  if (!ev || ev.resolved) return "That conversation has already happened.";
  const choice = ev.choices[choiceIdx];
  if (!choice) return "Pick a response.";
  const p = c.players[ev.playerId];
  const squad = squadOf(c, c.userClub);
  const bump = (pl: MPlayer | undefined, n: number) => {
    if (pl) pl.morale = clamp(pl.morale + n, 5, 99);
  };
  // Effects mirror the labels shown to the manager. Keep numbers small:
  // discourse nudges morale, it never decides a season on its own.
  if (ev.kind === "wantaway") {
    if (choiceIdx === 0) bump(p, 6);
    if (choiceIdx === 1) { bump(p, -8); squad.forEach((s) => { if (s.id !== p?.id) bump(s, 1); }); }
    if (choiceIdx === 2) bump(p, 4);
  } else if (ev.kind === "contract") {
    bump(p, choiceIdx === 0 ? 5 : choiceIdx === 1 ? -2 : -4);
    if (choiceIdx === 1 && p) p.form = clamp(p.form + 0.15, 5.2, 8.6);
  } else if (ev.kind === "minutes") {
    bump(p, choiceIdx === 0 ? 6 : choiceIdx === 1 ? -3 : 2);
    if (choiceIdx === 2 && p) { p.listed = true; p.listReason = "Available for loan"; }
  } else if (ev.kind === "praise") {
    bump(p, choiceIdx === 0 ? 5 : 1);
    if (choiceIdx === 0) hub.fanMood = clamp((hub.fanMood ?? 60) + 2, 5, 99);
  } else if (ev.kind === "captain") {
    if (choiceIdx === 0) squad.forEach((s) => bump(s, 3));
    else bump(p, -4);
  }
  ev.resolved = choice.label;
  return `${ev.title}: ${choice.label}. (${choice.effect})`;
}

export const newsKindLabel: Record<NewsItem["kind"], string> = {
  match: "Match report", rumour: "Transfer rumour", board: "Boardroom",
  fans: "Terrace", player: "Player story", press: "Back page",
};
export const seasonWeekLabel = (n: NewsItem | DiscourseEvent) =>
  `${seasonLabel(n.season)} · week ${n.week + 1}`;
