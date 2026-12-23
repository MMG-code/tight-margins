// npx tsx scripts/gamerating_rig.ts : checks our own Overall and Game Price.
import { allPlayers, loadExtraLeagues, valueAt, type PlayerRec } from "../client/src/game";
import { buildGameRatings, ratingKey } from "../client/src/gamerating";
import { ICONS, ageCap, iconFloor } from "../client/src/icons";
import { ageAt } from "../client/src/game";
let bad = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? "ok  " : "FAIL"} ${m}`); if (!c) bad++; };
await loadExtraLeagues();
const P = allPlayers();
const t0 = performance.now(); const R = buildGameRatings(P); const ms = Math.round(performance.now() - t0);
ok(R.size > 130000, `${R.size} player-seasons rated in ${ms} ms`);
ok([...R.values()].every((r) => r.overall >= 46 && r.overall <= 97 && r.price >= 0.05 && Number.isFinite(r.price)), "all numbers in range");
const strip = (p: PlayerRec): PlayerRec => ({ ...p, v: {} });
const same = (a: typeof R, b: typeof R) => a.size === b.size && [...a].every(([k, r]) => { const z = b.get(k); return !!z && z.overall === r.overall && z.price === r.price; });
ok(same(R, buildGameRatings(P.map(strip))), "outside market values are never used");
// Price must not see the future: cut everything from 2015 on, 2014 stays put.
const cut = P.map((p) => ({ ...p, s: Object.fromEntries(Object.entries(p.s).filter(([y]) => Number(y) <= 2014)) })) as PlayerRec[];
const C = buildGameRatings(cut);
ok([...C].every(([k, r]) => R.get(k)!.price === r.price && R.get(k)!.overall === r.overall), "2014 and earlier do not change when later seasons are removed");
const med = (y: number) => { const a = P.filter((p) => p.s[y]?.[10] === "PL").map((p) => R.get(ratingKey(p.i, y))?.price ?? 0).sort((x, z) => x - z); return a[a.length >> 1]!; };
let worst = 0; for (let y = 1995; y <= 2025; y++) worst = Math.max(worst, Math.abs(med(y) / med(y - 1) - 1));
ok(worst < 0.3, `biggest yearly move in the middle Premier League price is ${(worst * 100).toFixed(0)}%`);
const rank = (a: number[]) => { const o = a.map((v, i) => [v, i] as const).sort((x, z) => x[0] - z[0]); const r: number[] = Array(a.length); o.forEach(([, i], k) => { r[i] = k; }); return r; };
const corr = (a: number[], b: number[]) => { const x = rank(a), y = rank(b), m = (a.length - 1) / 2; let s = 0, u = 0; x.forEach((v, i) => { s += (v - m) * (y[i]! - m); u += (v - m) ** 2; }); return s / u; };
const real: number[] = [], ours: number[] = [];
for (const p of P) { const r = R.get(ratingKey(p.i, 2018)), v = valueAt(p, 2018); if (r && v != null && p.s[2018]) { real.push(v); ours.push(r.price); } }
const c = corr(real, ours); ok(c > 0.55, `sanity only: rank match with outside values in 2018 is ${c.toFixed(2)}`);
const tiers: Record<string, number> = {}; for (const r of R.values()) tiers[r.tier] = (tiers[r.tier] ?? 0) + 1; console.log("tiers", tiers);
for (const [n, ys] of [["Wayne Rooney", [2003, 2004, 2005]], ["Lionel Messi", [2005, 2008, 2011]], ["Jamie Vardy", [2014, 2015, 2016]], ["Alan Shearer", [1994, 1996]], ["Virgil van Dijk", [2016, 2018, 2019]]] as [string, number[]][]) {
  const p = P.filter((x) => x.n === n).sort((a, b) => Object.keys(b.s).length - Object.keys(a.s).length)[0]!;
  console.log(n, ys.map((y) => { const r = R.get(ratingKey(p.i, y)); return `${y}: ${r?.overall} £${r?.price}m`; }).join(" | "));
}
for (const y of [1996, 2004, 2012, 2020, 2024]) console.log(y, P.filter((p) => R.has(ratingKey(p.i, y))).map((p) => ({ n: p.n, r: R.get(ratingKey(p.i, y))! })).sort((a, b) => b.r.price - a.r.price).slice(0, 7).map((x) => `${x.n} £${x.r.price}m`).join(", "));
// Icon floors, ceilings, age curve, league caps (Mason 2026-12-23).
const byId = new Map(P.map((p) => [p.i, p]));
for (const icon of ICONS) {
  const peak = Math.max(...Array.from({ length: icon.peak[1] - icon.peak[0] + 1 }, (_, i) => R.get(ratingKey(icon.id, icon.peak[0] + i))?.overall ?? 0));
  ok(peak >= icon.floor, `${icon.name} peak ${peak} >= floor ${icon.floor}`);
  ok(peak <= icon.floor, `${icon.name} peak ${peak} caps at floor ${icon.floor}`);
}
const peaks = P.map((p) => ({ n: p.n, id: p.i, peak: Math.max(0, ...Object.keys(p.s).map((y) => R.get(ratingKey(p.i, Number(y)))?.overall ?? 0)) })).sort((a, b) => b.peak - a.peak);
ok(peaks[0]!.peak === 97 && peaks[1]!.peak === 97 && peaks[2]!.peak <= 96, `top peaks ${peaks.slice(0, 3).map((x) => `${x.n} ${x.peak}`).join(", ")}`);
ok(peaks.filter((x) => x.peak > 95).every((x) => ["28003", "8198", "3140"].includes(x.id)), "only Messi/Cristiano/R9 above 95");
let ageBad = 0, leagueBad = 0, jumpBad = 0;
for (const p of P) {
  const years = Object.keys(p.s).map(Number).sort((a, b) => a - b);
  let prev: number | null = null, prevY = 0;
  for (const y of years) {
    const r = R.get(ratingKey(p.i, y)); if (!r) continue;
    const row = p.s[y]!; const age = ageAt(p, y);
    const isIconPeak = ICONS.some((i) => i.id === p.i && y >= i.peak[0] && y <= i.peak[1]);
    if (!isIconPeak && r.overall > Math.max(ageCap(row[0] as string, age), iconFloor(p.i, y) ?? 0)) ageBad++;
    if (prev !== null && y - prevY === 1 && Math.abs(r.overall - prev) > 8) jumpBad++;
    prev = r.overall; prevY = y;
  }
}
ok(ageBad === 0, `age caps hold (${ageBad} violations)`);
ok(jumpBad === 0, `no consecutive-season jumps over 8 (${jumpBad})`);
const late = (id: string, y: number) => R.get(ratingKey(id, y))?.overall ?? 0;
ok(late("28003", 2025) < late("28003", 2014) - 8, `Messi late ${late("28003", 2025)} well below peak ${late("28003", 2014)}`);
ok(late("8198", 2022) < late("8198", 2014) - 5, `Cristiano late ${late("8198", 2022)} below peak ${late("8198", 2014)}`);
ok(late("3373", 2010) < late("3373", 2005) - 5, `Ronaldinho decline ${late("3373", 2010)} vs ${late("3373", 2005)}`);
const bands: Record<string, number> = {};
for (const r of R.values()) { const b = r.overall >= 90 ? "90+" : r.overall >= 86 ? "86-89" : r.overall >= 80 ? "80-85" : r.overall >= 70 ? "70-79" : r.overall >= 60 ? "60-69" : "<60"; bands[b] = (bands[b] ?? 0) + 1; }
console.log("rating bands", bands);
if (bad) { console.error(`${bad} failed`); process.exit(1); } console.log("gamerating rig passed");
