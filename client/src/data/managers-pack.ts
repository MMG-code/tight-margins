// Manager pack supplement: Championship, League One, League Two and
// Greek Super League managers. NOT wired into the game yet — see
// docs/MANAGER-PACK.md for the wiring spec and why this lands as a
// supplement first (PR #24 adds GR to the League type in managers.ts
// and PR #29 retunes manager wages in the same file; editing
// managers.ts here would clash with both).
//
// Data: managers-pack.json, hand-compiled facts (names, clubs,
// season-start years, honours) from published champions / play-off /
// cup winners lists. Honour codes: L division/league title,
// A automatic promotion, P play-off promotion, ET EFL Trophy,
// FA national cup (Greek Cup in GR), EC Conference League.
// from/to = main spells in that division; gaps inside the range are
// possible, matching the convention in managers.ts.
import pack from "./managers-pack.json";

export type ManagerPackLeague = "CH" | "L1" | "L2" | "GR";
export type PackHonour = "L" | "A" | "P" | "ET" | "FA" | "EC";

export interface PackManager {
  name: string;
  club: string;
  league: ManagerPackLeague;
  from: number;
  to: number;
  trophies: [number, PackHonour][];
}

export const MANAGER_PACK: PackManager[] = (
  pack.managers as {
    name: string;
    club: string;
    league: string;
    from: number;
    to: number;
    trophies: [number, string][];
  }[]
).map((m) => ({
  name: m.name,
  club: m.club,
  league: m.league as ManagerPackLeague,
  from: m.from,
  to: m.to,
  trophies: m.trophies as [number, PackHonour][],
}));

/** Reputation weight per honour, by league. A Championship title is
 *  not a Premier League title (weight 3 in managers.ts), and a
 *  League Two title is not a Championship title. */
export const PACK_TROPHY_WEIGHT: Record<
  ManagerPackLeague,
  Partial<Record<PackHonour, number>>
> = {
  CH: { L: 1.5, A: 1.25, P: 1, ET: 0.5 },
  L1: { L: 1, A: 0.75, P: 0.75, ET: 0.5 },
  L2: { L: 0.75, A: 0.5, P: 0.5, ET: 0.5 },
  GR: { L: 2, FA: 1.5, EC: 1 },
};

/** Bonus as a fraction of the starting budget, paid when the honour
 *  lands inside the span while the manager is owned. Scaled below
 *  the big-five L 8% / FA 4% because lower-league budgets are small
 *  and a title is likelier in a 24-team promotion race. */
export const PACK_TROPHY_BONUS: Record<
  ManagerPackLeague,
  Partial<Record<PackHonour, number>>
> = {
  CH: { L: 0.04, A: 0.03, P: 0.03, ET: 0.01 },
  L1: { L: 0.03, A: 0.02, P: 0.02, ET: 0.01 },
  L2: { L: 0.03, A: 0.02, P: 0.02, ET: 0.01 },
  GR: { L: 0.06, FA: 0.03, EC: 0.02 },
};

/** Wage tier factor: lower-league managers cost a smaller share of
 *  an already smaller budget. Applied to the managers.ts wage shape
 *  (floor 0.8%, +0.5% per reputation point, cap 7.5%) so PR #29's
 *  retune flows through by changing the base numbers in one place. */
export const PACK_WAGE_TIER: Record<ManagerPackLeague, number> = {
  CH: 0.7,
  L1: 0.55,
  L2: 0.45,
  GR: 0.8,
};

export const PACK_HONOUR_LABEL: Record<
  ManagerPackLeague,
  Partial<Record<PackHonour, string>>
> = {
  CH: { L: "Championship title", A: "Automatic promotion", P: "Play-off promotion" },
  L1: {
    L: "League One title",
    A: "Automatic promotion",
    P: "Play-off promotion",
    ET: "EFL Trophy",
  },
  L2: {
    L: "League Two title",
    A: "Automatic promotion",
    P: "Play-off promotion",
    ET: "EFL Trophy",
  },
  GR: { L: "Greek title", FA: "Greek Cup", EC: "Conference League" },
};

/** Pool for the selected pack leagues in a season, deduped by name
 *  (28 names appear in two pools, e.g. Chris Wilder CH+L1+L2).
 *  The entry from the first selected league wins. */
export function packManagersFor(
  leagues: ManagerPackLeague[],
  season: number,
): PackManager[] {
  const seen = new Set<string>();
  const out: PackManager[] = [];
  for (const league of leagues) {
    for (const m of MANAGER_PACK) {
      if (m.league !== league || m.from > season || season > m.to) continue;
      if (seen.has(m.name)) continue;
      seen.add(m.name);
      out.push(m);
    }
  }
  return out;
}

/** Yearly wage as a fraction of the starting budget, priced on
 *  honours won before the span starts (same shape as
 *  managerWageRate in managers.ts, tier-scaled). Reputation counts
 *  this manager's honours in every pack pool, so a League One title
 *  still prices him in the Championship. */
export function packWageRate(m: PackManager, spanStart: number): number {
  const rep = MANAGER_PACK.filter((x) => x.name === m.name).reduce(
    (sum, x) =>
      sum +
      x.trophies
        .filter(([season]) => season < spanStart)
        .reduce(
          (s, [, code]) => s + (PACK_TROPHY_WEIGHT[x.league][code] ?? 0),
          0,
        ),
    0,
  );
  const tier = PACK_WAGE_TIER[m.league];
  return Math.min(0.075 * tier, tier * (0.008 + rep * 0.005));
}
