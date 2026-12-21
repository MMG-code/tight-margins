// Rig for the manager pack supplement (CH/L1/L2/GR). Standalone:
// imports only the supplement, never the game engine, so it can run
// before Claude wires the pack into managers.ts.
// Run: npx tsx scripts/manager_pack_rig.ts
import {
  MANAGER_PACK,
  packManagersFor,
  packWageRate,
  type ManagerPackLeague,
  type PackHonour,
} from "../client/src/data/managers-pack";

let checks = 0;
const issues: string[] = [];
function ok(cond: boolean, msg: string) {
  checks++;
  if (!cond) issues.push(msg);
}

// Valid pool ranges: CH player data 2004+ but managers cover the
// full second-tier era; L1/L2 player data starts 2004; GR solo
// spans validate from 2002 (PR #24) and the pool is >=5 deep from
// 2000. Earlier Greek seasons must fall back (see MANAGER-PACK.md).
const RANGE: Record<ManagerPackLeague, [number, number]> = {
  CH: [1992, 2025],
  L1: [2004, 2025],
  L2: [2004, 2025],
  GR: [2000, 2025],
};
const EXPECTED: Record<ManagerPackLeague, number> = {
  CH: 69,
  L1: 56,
  L2: 52,
  GR: 65,
};

for (const league of Object.keys(RANGE) as ManagerPackLeague[]) {
  const pool = MANAGER_PACK.filter((m) => m.league === league);
  ok(pool.length === EXPECTED[league], `${league} count ${pool.length}`);
  const [lo, hi] = RANGE[league];
  for (let season = lo; season <= hi; season++) {
    const depth = packManagersFor([league], season).length;
    ok(depth >= 4, `${league} ${season} depth ${depth} < 4`);
  }
  for (const m of pool) {
    ok(m.from <= m.to, `${league} ${m.name} from>to`);
    ok(m.name.length > 0 && m.club.length > 0, `${league} blank name/club`);
    for (const [season] of m.trophies) {
      ok(season >= 1990 && season <= 2025, `${league} ${m.name} honour ${season}`);
    }
    const wage = packWageRate(m, 2015);
    ok(Number.isFinite(wage) && wage > 0 && wage <= 0.075, `${league} ${m.name} wage ${wage}`);
  }
  // No duplicate name inside one pool.
  const names = pool.map((m) => m.name);
  ok(new Set(names).size === names.length, `${league} duplicate names`);
}

// Honour completeness: one champion / play-off winner / cup winner
// per season in range, no season credited twice.
function completeness(
  league: ManagerPackLeague,
  code: PackHonour,
  lo: number,
  hi: number,
  allowMissing: number[] = [],
) {
  const seasons = MANAGER_PACK.filter((m) => m.league === league).flatMap((m) =>
    m.trophies.filter(([, c]) => c === code).map(([s]) => s),
  );
  ok(new Set(seasons).size === seasons.length, `${league} ${code} season credited twice`);
  for (let s = lo; s <= hi; s++) {
    if (allowMissing.includes(s)) continue;
    ok(seasons.includes(s), `${league} ${code} missing ${s}`);
  }
}
completeness("CH", "L", 1992, 2025);
completeness("CH", "P", 1992, 2025);
completeness("L1", "L", 2004, 2025);
completeness("L1", "P", 2004, 2025);
completeness("L2", "L", 2004, 2025);
// 2025 L2 play-off winner (Notts County) manager not yet confirmed
// from a sourced list — documented gap, never invented.
completeness("L2", "P", 2004, 2025, [2025]);
completeness("GR", "L", 1992, 2025);
completeness("GR", "FA", 1992, 2025);

// Cross-pool dedupe: mixed CH+L1+L2 never offers a name twice.
for (let season = 2004; season <= 2025; season++) {
  const mixed = packManagersFor(["CH", "L1", "L2"], season);
  const names = mixed.map((m) => m.name);
  ok(new Set(names).size === names.length, `mixed ${season} duplicate name`);
  ok(mixed.length >= 8, `mixed ${season} depth ${mixed.length}`);
}

// Wage shape: serial winners cost more than honour-less managers,
// and the tier factor keeps L2 wages below CH wages.
const farke = MANAGER_PACK.find((m) => m.name === "Daniel Farke");
const grayson = MANAGER_PACK.find(
  (m) => m.name === "Simon Grayson" && m.league === "CH",
);
ok(!!farke && !!grayson, "spot-check managers present");
if (farke && grayson) {
  ok(
    packWageRate(farke, 2025) > packWageRate(grayson, 2025),
    "Farke should out-price Grayson in 2025",
  );
}

console.log(
  `manager_pack_rig: ${checks} checks, ${issues.length} issues, ${MANAGER_PACK.length} managers`,
);
for (const i of issues) console.log("  ISSUE", i);
if (issues.length) process.exit(1);
