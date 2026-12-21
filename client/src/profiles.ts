// Extra per-player facts (height, foot, birthplace, caps, career path)
// used by the Guess Who quiz and richer clues. Loaded on demand from a separate
// data chunk so the main player files stay small. The data builder is
// scripts/build_profiles.py, which writes client/src/data/profiles.json in a
// packed form (positional arrays plus string tables); this file decodes it, so
// callers only ever see Profile objects. Keep FIELDS in step with the builder.
export interface Profile {
  h?: number;          // height in cm
  foot?: "L" | "R" | "B"; // left, right, both
  bc?: string;         // country of birth
  bp?: string;         // place of birth
  caps?: number;       // senior international appearances
  ig?: number;         // international goals
  career?: string[];   // senior clubs in order (youth and reserve sides excluded, repeats merged)
  shirt?: number;      // shirt number with the senior national team, if known
  cy?: number[];       // year each career club was joined, aligned with career; 0 = unknown
  loans?: number[];    // indices into career that were loan spells
  cz?: string[];       // citizenships, only when the player holds two or more
  sp?: string;         // detailed position, e.g. "Centre-Forward"
  ob?: string;         // boot / kit outfitter, e.g. "Nike"
  pk?: number;         // peak market value, EUR millions
}

interface Packed {
  v?: number;
  t?: { c: string[]; k: string[]; s: string[]; o: string[] };
  p?: Record<string, (number | string | number[] | null)[]>;
}

const FOOTS = [undefined, "L", "R", "B"] as const;
let RAW: NonNullable<Packed["p"]> = {};
let T: NonNullable<Packed["t"]> = { c: [], k: [], s: [], o: [] };
const MEMO = new Map<string, Profile>();
let ready = false;
let pending: Promise<void> | null = null;

export const profilesReady = () => ready;
/** Ids that have a profile (after loadProfiles resolves). */
export const profileIds = (): string[] => Object.keys(RAW);

export function profileOf(playerId: string): Profile | undefined {
  const hit = MEMO.get(playerId);
  if (hit) return hit;
  const r = RAW[playerId];
  if (!r) return undefined;
  const p: Profile = {};
  if (r[0] != null) p.h = r[0] as number;
  if (r[1] != null) p.foot = FOOTS[r[1] as number];
  if (r[2] != null) p.bc = T.c[r[2] as number];
  if (r[3] != null) p.bp = r[3] as string;
  if (r[4] != null) p.caps = r[4] as number;
  if (r[5] != null) p.ig = r[5] as number;
  if (r[6] != null) p.shirt = r[6] as number;
  if (r[7] != null) p.career = (r[7] as number[]).map((i) => T.k[i]!);
  if (r[8] != null) p.cy = (r[8] as number[]).map((y) => (y ? y + 1970 : 0));
  if (r[9] != null) {
    const loans: number[] = [];
    for (let i = 0; i < 31; i++) if ((r[9] as number) & (1 << i)) loans.push(i);
    p.loans = loans;
  }
  if (r[10] != null) p.cz = (r[10] as number[]).map((i) => T.c[i]!);
  if (r[11] != null) p.sp = T.s[r[11] as number];
  if (r[12] != null) p.ob = T.o[r[12] as number];
  if (r[13] != null) p.pk = r[13] as number;
  MEMO.set(playerId, p);
  return p;
}

export function loadProfiles(): Promise<void> {
  if (ready) return Promise.resolve();
  pending ??= import("./data/profiles.json")
    .then((m) => {
      const d = (m.default as unknown as Packed) ?? {};
      RAW = d.p ?? {};
      T = d.t ?? T;
      MEMO.clear();
      ready = true;
    })
    .catch((e) => { pending = null; throw e; });
  return pending;
}
