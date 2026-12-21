// Staff, scouting and academy rig.
// Run: npx tsx scripts/staff_rig.ts [careers=16]
import * as M from "../client/src/career";
import * as F from "../client/src/finance";
import * as S from "../client/src/staff";

const N = Number(process.argv[2] ?? 16);
const issues: string[] = [];
let checks = 0;
const ok = (c: boolean, m: string) => { checks++; if (!c && issues.length < 40) issues.push(m); };
const fin = (v: number, m: string) => ok(Number.isFinite(v), `non-finite ${m}`);

// 1. No staff means no effect at all.
ok(S.devBonus(undefined, "F") === 0 && S.declineCut(undefined) === 0 && S.injuryCut(undefined) === 0 && S.durationCut(undefined) === 0 && S.recoveryBonus(undefined) === 0, "effects not neutral with no staff state");
{
  const s = S.newStaffState("Test Town", 2005, 7);
  for (const pos of ["G", "D", "M", "F"] as const) ok(S.devBonus(s, pos) === 0, `devBonus not 0 for empty staff at ${pos}`);
  ok(S.declineCut(s) === 0 && S.injuryCut(s) === 0 && S.durationCut(s) === 0 && S.recoveryBonus(s) === 0, "empty staff not neutral");
  ok(S.staffBill(s, 20) === 0, "empty staff costs money");
  ok(s.pool.length >= 8 * 2 && s.pool.every((x) => x.rating >= 40 && x.rating <= 95), "pool missing or ratings out of range");
  ok(S.intakeSize(1) === 3, `level 1 intake ${S.intakeSize(1)}`);
  ok([1, 2, 3, 4, 5].every((l, i, a) => i === 0 || S.intakeSize(l) >= S.intakeSize(a[i - 1]!)), "intake size not monotone");
  // Caps hold for the best possible staff.
  const top: S.StaffState = { ...s, staff: S.ROLES.filter((r) => r !== "scout").map((role, i) => ({ id: 100 + i, name: "X", role, rating: 95, age: 40, years: 3, note: "" })) };
  for (const pos of ["G", "D", "M", "F"] as const) ok(S.devBonus(top, pos) <= S.CAPS.devUp + 1e-9, `devBonus over cap at ${pos}`);
  ok(S.declineCut(top) <= S.CAPS.declineCut + 1e-9, "declineCut over cap");
  ok(S.injuryCut(top) <= S.CAPS.injuryCut + 1e-9, "injuryCut over cap");
  ok(S.durationCut(top) <= S.CAPS.durationCut + 1e-9, "durationCut over cap");
  ok(S.recoveryBonus(top) <= S.CAPS.recovery + 1e-9, "recovery over cap");
  ok(S.devBonus(top, "F") > 0.2 && S.injuryCut(top) > 0.15, "best staff has almost no effect");
  // Cost rises with rating and is finite.
  let prev = 0;
  for (let r = 40; r <= 95; r += 5) { const c = S.annualCost(r, 20); ok(c >= prev && Number.isFinite(c), `cost not monotone at ${r}`); prev = c; }
  // Hiring rules.
  const h = S.newStaffState("Test Town", 2005, 7);
  const phys = h.pool.filter((x) => x.role === "physio");
  ok(S.hire(h, phys[0]!.id).ok, "first physio not hired");
  ok(!S.hire(h, phys[1]!.id).ok, "second physio allowed");
  const scouts = h.pool.filter((x) => x.role === "scout");
  let hired = 0; const regions = new Set<string>();
  for (const sc of scouts) { const r = S.hire(h, sc.id); if (r.ok) { hired++; regions.add(sc.region!); } }
  ok(hired <= S.MAX_SCOUTS, `hired ${hired} scouts`);
  ok(regions.size === hired, "two scouts in one region");
  ok(!S.hire(h, 999999).ok, "hired a ghost");
  const sacked = S.dismiss(h, h.staff[0]!.id, 20);
  ok(sacked.ok && sacked.payoff >= 0 && Number.isFinite(sacked.payoff), "dismiss failed");
  // Season turn: contracts run out, pool refreshes, ratings stay legal.
  const y = S.newStaffState("Test Town", 2005, 7);
  for (const x of y.pool.slice(0, 5)) S.hire(y, x.id);
  const before = y.staff.length;
  for (let i = 0; i < 6; i++) S.staffSeasonEnd(y, 2006 + i, 0.5);
  ok(y.staff.length < before || before === 0, "staff never leave over six seasons");
  ok(y.staff.every((x) => x.rating >= 40 && x.rating <= 95 && x.years > 0), "bad staff after seasons");
  ok(y.pool.length > 0, "pool empty after a season");
}

// 2. Scouting accuracy.
{
  const c = M.newCareer("Rig", "Arsenal", 2008);
  const others = Object.values(c.players).filter((p) => p.club !== c.userClub && p.club !== "OUT").slice(0, 300);
  const none = S.newStaffState("Arsenal", 2008, 1);
  const good = S.newStaffState("Arsenal", 2008, 1);
  for (const r of S.REGIONS) good.staff.push({ id: 500 + good.staff.length, name: "G", role: "scout", rating: 90, age: 40, years: 3, region: r, note: "" });
  good.staff.push({ id: 900, name: "C", role: "chief", rating: 90, age: 40, years: 3, note: "" });
  let widthNone = 0, widthGood = 0;
  for (const p of others) {
    const a = S.scoutView(none, c, p), b = S.scoutView(good, c, p), a2 = S.scoutView(none, c, p);
    ok(a.lo <= p.rating && p.rating <= a.hi, `true rating outside range with no scouts (${p.rating} in ${a.lo}-${a.hi})`);
    ok(b.lo <= p.rating && p.rating <= b.hi, `true rating outside range with top scouts (${p.rating} in ${b.lo}-${b.hi})`);
    ok(a.lo === a2.lo && a.hi === a2.hi, "range not stable for the same player");
    widthNone += a.hi - a.lo; widthGood += b.hi - b.lo;
  }
  ok(widthGood < widthNone * 0.6, `top scouts not clearly sharper (${widthGood} vs ${widthNone})`);
  const mine = Object.values(c.players).find((p) => p.club === c.userClub)!;
  const mv = S.scoutView(none, c, mine);
  ok(mv.exact && mv.lo === mine.rating && mv.hi === mine.rating, "own player not exact");
  ok(S.regionOf("England") === "UK" && S.regionOf("Brazil") === "Americas" && S.regionOf("Nigeria") === "Africa" && S.regionOf("Japan") === "Asia" && S.regionOf("Spain") === "Europe" && S.regionOf(undefined) === "Europe", "regionOf wrong");
  // Coverage rises with quality and with a chief scout.
  const one = S.newStaffState("Arsenal", 2008, 1);
  one.staff.push({ id: 1, name: "S", role: "scout", rating: 60, age: 40, years: 3, region: "Europe", note: "" });
  const one2 = S.newStaffState("Arsenal", 2008, 1);
  one2.staff.push({ id: 1, name: "S", role: "scout", rating: 90, age: 40, years: 3, region: "Europe", note: "" });
  ok(S.coverage(one2, "Europe") > S.coverage(one, "Europe"), "better scout not better");
  ok(S.coverage(one, "Asia") === 0, "scout covers another region");
  ok(S.coverage(none, "Europe") === 0 && S.coverage(good, "Asia") <= 1, "coverage range wrong");
}

// 3. Academy.
{
  const lv = (level: number, head: number) => {
    const s = S.newStaffState("Test Town", 2005, 3); s.academy = level;
    if (head) s.staff.push({ id: 1, name: "Y", role: "youth", rating: head, age: 40, years: 3, note: "" });
    let r = 0, pot = 0, n = 0, wid = 0;
    for (let i = 0; i < 400; i++) for (const p of S.youthIntake(s, 2005, Math.random)) { r += p.trueRating; pot += p.truePotential; wid += p.ratingHi - p.ratingLo; n++;
      ok(p.ratingLo <= p.trueRating && p.trueRating <= p.ratingHi, "prospect truth outside the shown range");
      ok(p.trueRating >= 48 && p.truePotential >= p.trueRating && p.truePotential <= 95 && p.age >= 16 && p.age <= 18, "prospect out of range"); }
    return { r: r / n, pot: pot / n, wid: wid / n, n: S.youthIntake(s, 2005, Math.random).length };
  };
  const a = lv(1, 0), b = lv(3, 0), c5 = lv(5, 0), d = lv(1, 90);
  ok(a.n === 3 && c5.n === 5, `intake sizes ${a.n}, ${c5.n}`);
  ok(a.r > 58 && a.r < 62, `level 1 average rating ${a.r.toFixed(1)} drifted from the old 60`);
  ok(b.r > a.r && c5.r > b.r, "academy level doesn't raise quality");
  ok(c5.pot > a.pot + 3, "academy level doesn't raise potential");
  ok(d.wid < a.wid * 0.7, `head of youth doesn't narrow ranges (${d.wid.toFixed(1)} vs ${a.wid.toFixed(1)})`);
  const q1 = S.quoteAcademy(S.newStaffState("T", 2005, 1), 20);
  ok(q1.ok && q1.cost > 0 && q1.weeks > 0 && q1.to === 2, "academy quote wrong");
  const s = S.newStaffState("T", 2005, 1);
  ok(S.startAcademy(s, 20).ok && !S.startAcademy(s, 20).ok, "second academy project allowed");
  let w = 0; while (s.project && w++ < 200) S.advanceAcademy(s);
  ok(s.academy === 2 && !s.project, "academy never finished");
  s.academy = 5; ok(!S.quoteAcademy(s, 20).ok, "academy upgrade past level 5");
}

// 4. Full careers: staff change results in the right direction, money stays sane.
const CLUBS = ["Arsenal", "Leeds United", "Wigan Athletic", "Burnley", "Celtic", "Barcelona", "Ajax"];
const stats = { with: { inj: 0, out: 0, dev: 0, n: 0 }, without: { inj: 0, out: 0, dev: 0, n: 0 } };
for (let i = 0; i < N; i++) {
  const club = CLUBS[i % CLUBS.length]!;
  for (const withStaff of [false, true]) {
    let c: M.Career;
    try { c = M.newCareer("Rig", club, 2000 + (i % 15)); } catch { continue; }
    if (!c.clubs[c.userClub]) continue;
    if (withStaff) {
      const s = F.staffOf(c);
      for (const role of S.ROLES) {
        const cands = s.pool.filter((x) => x.role === role).sort((a, b) => b.rating - a.rating);
        for (const cand of cands) { if (S.canHire(s, cand).ok) { F.hireStaff(c, cand.id); if (role !== "scout") break; } }
      }
      F.buildAcademy(c);
      ok(s.staff.length >= 7, `hired only ${s.staff.length} staff`);
    }
    const mine = Object.values(c.players).filter((p) => p.club === c.userClub);
    const r0 = mine.reduce((a, p) => a + p.rating, 0) / Math.max(1, mine.length);
    let weeksOut = 0, ticks = 0;
    for (let w = 0; w < 60 && c.phase !== "review" && c.phase !== "sacked"; w++) {
      M.simTo(c, c.week + 1);
      for (const p of Object.values(c.players)) if (p.club === c.userClub) { weeksOut += p.injured > 0 ? 1 : 0; }
      ticks++;
    }
    const r1 = Object.values(c.players).filter((p) => p.club === c.userClub).reduce((a, p) => a + p.rating, 0) / Math.max(1, Object.values(c.players).filter((p) => p.club === c.userClub).length);
    const v = F.financeView(c);
    fin(v.balance, "balance"); for (const [k, x] of Object.entries(v.ledger)) fin(x, `ledger.${k}`);
    ok(c.phase === "review" || c.phase === "sacked", `season did not finish (${c.phase})`);
    const bucket = withStaff ? stats.with : stats.without;
    bucket.out += weeksOut / Math.max(1, ticks); bucket.dev += r1 - r0; bucket.n++;
    if (withStaff && c.phase === "review") {
      ok(F.staffBillOf(c) > 0, "staff bill is zero with staff");
      M.startNextSeason(c);
      ok(!!c.youthChoice && c.youthChoice.length >= 3, "no youth choice after rollover");
      const copy = JSON.parse(JSON.stringify(c)) as M.Career;
      ok(JSON.stringify(F.staffOf(copy)) === JSON.stringify(F.staffOf(c)), "staff changed over a save round trip");
    }
  }
}
const mean = (b: { out: number; dev: number; n: number }) => ({ out: b.out / Math.max(1, b.n), dev: b.dev / Math.max(1, b.n) });
const W = mean(stats.with), O = mean(stats.without);
console.log(`avg injured players: ${W.out.toFixed(2)} with staff, ${O.out.toFixed(2)} without. avg rating change: ${W.dev.toFixed(3)} with, ${O.dev.toFixed(3)} without`);
ok(W.out <= O.out * 1.02, "staff did not reduce injuries");
ok(W.dev >= O.dev - 0.02, "staff did not help development");

// 5. Old save with no staff state loads and a club change drops the old backroom.
{
  const c = M.newCareer("Rig", "Arsenal", 2005);
  delete (c as { staff?: unknown }).staff;
  ok(F.staffOf(c).v === 1, "old save did not get a staff state");
  F.hireStaff(c, c.staff!.pool.find((x) => x.role === "physio")!.id);
  ok(c.staff!.staff.length === 1, "hire failed");
  M.simTo(c, 8);
  const t = M.jobOffers(c)[0]!;
  M.takeJob(c, t);
  ok(!c.staff, "old club's staff followed the manager to a new club");
  ok(F.staffOf(c).staff.length === 0 && F.staffOf(c).club === t, "new club's staff not fresh");
}

console.log(`staff rig: ${checks} checks, ${issues.length} issues`);
for (const m of issues) console.log(" -", m);
process.exit(issues.length ? 1 : 0);
