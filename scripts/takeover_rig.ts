// Mid-season takeover rig: take a new job part-way through a season, play on,
// and check the finance ledger is labelled as part-season and stays sane.
// Run: npx tsx scripts/takeover_rig.ts [n=20]
import * as M from "../client/src/career";
import * as F from "../client/src/finance";

const N = Number(process.argv[2] ?? 20);
const issues: string[] = [];
let checks = 0;
const ok = (c: boolean, m: string) => { checks++; if (!c && issues.length < 30) issues.push(m); };

for (let i = 0; i < N; i++) {
  const c = M.newCareer("Rig", "Arsenal", 2000 + (i % 10));
  M.simTo(c, 12 + (i % 10));
  const before = F.financeView(c);
  ok(!before.joinWeek, "joinWeek set before any takeover");
  const offers = M.jobOffers(c);
  const target = offers[0];
  if (!target) continue;
  const wk = c.week;
  M.takeJob(c, target);
  const v = F.financeView(c);
  ok(v.joinWeek === wk, `joinWeek ${v.joinWeek} should be ${wk}`);
  ok(c.userClub === target, "club not switched");
  M.simTo(c, 60);
  ok(c.phase === "review" || c.phase === "sacked", `season did not finish: ${c.phase}`);
  const v2 = F.financeView(c);
  ok(v2.joinWeek === wk, "joinWeek lost while playing on");
  for (const x of Object.values(v2.ledger)) ok(Number.isFinite(x), "non-finite ledger");
  ok(v2.ledger.wages <= v2.bill + 0.5, `ledger wages ${v2.ledger.wages} above a full season bill ${v2.bill}`);
  const lastPast = c.fin?.past[c.fin.past.length - 1];
  if (c.phase === "review") ok(lastPast?.from === wk, `saved season from=${lastPast?.from}, expected ${wk}`);
  // A takeover in week 0 is a normal start, not a part season.
}
// Season rollover clears it.
{
  const c = M.newCareer("Rig", "Arsenal", 2005);
  M.simTo(c, 10);
  const t = M.jobOffers(c)[0]!;
  M.takeJob(c, t);
  M.simTo(c, 60);
  const done = c.fin?.past ?? [];
  const last = done[done.length - 1];
  ok(last?.from === 10, `past season from=${last?.from}`);
  if (typeof (M as any).startNextSeason === "function") {
    (M as any).startNextSeason(c);
    ok(!F.financeView(c).joinWeek, "joinWeek survived into next season");
  }
}
console.log(`takeover rig: ${checks} checks, ${issues.length} issues`);
for (const m of issues) console.log(" -", m);
process.exit(issues.length ? 1 : 0);
