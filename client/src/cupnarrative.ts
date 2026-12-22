// Cup-run narrative: generated story beats for a Draft Cup run, from the
// results alone. Pure content logic (no React, no dataset imports) so it
// can be rig-tested headlessly and restyled freely — presentation and any
// animation treatment are Gamer's lane; this only supplies the lines.
//
// Every line is a deterministic function of the run (variant picks hash the
// scoreline/opponent, never Math.random), so the same cup tells the same
// story on every phone and in the share card.
import { variant } from "./daily";

export interface CupMatchBeat {
  roundName: string; // "Quarter-final" | "Semi-final" | "Final" | "Round of 16"
  opponent: string;
  gf: number; // user goals
  ga: number; // opponent goals
  pens?: [number, number]; // shootout score, user first
  extraTime?: boolean;
  /** Goal sequence in order: 0 = user scored, 1 = opponent scored. */
  goalOrder?: (0 | 1)[];
  topScorer?: string; // user's top scorer in this match
  topScorerGoals?: number;
  boostLabel?: string; // boost the user played
  /** Opponent strength minus user strength, if known (giant-killing check). */
  strengthGap?: number;
}

export interface CupRunInput {
  size: number; // 8 | 16
  levelLabel: string;
  champion: boolean;
  eliminatedIn?: string; // round name, when not champion
  matches: CupMatchBeat[]; // user's matches in order
  boostsUsed?: string[];
  daily?: string; // date, when this was the Daily Cup
}

export interface CupNarrative {
  headline: string;
  beats: string[]; // one story line per match, in order
  verdict: string; // closing line for the run
  shareLine: string; // one spoiler-light line for the share card
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function trailedThenWon(m: CupMatchBeat): boolean {
  if (!m.goalOrder?.length) return false;
  let gf = 0, ga = 0, trailed = false;
  for (const side of m.goalOrder) {
    if (side === 0) gf++; else ga++;
    if (ga > gf) trailed = true;
  }
  return trailed && (m.gf > m.ga || (m.pens ? m.pens[0] > m.pens[1] : false));
}

function matchBeat(m: CupMatchBeat, key: string): string {
  const won = m.gf > m.ga || (m.pens ? m.pens[0] > m.pens[1] : false);
  const score = `${m.gf}–${m.ga}`;
  const pens = m.pens ? ` (${m.pens[0]}–${m.pens[1]} on pens)` : "";
  const scorer = m.topScorer && (m.topScorerGoals ?? 0) >= 2
    ? ` ${m.topScorer} helped himself to ${plural(m.topScorerGoals!, "goal")}.`
    : m.topScorer && m.gf === 1
      ? ` ${m.topScorer} got the only goal.`
      : "";
  const boost = m.boostLabel ? ` ${m.boostLabel} did its job.` : "";

  if (won && m.pens) {
    return variant(`${key}-pens`, [
      `${m.roundName}: ${score} with ${m.opponent}, then ice-cold from the spot${pens}. Nerves of steel.`,
      `${m.roundName}: deadlocked ${score} against ${m.opponent}. The shootout${pens} went your way.`,
      `${m.roundName}: ${m.opponent} would not lie down at ${score}, so penalties${pens} settled it.`,
    ]) + boost;
  }
  if (!won && m.pens) {
    return variant(`${key}-pens-l`, [
      `${m.roundName}: ${score} with ${m.opponent}, and the shootout${pens} broke your hearts.`,
      `${m.roundName}: nothing between you and ${m.opponent} at ${score}. Pens${pens} are a cruel way to go.`,
    ]);
  }
  if (won && trailedThenWon(m)) {
    return variant(`${key}-comeback`, [
      `${m.roundName}: behind against ${m.opponent}, roaring back to win ${score}. Comeback kings.`,
      `${m.roundName}: ${m.opponent} struck first, but your side refused to fold — ${score} at the whistle.`,
    ]) + scorer + boost;
  }
  if (won && m.gf - m.ga >= 3) {
    return variant(`${key}-rout`, [
      `${m.roundName}: a ${score} demolition of ${m.opponent}. Statement made.`,
      `${m.roundName}: ${m.opponent} were swept aside ${score}. No mercy.`,
      `${m.roundName}: ${score} against ${m.opponent} — the draw opened up and you walked through it.`,
    ]) + scorer;
  }
  if (won && m.ga === 0) {
    return variant(`${key}-cs`, [
      `${m.roundName}: ${score} over ${m.opponent}, clean sheet and all. Locked up at the back.`,
      `${m.roundName}: ${m.opponent} never got a sniff. ${score}, job done.`,
    ]) + scorer + boost;
  }
  if (won && (m.strengthGap ?? 0) >= 4) {
    return variant(`${key}-giant`, [
      `${m.roundName}: ${m.opponent} were the stronger side on paper. Paper burns — ${score} to you.`,
      `${m.roundName}: giant-killing. ${m.opponent} fancied it; you beat them ${score}.`,
    ]) + scorer;
  }
  if (won) {
    return variant(`${key}-win`, [
      `${m.roundName}: edged past ${m.opponent} ${score}${m.extraTime ? " after extra time" : ""}. Tight margins, as ever.`,
      `${m.roundName}: ${score} against ${m.opponent}. Not pretty, not sorry.`,
      `${m.roundName}: ${m.opponent} pushed you all the way, but ${score} sees you through.`,
    ]) + scorer + boost;
  }
  if (m.ga - m.gf >= 3) {
    return variant(`${key}-heavy`, [
      `${m.roundName}: ${m.opponent} were ruthless, ${score}. A lesson, learned the hard way.`,
      `${m.roundName}: outclassed ${score} by ${m.opponent}. The cup shows no sentiment.`,
    ]);
  }
  return variant(`${key}-out`, [
    `${m.roundName}: ${score} to ${m.opponent}. So close you could taste it.`,
    `${m.roundName}: beaten ${score} by ${m.opponent}. One bounce the other way and who knows.`,
    `${m.roundName}: ${m.opponent} nicked it ${score}. The run ends, the story doesn't.`,
  ]);
}

export function cupNarrative(run: CupRunInput): CupNarrative {
  const key = `${run.levelLabel}|${run.size}|${run.matches.map((m) => `${m.opponent}${m.gf}-${m.ga}`).join("|")}`;
  const beats = run.matches.map((m, i) => matchBeat(m, `${key}|${i}`));
  const gf = run.matches.reduce((a, m) => a + m.gf, 0);
  const ga = run.matches.reduce((a, m) => a + m.ga, 0);
  const cleanSheets = run.matches.filter((m) => m.ga === 0).length;
  const pensWins = run.matches.filter((m) => m.pens && m.pens[0] > m.pens[1]).length;
  const comebacks = run.matches.filter(trailedThenWon).length;
  const boosts = run.boostsUsed?.length ?? 0;

  const headline = run.champion
    ? variant(`${key}-head-w`, [
        "Champions. The long way, the hard way, your way.",
        "You won the cup. Frame the teamsheet.",
        "Silverware. Drafted, not bought.",
      ])
    : variant(`${key}-head-l`, [
        `Out in the ${run.eliminatedIn ?? "cup"}. The run still tells a story.`,
        `The ${run.eliminatedIn ?? "cup"} was a bridge too far — this time.`,
      ]);

  const traits: string[] = [];
  if (cleanSheets >= 2) traits.push(`${plural(cleanSheets, "clean sheet")}`);
  if (pensWins) traits.push(plural(pensWins, "shootout win"));
  if (comebacks) traits.push(plural(comebacks, "comeback"));
  if (gf >= 8) traits.push(`${gf} goals scored`);
  if (boosts >= 2) traits.push(`${plural(boosts, "boost")} spent wisely`);
  const traitText = traits.length ? ` ${traits.join(", ").replace(/^./, (c) => c.toUpperCase())}.` : "";

  const verdict = run.champion
    ? variant(`${key}-verdict-w`, [
        `A ${run.levelLabel} cup of ${run.size}, won ${gf}–${ga} on aggregate across the run.${traitText}`,
        `From first pick to final whistle: ${gf} scored, ${ga} conceded, one trophy.${traitText}`,
      ])
    : variant(`${key}-verdict-l`, [
        `${plural(run.matches.length, "match")}, ${gf} scored, ${ga} conceded.${traitText} Draft again and go one better.`,
        `The numbers say ${gf}–${ga} across the run. The margins say it was closer than that.${traitText}`,
      ]);

  const squares = run.matches
    .map((m) => (m.pens ? (m.pens[0] > m.pens[1] ? "🟨" : "🟥") : m.gf > m.ga ? "🟩" : "🟥"))
    .join("");
  const shareLine = run.champion
    ? `Won the ${run.levelLabel} Draft Cup ${squares} — ${gf} scored, ${ga} conceded.`
    : `Out in the ${run.eliminatedIn ?? "cup"} ${squares} — ${gf} scored, ${ga} conceded.`;

  return { headline, beats, verdict, shareLine };
}
