// Extra per-player facts (height, foot, birthplace, caps, career path) used by
// the Guess Who quiz and richer clues. Loaded on demand from a separate data
// chunk so the main player files stay small. The data builder is
// scripts/build_profiles.py, which writes client/src/data/profiles.json.
export interface Profile {
  h?: number;          // height in cm
  foot?: "L" | "R" | "B"; // left, right, both
  bc?: string;         // country of birth
  bp?: string;         // place of birth
  caps?: number;       // senior international appearances
  ig?: number;         // international goals
  career?: string[];   // clubs in order, from transfer history (youth teams excluded)
  shirt?: number;      // most common shirt number, if known
}

let PROFILES: Record<string, Profile> = {};
let ready = false;
let pending: Promise<void> | null = null;

export const profilesReady = () => ready;
export const profileOf = (playerId: string): Profile | undefined => PROFILES[playerId];

export function loadProfiles(): Promise<void> {
  if (ready) return Promise.resolve();
  pending ??= import("./data/profiles.json")
    .then((m) => { PROFILES = (m.default as unknown as Record<string, Profile>) ?? {}; ready = true; })
    .catch((e) => { pending = null; throw e; });
  return pending;
}
