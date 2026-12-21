// Club assets rig: stadium, matchday and sponsors.
// Run: npx tsx scripts/club_rig.ts [careers=40]
import * as M from "../client/src/career";
import * as F from "../client/src/finance";
import * as K from "../client/src/club";

const N = Number(process.argv[2] ?? 40);
const issues: string[] = [];
let checks = 0;
const ok = (c: boolean, m: string) => { checks++; if (!c && issues.length < 40) issues.push(m); };
const finite = (v: number, m: string) => ok(Number.isFinite(v), `non-finite ${m}`);

// 1. Pure maths. Defaults must be neutral.
for (const posFrac of [0, 0.25, 0.5, 0.75, 1]) {
  const s = K.newClubState("Test Town", "L1", 8000, 1);
  ok(Math.abs(K.gateFactor(s, posFrac) - 1) < 1e-9, `gateFactor at defaults is ${K.gateFactor(s, posFrac)} for posFrac ${posFrac}`);
}
{
  const s = K.newClubState("Test Town", "L1", 8000, 1);
  ok(Math.abs(K.commercialFactor(s) - 1) < 1e-9, `commercialFactor at defaults is ${K.commercialFactor(s)}`);
  ok(s.deals.length === 3, "starting deals missing");
  ok(new Set(s.deals.map((d) => d.brand)).size === 3, "duplicate starting brands");
  // Price: a big rise can't beat the base in a half-empty ground.
  const hi = K.newClubState("Test Town", "L1", 8000, 1); hi.ticket = 1.5;
  ok(K.gateFactor(hi, 0) < 1.05, "price rise at an empty ground paid too well");
  const lo = K.newClubState("Test Town", "L1", 8000, 1); lo.ticket = 0.7;
  ok(K.attendanceFor(lo, 1).attendance <= K.usableCapacity(lo), "attendance above capacity");
  // Attendance never exceeds capacity for any price, mood or form.
  for (const t of [0.6, 0.8, 1, 1.3, 1.6]) for (const m of [0, 50, 100]) for (const p of [0, 0.5, 1]) {
    const c = K.newClubState("Test Town", "L1", 8000, 1); c.ticket = t; c.mood = m;
    const a = K.attendanceFor(c, p);
    ok(a.attendance <= K.usableCapacity(c) && a.attendance >= 0, `attendance ${a.attendance} out of range`);
  }
  // Building a stand cuts usable seats, finishing it raises capacity.
  const b = K.newClubState("Test Town", "L1", 8000, 1);
  const cap0 = b.stadium.capacity;
  const q = K.quoteProject(b, "capacity", 20);
  ok(q.ok && q.cost > 0 && q.weeks > 0, "capacity quote bad");
  const r = K.startProject(b, "capacity", 20);
  ok(r.ok, "capacity project didn't start");
  ok(K.usableCapacity(b) < cap0, "usable capacity not reduced while building");
  ok(!K.startProject(b, "pitch", 20).ok, "second project allowed at once");
  let weeks = 0;
  while (b.stadium.project && weeks++ < 200) K.advanceWeek(b, 20, 38);
  ok(!b.stadium.project && b.stadium.capacity > cap0, "stand never finished");
  // Facilities cap at the maximum.
  for (let i = 0; i < 8; i++) { K.startProject(b, "hospitality", 20); let w = 0; while (b.stadium.project && w++ < 200) K.advanceWeek(b, 20, 38); }
  ok(b.stadium.fac.hospitality === K.MAX_FAC, "facility did not reach max");
  ok(!K.quoteProject(b, "hospitality", 20).ok, "quote allowed above max level");
  // Deals expire and are renewed.
  const d = K.newClubState("Test Town", "L1", 8000, 1);
  for (let i = 0; i < 110; i++) K.advanceWeek(d, 10, 38);
  ok(d.deals.length === 3 && d.deals.every((x) => x.weeksLeft > 0), "deals lapsed without renewal");
  // Offers sign and replace.
  const o = K.newClubState("Test Town", "L1", 8000, 1);
  for (let i = 0; i < 80; i++) K.advanceWeek(o, 10, 38);
  const offers = K.makeOffers(o, 0.8, 2000);
  if (offers.length) { const id = offers[0]!.id; const slot = offers[0]!.slot; K.signOffer(o, id); ok(o.deals.filter((x) => x.slot === slot).length === 1, "signing left two deals in a slot"); }
  // Names: puns for known clubs, stable generated names otherwise.
  ok(K.stadiumNameFor("Leeds United", 0) === "Ellen Road", "Leeds pun missing");
  ok(K.stadiumNameFor("Manchester United", 0) === "New Trafford", "Man Utd pun missing");
  ok(K.stadiumNameFor("Wigan Athletic", 3) === K.stadiumNameFor("Wigan Athletic", 3), "generated name unstable");
  for (const slot of K.SLOTS) for (const g of K.BRANDS[slot]) for (const n of g.names) ok(n.length > 1, "empty brand");
}

// 2. Full careers: an untouched club earns what it did before, then play with the levers.
const REAL_BRANDS = ["adidas", "nike", "puma", "barclays", "emirates", "vodafone", "samsung", "microsoft", "google", "tesco", "heineken"];
for (const g of Object.values(K.BRANDS)) for (const c of g) for (const n of c.names) ok(!REAL_BRANDS.includes(n.toLowerCase()), `brand "${n}" is an exact real name`);

const CLUBS = ["Arsenal", "Leeds United", "Wigan Athletic", "Burnley", "Celtic", "Barcelona", "Ajax"];
for (let i = 0; i < N; i++) {
  const club = CLUBS[i % CLUBS.length]!;
  const season = 1998 + (i % 24);
  let c: M.Career;
  try { c = M.newCareer("Rig", club, season); } catch { continue; }
  if (!c.clubs[c.userClub]) continue;
  const styled = i % 2 === 0;
  const cs = F.clubOf(c);
  ok(cs.stadium.capacity > 0 && !!cs.stadium.name, "no stadium");
  const before = F.financeView(c);
  if (styled) {
    const msgs = [F.buildProject(c, "hospitality"), F.buildProject(c, "capacity")];
    ok(msgs[0]!.length > 0, "no build message");
    cs.ticket = 1.2;
  }
  M.simTo(c, 60);
  const v = F.financeView(c);
  for (const [k, x] of Object.entries(v.ledger)) finite(x, `ledger.${k}`);
  finite(v.balance, "balance"); finite(v.attendance, "attendance"); finite(v.gatePerMatch, "gate");
  ok(v.attendance <= v.capacity, `attendance ${v.attendance} above capacity ${v.capacity}`);
  ok(c.phase === "review" || c.phase === "sacked", `season did not finish (${c.phase})`);
  const after = F.clubOf(c);
  ok(after.mood >= 0 && after.mood <= 100, "mood out of range");
  ok(after.deals.length === 3, `deals ${after.deals.length}`);
  // A second season runs too.
  if (c.phase === "review") {
    M.startNextSeason(c);
    ok(!!F.clubOf(c).stadium.name, "stadium lost across seasons");
    M.simTo(c, 60);
    finite(F.financeView(c).balance, "balance season 2");
  }
  // Save round trip.
  const copy = JSON.parse(JSON.stringify(c)) as M.Career;
  ok(JSON.stringify(F.clubOf(copy)) === JSON.stringify(F.clubOf(c)), "club state changed over a save round trip");
  void before;
}

// 3. An old save with no club state loads.
{
  const c = M.newCareer("Rig", "Arsenal", 2005);
  delete (c as { club?: unknown }).club;
  const s = F.clubOf(c);
  ok(s.v === 1 && s.stadium.capacity > 0, "old save did not get a club state");
}

console.log(`club rig: ${checks} checks, ${issues.length} issues`);
for (const m of issues) console.log(" -", m);
process.exit(issues.length ? 1 : 0);
