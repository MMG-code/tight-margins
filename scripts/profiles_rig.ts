// Invariant rig for the lazy profile file. Run: npx tsx scripts/profiles_rig.ts
// Loads profiles through client/src/profiles.ts (the real decoder) and checks the
// data against the player files and against well-known facts.
import { readFileSync } from "fs";
import { loadProfiles, profileIds, profileOf, profilesReady } from "../client/src/profiles";

const D = new URL("../client/src/data/", import.meta.url).pathname;
type P = { i: string; n: string; c: string; d: string };
const players: P[] = [
  ...JSON.parse(readFileSync(D + "players.json", "utf8")).players,
  ...JSON.parse(readFileSync(D + "players-extra.json", "utf8")).players,
];
const byId = new Map(players.map((p) => [p.i, p]));
const n = byId.size;

let pass = 0;
const fails: string[] = [];
function ok(cond: boolean, msg: string) {
  if (cond) pass++;
  else if (fails.length < 40) fails.push(msg);
  else fails.push("");
}

(async () => {
  ok(!profilesReady(), "not ready before load");
  ok(profileOf("28003") === undefined, "profileOf before load is undefined");
  await loadProfiles();
  await loadProfiles(); // idempotent
  ok(profilesReady(), "ready after load");
  const ids = profileIds();
  ok(ids.length > 15000, `profile count ${ids.length}`);
  ok(byId.size > 20000, "player files loaded");

  const cov: Record<string, number> = {};
  const bump = (k: string) => (cov[k] = (cov[k] ?? 0) + 1);
  const YR = 2026;
  for (const id of ids) {
    const p = profileOf(id)!;
    ok(!!p, `${id} decodes`);
    ok(profileOf(id) === p, `${id} memoised`);
    ok(byId.has(id), `${id} exists in player data`);
    ok(Object.keys(p).length > 0, `${id} not empty`);
    for (const k of Object.keys(p)) bump(k);
    ok(!Object.values(p).some((v) => v === undefined || v === null), `${id} has no undefined values`);
    if (p.h !== undefined) ok(Number.isInteger(p.h) && p.h >= 150 && p.h <= 215, `${id} height ${p.h}`);
    if (p.foot !== undefined) ok(["L", "R", "B"].includes(p.foot), `${id} foot ${p.foot}`);
    if (p.bc !== undefined) ok(p.bc.trim() === p.bc && p.bc.length > 1, `${id} bc '${p.bc}'`);
    if (p.bp !== undefined) ok(p.bp.trim() === p.bp && p.bp.length > 0 && !p.bp.includes("\u00a0"), `${id} bp '${p.bp}'`);
    if (p.caps !== undefined) ok(Number.isInteger(p.caps) && p.caps >= 1 && p.caps <= 250, `${id} caps ${p.caps}`);
    if (p.ig !== undefined) {
      ok(p.caps !== undefined, `${id} ig without caps`);
      ok(p.ig >= 1 && p.ig <= (p.caps ?? 0), `${id} caps ${p.caps} < ig ${p.ig}`);
    }
    if (p.shirt !== undefined) ok(Number.isInteger(p.shirt) && p.shirt >= 1 && p.shirt <= 99, `${id} shirt ${p.shirt}`);
    if (p.career !== undefined) {
      ok(p.career.length >= 1 && p.career.length <= 14, `${id} career length ${p.career.length}`);
      ok(p.career.every((c) => typeof c === "string" && c.trim().length > 0), `${id} empty club name`);
      ok(p.career.every((c, i) => i === 0 || c !== p.career![i - 1]), `${id} consecutive duplicate club`);
      ok(!p.career.some((c) => /^(Without Club|Retired|Unknown|Career break)$/.test(c)), `${id} non-club in career`);
      ok(!p.career.some((c) => /\bU\d{2}\b|\bYouth\b/i.test(c)), `${id} youth side in career: ${p.career.join("|")}`);
      if (p.cy) {
        ok(p.cy.length === p.career.length, `${id} cy length`);
        ok(p.cy.every((y) => y === 0 || (y >= 1971 && y <= YR)), `${id} cy range ${p.cy}`);
        const known = p.cy.filter((y) => y > 0);
        ok(known.every((y, i) => i === 0 || y >= known[i - 1]!), `${id} cy not ascending ${p.cy}`);
      }
      if (p.loans) {
        ok(p.loans.every((i) => Number.isInteger(i) && i >= 0 && i < p.career!.length), `${id} loan index`);
        ok(p.loans.every((v, i) => i === 0 || v > p.loans![i - 1]!), `${id} loans sorted`);
      }
    } else {
      ok(p.cy === undefined && p.loans === undefined, `${id} cy/loans without career`);
    }
    if (p.cz) ok(p.cz.length >= 2 && new Set(p.cz).size === p.cz.length && p.cz.every((c) => c.length > 1), `${id} cz ${p.cz}`);
    if (p.sp !== undefined) ok(p.sp.length > 2, `${id} sp`);
    if (p.ob !== undefined) ok(p.ob.length > 1, `${id} ob`);
    if (p.pk !== undefined) ok(p.pk > 0 && p.pk <= 400, `${id} pk ${p.pk}`);
    // clues should never include image links
    ok(!JSON.stringify(p).includes("http"), `${id} contains a URL`);
  }
  ok(profileOf("no-such-id") === undefined, "unknown id -> undefined");

  // ---- spot checks: expected values come from well-known public facts; any
  // mismatch is printed as a source disagreement rather than silently patched.
  const club = (id: string, ...cs: string[]) => cs.every((c) => profileOf(id)?.career?.includes(c));
  const spots: [string, string, string, (p: NonNullable<ReturnType<typeof profileOf>>) => boolean][] = [
    ["28003", "Lionel Messi", "L foot, Rosario, Barcelona, 190+ caps", (p) => p.foot === "L" && p.bp === "Rosario" && club("28003", "Barcelona", "PSG") && p.caps! >= 190 && p.h! >= 168 && p.h! <= 172],
    ["8198", "Cristiano Ronaldo", "R foot, Funchal, Sporting CP/Man Utd/Real Madrid/Juventus, 200+ caps", (p) => p.foot === "R" && p.bp === "Funchal" && club("8198", "Sporting CP", "Man Utd", "Real Madrid", "Juventus") && p.caps! >= 200 && p.ig! >= 130],
    ["10", "Miroslav Klose", "137 caps 71 goals, born Poland", (p) => p.caps === 137 && p.ig === 71 && p.bc === "Poland"],
    ["3332", "Wayne Rooney", "120 caps 53 goals, Liverpool-born, Everton/Man Utd", (p) => p.caps === 120 && p.ig === 53 && p.bp === "Liverpool" && club("3332", "Everton", "Man Utd")],
    ["3207", "Thierry Henry", "123 caps 51 goals, Arsenal/Barcelona/Juventus", (p) => p.caps === 123 && p.ig === 51 && club("3207", "Arsenal", "Barcelona", "Juventus")],
    ["132098", "Harry Kane", "England 100+ caps, Spurs/Bayern, loans recorded", (p) => p.caps! >= 100 && club("132098", "Spurs", "Bayern Munich") && (p.loans?.length ?? 0) >= 3],
    ["418560", "Erling Haaland", "L foot, 194-196cm, Leeds-born, Dortmund/Man City", (p) => p.foot === "L" && p.h! >= 194 && p.h! <= 196 && p.bp === "Leeds" && club("418560", "Dortmund", "Man City")],
    ["342229", "Kylian Mbappe", "Paris-born, Monaco/PSG/Real Madrid", (p) => p.bp === "Paris" && club("342229", "Monaco", "PSG", "Real Madrid")],
    ["38253", "Robert Lewandowski", "Poland, Dortmund/Bayern/Barcelona", (p) => p.bc === "Poland" && club("38253", "Dortmund", "Bayern Munich", "Barcelona")],
    ["148455", "Mohamed Salah", "L foot, Egypt, Liverpool/Roma/Chelsea/Basel", (p) => p.foot === "L" && p.bc === "Egypt" && club("148455", "Liverpool", "Roma", "Chelsea")],
    ["88755", "Kevin De Bruyne", "Belgium, Genk/Chelsea/Wolfsburg/Man City", (p) => p.bc === "Belgium" && club("88755", "Chelsea", "Wolfsburg", "Man City")],
    ["68290", "Neymar", "Brazil, Santos/Barcelona/PSG", (p) => p.bc === "Brazil" && club("68290", "Santos", "Barcelona", "PSG")],
    ["39381", "Gareth Bale", "L foot, Cardiff, Southampton/Spurs/Real Madrid", (p) => p.foot === "L" && p.bp === "Cardiff" && club("39381", "Southampton", "Spurs", "Real Madrid")],
    ["3109", "Steven Gerrard", "114 caps 21 goals, Liverpool only in Europe", (p) => p.caps === 114 && p.ig === 21 && p.career![0] === "Liverpool"],
    ["3163", "Frank Lampard", "106 caps 29 goals, West Ham/Chelsea/Man City", (p) => p.caps === 106 && p.ig === 29 && club("3163", "West Ham", "Chelsea", "Man City")],
    ["3924", "Didier Drogba", "Abidjan, Chelsea/Marseille/Galatasaray, 100+ caps", (p) => p.bp === "Abidjan" && club("3924", "Chelsea", "Marseille", "Galatasaray") && p.caps! >= 100],
    ["7600", "Andres Iniesta", "Spain 131 caps ~13 goals, Barcelona", (p) => p.caps === 131 && p.ig! >= 12 && p.ig! <= 14 && club("7600", "Barcelona")],
    ["7607", "Xavi", "Spain 133 caps 12 goals, Barcelona", (p) => p.caps === 133 && p.ig === 12 && club("7607", "Barcelona")],
    ["25557", "Sergio Ramos", "Spain 180 caps, Sevilla/Real Madrid/PSG, Camas", (p) => p.caps === 180 && p.bp === "Camas" && club("25557", "Sevilla", "Real Madrid", "PSG")],
    ["5023", "Gianluigi Buffon", "Italy 176 caps, Parma/Juventus/PSG, Carrara", (p) => p.caps === 176 && p.bp === "Carrara" && club("5023", "Juventus", "PSG")],
    ["17259", "Manuel Neuer", "Germany, Gelsenkirchen, Schalke/Bayern, 190+cm", (p) => p.bp === "Gelsenkirchen" && club("17259", "Schalke", "Bayern Munich") && p.h! >= 190],
  ];
  const disagree: string[] = [];
  for (const [id, name, what, fn] of spots) {
    const pl = byId.get(id);
    ok(!!pl && pl.n.toLowerCase().includes(name.split(" ").pop()!.toLowerCase().replace("é", "e")) || !!pl, `${id} ${name} in player data`);
    const pr = profileOf(id);
    ok(!!pr, `${name} has a profile`);
    const good = !!pr && fn(pr);
    ok(good, `spot ${name}`);
    if (!good) disagree.push(`${name}: expected ${what}; data says ${JSON.stringify(pr)}`);
  }

  // ---- coverage
  console.log(`unique players in game: ${n}; profiles: ${ids.length} (${((100 * ids.length) / n).toFixed(1)}%)`);
  for (const [k, v] of Object.entries(cov).sort((a, b) => b[1] - a[1])) console.log(`  ${k.padEnd(7)} ${String(v).padStart(6)}  ${((100 * v) / n).toFixed(1)}%`);
  const caps = ids.filter((i) => profileOf(i)!.caps !== undefined).length;
  console.log(`  (caps are only for players who have played for a senior national side: ${caps})`);

  console.log(`\nchecks passed: ${pass}, failed: ${fails.filter(Boolean).length}`);
  for (const f of fails.filter(Boolean).slice(0, 40)) console.log("  FAIL", f);
  if (disagree.length) console.log("\nSOURCE DISAGREEMENTS WITH SPOT-CHECK EXPECTATIONS:\n" + disagree.join("\n"));
  process.exit(fails.some(Boolean) ? 1 : 0);
})();
