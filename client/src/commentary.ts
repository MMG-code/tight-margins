// Picks the commentator's line for what just happened in a live match. Only
// events the engine really produced are called, and the words must fit them.
import type { LiveEvent } from "./career";
import type { Line } from "./sound";

export const MATCH_LINES: Line[] = ["kickoff", "goal", "corner", "concede", "save", "wide", "over", "miss", "block", "tackle", "yellow", "injury", "half", "full"];

export function lineFor(e: LiveEvent): Line | null {
  switch (e.kind) {
    case "goal": return e.side !== "user" ? "concede" : /buries it/i.test(e.text) ? "corner" : "goal";
    case "chance":
      if (/blocked/i.test(e.text)) return "block";
      if (/save|keeper stands/i.test(e.text)) return "save";
      if (/heads over/i.test(e.text)) return "over";
      if (/good position/i.test(e.text)) return "miss";
      return /wide|past the post/i.test(e.text) ? "wide" : null;
    case "tackle": return "tackle";
    case "card": return "yellow";
    case "injury": return "injury";
    case "info": return /^half-time/i.test(e.text) ? "half" : null;
    default: return null;
  }
}

const WEIGHT: Partial<Record<Line, number>> = { goal: 5, corner: 5, concede: 5, half: 4, injury: 3, yellow: 2 };
/** The one thing worth saying about a batch of new events. The latest wins a tie. */
export function callFor(fresh: LiveEvent[]): Line | null {
  let best: Line | null = null;
  for (const e of fresh) {
    const l = lineFor(e);
    if (l && (!best || (WEIGHT[l] ?? 1) >= (WEIGHT[best] ?? 1))) best = l;
  }
  return best;
}
