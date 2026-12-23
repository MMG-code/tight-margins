// Short narrative lines for Who Am I? and Draft Cup results. Text only: no
// engine or dataset imports, so neither mode downloads the career data.
const hash = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
};
const pickSeeded = <T,>(seed: string, arr: readonly T[]): T => arr[hash(seed) % arr.length] as T;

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
