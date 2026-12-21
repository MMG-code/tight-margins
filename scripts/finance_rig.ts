// Finance rig: 100 careers x 3 seasons across all ten divisions with four
// money styles. Checks invariants (finite money, old-save normalisation,
// serialize round trip) and reports balance, insolvency and sacking stats.
// Run: npx tsx scripts/finance_rig.ts [careers]
import * as M from "../client/src/career";
import * as F from "../client/src/finance";
import type { Career, LeagueId } from "../client/src/career";

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const irnd = (a: number, b: number) => Math.floor(rnd(a, b + 1));
const pick = <T,>(arr: T[]): T => arr[irnd(0, arr.length - 1)] as T;
const med = (xs: number[]) => { if (!xs.length) return NaN; const s = [...xs].sort((a, b) => a - b); return s[s.length >> 1] as number; };
const avg = (xs: number[]) => xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : NaN;
const f1 = (n: number) => (Number.isFinite(n) ? n.toFixed(1) : "n/a");
const STYLES = ["spender", "saver", "balanced", "reckless"] as const;
type Style = (typeof STYLES)[number];
const issues: string[] = [];
const issue = (s: string) => { if (issues.length < 30) issues.push(s); };
const finite = (v: unknown, tag: string) => { if (typeof v === "number" && !Number.isFinite(v)) issue(`non-finite ${tag}`); };

function checkFin(c: Career, tag: string): void {
  for (const cl of Object.values(c.clubs)) finite(cl.balance, `${tag} balance ${cl.name}`);
  const f = c.fin as unknown as Record<string, unknown> | undefined;
  if (!f) return;
  for (const [k, v] of Object.entries(f)) if (typeof v === "number") finite(v, `${tag} fin.${k}`);
  for (const w of c.fin?.weeks ?? []) finite(w.bal, `${tag} week bal`);
}

function window(c: Career, style: Style): void {
  const club = c.clubs[c.userClub] as M.MClub;
  const league = club.league as LeagueId;
  if (c.youthChoice?.[0]) M.pickYouth(c, c.youthChoice[0].id);
  // Answer inbox: sell when the style wants cash, take counters on our terms.
  const sellIfPressed = style === "saver" || style === "balanced";
  for (const item of [...c.inbox].filter((i) => i.offer)) {
    const p = c.players[item.offer?.playerId ?? ""];
    if (!p || p.club !== c.userClub) continue;
    const squad = M.squadOf(c, c.userClub);
    const top = [...squad].sort((a, b) => b.rating - a.rating).slice(0, 8).some((x) => x.id === p.id);
    const f = F.financeView(c);
    if (sellIfPressed && (!top || f.balance < 0 || f.wageIncome > 0.85) && (item.offer?.fee ?? 0) >= p.value) M.acceptOffer(c, item.id);
    else M.rejectOffer(c, item.id);
  }
  const bids = style === "saver" ? 0 : style === "balanced" ? irnd(1, 2) : style === "spender" ? irnd(2, 3) : irnd(4, 6);
  for (let b = 0; b < bids; b++) {
    const v = F.financeView(c);
    const cap = style === "reckless" ? v.balance + v.overdraft * 0.5 : style === "spender" ? Math.max(0.5, Math.min(v.balance * 0.7, v.transferLeft * 1.3)) : Math.max(0.3, Math.min(v.transferLeft, v.balance * 0.5));
    const wageMul = style === "reckless" ? 1.4 : style === "spender" ? 1.15 : 1.0;
    const squad = M.squadOf(c, c.userClub);
    const worst = Math.min(...squad.map((p) => p.rating));
    const cands = M.marketPlayers(c).filter((p) => p.value * 1.15 <= cap && p.rating > worst + (style === "reckless" ? 2 : 6)
      && !c.pendingBids.some((x) => x.playerId === p.id));
    const target = style === "reckless" || style === "spender"
      ? cands.sort((a, b) => b.rating - a.rating)[0]
      : cands.sort((a, b) => (b.rating - a.rating) / Math.max(1, b.value) - 0)[irnd(0, 2)];
    if (!target) break;
    const wage = Math.round(M.wageDemand(target, league, c.season) * wageMul);
    // A careful manager keeps inside the board's wage budget.
    if (style === "balanced" && v.bill + Math.max(1, wage) * v.rounds / 1000 > v.wageBudget) continue;
    M.placeBid(c, target.id, Math.round(target.value * 1.15 * 100) / 100, Math.max(1, wage), 4);
  }
  for (let w = 0; w < 3; w++) {
    M.advanceWeek(c);
    for (const it of c.inbox.filter((i) => i.counter)) {
      const ctr = it.counter as NonNullable<M.InboxItem["counter"]>;
      const v = F.financeView(c);
      if (style === "reckless" || ctr.fee < v.balance * 0.5) M.acceptCounter(c, it.id); else M.rejectCounter(c, it.id);
    }
  }
}

interface Run {
  style: Style; league: LeagueId; start: number; club: string; end: number; seasons: number;
  sacked: boolean; finSack: boolean; insolv: number; embargoWeeks: number; wageInc: number[]; profit: number[];
  minBal: number;
}
function simulate(): Run {
  const season = irnd(2000, 2024);
  const league = pick(M.ALL_LEAGUES);
  const c0 = M.newCareer("Rig", "Leeds", season);
  const clubs = Object.values(c0.clubs).filter((x) => x.league === league).map((x) => x.name);
  const club = pick(clubs);
  const c = M.newCareer("Rig", club, season);
  const style = pick([...STYLES]);
  const run: Run = { style, league, start: season, club, end: 0, seasons: 0, sacked: false, finSack: false,
    insolv: 0, embargoWeeks: 0, wageInc: [], profit: [], minBal: Infinity };
  checkFin(c, "new");
  for (let s = 0; s < 3; s++) {
    window(c, style);
    let guard = 0;
    while (c.phase !== "review" && c.phase !== "sacked" && guard++ < 90) {
      if (c.phase === "january") { window(c, style); c.phase = "season"; }
      if (c.phase === "preseason") c.phase = "season";
      M.playWeek(c);
      const f = c.fin as F.FinanceState;
      if (f?.embargo) run.embargoWeeks++;
      run.minBal = Math.min(run.minBal, c.clubs[c.userClub]?.balance ?? 0);
      if (guard % 10 === 0) checkFin(c, `S${s}w${guard}`);
    }
    checkFin(c, `S${s}end`);
    run.seasons++;
    const f = c.fin as F.FinanceState;
    run.insolv = f.insolvencies;
    if (c.phase === "sacked") {
      run.sacked = true;
      run.finSack = f.adminSack || f.finHit >= 20;
      break;
    }
    const last = f.past[f.past.length - 1];
    if (last) {
      const inc = last.gates + last.broadcast + last.commercial + last.prize + last.parachute;
      run.wageInc.push(last.wages / Math.max(0.01, inc));
      run.profit.push((inc - last.wages - last.running - last.interest) / Math.max(0.01, inc));
    }
    // serialize round trip every season
    const back = M.deserializeCareer(M.serializeCareer(c));
    if (JSON.stringify(back.fin) !== JSON.stringify(c.fin)) issue(`${club} fin round trip mismatch S${s}`);
    if (s === 0) { // old save: strip fin, game must keep going
      const old = JSON.parse(M.serializeCareer(c)); delete old.fin;
      const o = M.deserializeCareer(JSON.stringify(old));
      if (o.fin) issue("old save grew a fin on load");
      M.startNextSeason(o); checkFin(o, "oldsave");
      if (!o.fin) issue("old save did not get finance after season start");
      const o2 = M.deserializeCareer(JSON.stringify({ ...JSON.parse(M.serializeCareer(c)), fin: { v: 1, club: c.userClub, season: c.season, wageBudget: null } }));
      M.playWeek(o2); checkFin(o2, "partialfin");
    }
    if (s < 2) M.startNextSeason(c);
  }
  run.end = c.clubs[c.userClub]?.balance ?? 0;
  return run;
}

const N = Number(process.argv[2] ?? 100);
const runs: Run[] = [];
for (let i = 0; i < N; i++) {
  try { runs.push(simulate()); } catch (e) { issue(`crash: ${(e as Error).stack?.split("\n").slice(0, 3).join(" | ")}`); }
}
const byTier: Record<string, string[]> = {
  "PL": ["PL"], "Big4 (ES DE IT FR)": ["ES", "DE", "IT", "FR"], "CH": ["CH"], "NL+SC": ["NL", "SC"], "L1": ["L1"], "L2": ["L2"],
};
console.log(`\n=== ${runs.length} careers, 3 seasons ===`);
console.log("Ending balance (GBPm) by start division:");
for (const [name, ls] of Object.entries(byTier)) {
  const r = runs.filter((x) => ls.includes(x.league));
  console.log(`  ${name.padEnd(20)} n=${String(r.length).padStart(2)} median ${f1(med(r.map((x) => x.end)))}  min ${f1(Math.min(...r.map((x) => x.end)))}  max ${f1(Math.max(...r.map((x) => x.end)))}  negative ${r.filter((x) => x.end < 0).length}`);
}
console.log("Wage-to-income and trading margin (per completed season) by division:");
for (const [name, ls] of Object.entries(byTier)) {
  const r = runs.filter((x) => ls.includes(x.league));
  console.log(`  ${name.padEnd(20)} wage/income median ${f1(med(r.flatMap((x) => x.wageInc)) * 100)}%  trading margin median ${f1(med(r.flatMap((x) => x.profit)) * 100)}%`);
}
console.log("By style:");
for (const st of STYLES) {
  const r = runs.filter((x) => x.style === st);
  console.log(`  ${st.padEnd(9)} n=${String(r.length).padStart(2)} end bal median ${f1(med(r.map((x) => x.end)))}  negative ${r.filter((x) => x.end < 0).length}  min-ever ${f1(med(r.map((x) => x.minBal)))}  insolvent ${r.filter((x) => x.insolv > 0).length}  embargo ${r.filter((x) => x.embargoWeeks > 0).length}  sacked ${r.filter((x) => x.sacked).length} (finance ${r.filter((x) => x.finSack).length})  wage/inc ${f1(med(r.flatMap((x) => x.wageInc)) * 100)}%`);
}
const savers = runs.filter((x) => x.style === "saver" || x.style === "balanced");
console.log(`Saver+balanced trading margin median ${f1(med(savers.flatMap((x) => x.profit)) * 100)}%, wage/income ${f1(med(savers.flatMap((x) => x.wageInc)) * 100)}%`);
console.log(`Totals: insolvencies ${runs.filter((x) => x.insolv > 0).length}, embargoed ${runs.filter((x) => x.embargoWeeks > 0).length}, sacked ${runs.filter((x) => x.sacked).length}, finance-driven sackings ${runs.filter((x) => x.finSack).length}`);

// AI baseline: model margins by finishing place band, at several eras.
console.log("Model margin (income - wages - running, % of income) by finishing band, AI squads:");
for (const season of [2002, 2012, 2024]) {
  const c = M.newCareer("Rig", "Leeds", season);
  const rows: string[] = [];
  for (const league of M.ALL_LEAGUES) {
    const t = M.tableOf(c, league);
    const sorted = [...t].sort((a, b) => F.modelClub(c, b.name).stature - F.modelClub(c, a.name).stature);
    const band = (lo: number, hi: number) => avg(sorted.slice(lo, hi).map((x, i) => {
      const m = F.modelClub(c, x.name, lo + i + 1); return m.margin / m.revenue * 100;
    }));
    const n = sorted.length, th = Math.max(1, Math.floor(n / 3));
    rows.push(`${league} top ${f1(band(0, th))} mid ${f1(band(th, n - th))} bottom ${f1(band(n - th, n))}`);
  }
  console.log(`  ${season}: ${rows.join(" | ")}`);
}
console.log(issues.length ? `ISSUES (${issues.length}): ${issues.join(" | ")}` : "No invariant issues.");
process.exitCode = issues.length ? 1 : 0;
