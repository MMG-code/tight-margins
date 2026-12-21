// Achievements contract. The Achievements agent owns this file and replaces
// these stubs; other modules import only what is exported here.
import type { CupState } from "./draftcup";
import type { Career } from "./career";

export interface Achievement {
  id: string; // ids "clean_sheet", "comeback", "cup_winner" unlock Draft Cup boosts, keep them
  title: string;
  blurb: string;
  mode: "duel" | "cup" | "career" | "global";
  secret?: boolean;
}
export const ACHIEVEMENTS: Achievement[] = [];
export function unlockedIds(): string[] { return []; }
/** Unlock one achievement. Returns true if it was new. Fires subscribers (toast). */
export function award(_id: string): boolean { return false; }
export function awardMany(_ids: string[]): string[] { return []; }
export function subscribe(_fn: (a: Achievement) => void): () => void { return () => {}; }
/** Ids earned by a finished (or eliminated) Draft Cup run. Pure. */
export function evaluateCup(_s: CupState): string[] { return []; }
/** Ids earned by the current state of a Long Haul career. Pure. */
export function evaluateCareer(_c: Career): string[] { return []; }
/** Ids earned by a finished duel. `margin` is winner's profit minus loser's, in £m. */
export function evaluateDuel(_o: { won: boolean; vsCpu: boolean; margin: number; teamSize: 7 | 11; mode: string }): string[] { return []; }
