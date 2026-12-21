// Finance tab for The Long Haul: season income and costs, cash flow,
// wage bill against the board's budget, transfer budget and a plain
// projection. All maths lives in finance.ts.
import "./finance.css";
import { ClubBadge } from "./Badge";
import { ClubFacts, LeagueBadge } from "./Crest";
import { financeView, type FinanceView } from "./finance";
import { money as gameMoney, seasonLabel, LEAGUE_NAMES } from "./career";
import type { Career } from "./career";

/** Small sums read better in thousands. */
const money = (v: number) => (Math.abs(v) > 0 && Math.abs(v) < 1 ? `${v < 0 ? "-" : ""}£${Math.round(Math.abs(v) * 1000)}k` : gameMoney(v));
const pct = (v: number) => `${Math.round(v * 100)}%`;
const signed = (v: number) => `${v < 0 ? "-" : "+"}${money(Math.abs(v))}`;

function Bars(props: { rows: { label: string; total: number; done: number }[]; cost?: boolean }) {
  const max = Math.max(0.01, ...props.rows.map((r) => r.total));
  return (
    <div className={props.cost ? "fin-bar-cost" : ""}>
      {props.rows.map((r) => (
        <div key={r.label} className="fin-bar-row">
          <span className="fin-bar-label">{r.label}</span>
          <span className="fin-bar-track" aria-hidden="true">
            <span className="fin-bar-fill" style={{ width: `${(r.total / max) * 100}%` }} />
            <span className="fin-bar-done" style={{ width: `${(Math.min(r.done, r.total) / max) * 100}%` }} />
          </span>
          <span className="fin-bar-num">{money(r.total)}</span>
        </div>
      ))}
    </div>
  );
}

function CashFlow(props: { v: FinanceView }) {
  const pts = props.v.weeks;
  if (pts.length < 2)
    return <p className="fin-note">Play a few matchweeks and the cash flow line appears here.</p>;
  const W = 320, H = 150, padL = 6, padR = 6, padT = 12, padB = 16;
  const vals = pts.map((p) => p.bal);
  const pad = Math.max(0.05, (Math.max(...vals) - Math.min(...vals)) * 0.12);
  const lo = Math.min(...vals) - pad, hi = Math.max(...vals) + pad;
  const span = Math.max(0.01, hi - lo);
  const xs = (i: number) => padL + (i / (pts.length - 1)) * (W - padL - padR);
  const ys = (v: number) => padT + (1 - (v - lo) / span) * (H - padT - padB);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${xs(i).toFixed(1)} ${ys(p.bal).toFixed(1)}`).join(" ");
  const odY = -props.v.overdraft > lo ? ys(-props.v.overdraft) : 999;
  return (
    <svg className="fin-chart" viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label={`Club balance by matchweek, from ${money(vals[0] as number)} to ${money(vals[vals.length - 1] as number)}`}>
      {lo < 0 && hi > 0 && <line x1={padL} x2={W - padR} y1={ys(0)} y2={ys(0)} stroke="#9aabc4" strokeWidth="1.5" />}
      {odY < H - padB && <line x1={padL} x2={W - padR} y1={odY} y2={odY} stroke="#c8102e" strokeWidth="1.5" strokeDasharray="5 4" />}
      <path d={line} fill="none" stroke="#3d7cff" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={xs(pts.length - 1)} cy={ys(vals[vals.length - 1] as number)} r="4.5" fill="#ff3d57" stroke="#0c1424" strokeWidth="1.5" />
      <text x={padL + 2} y={10} fontSize="10" fontWeight="800" fill="#9aabc4">BALANCE BY MATCHWEEK</text>
      {odY < H - padB && <text x={W - padR - 2} y={odY - 3} fontSize="9" fontWeight="800" fill="#c8102e" textAnchor="end">OVERDRAFT LIMIT</text>}
      <text x={padL + 2} y={H - 4} fontSize="9" fontWeight="700" fill="#9aabc4">WEEK {pts[0]?.w}</text>
      <text x={W - padR - 2} y={H - 4} fontSize="9" fontWeight="700" fill="#9aabc4" textAnchor="end">WEEK {pts[pts.length - 1]?.w}</text>
    </svg>
  );
}

function Meter(props: { value: number; budget: number; label: string }) {
  const top = Math.max(props.value, props.budget) * 1.15;
  const over = props.value > props.budget;
  return (
    <div className="fin-meter mt-6" role="img" aria-label={`${props.label}: ${money(props.value)} against ${money(props.budget)}`}>
      <span className={`fin-meter-fill ${over ? "over" : ""}`} style={{ width: `${Math.min(100, (props.value / top) * 100)}%` }} />
      <span className="fin-meter-mark" style={{ left: `${(props.budget / top) * 100}%` }} />
      <span className="fin-meter-cap" style={{ left: `${Math.min(88, Math.max(12, (props.budget / top) * 100))}%` }}>Budget {money(props.budget)}</span>
    </div>
  );
}

export function FinanceTab(props: { career: Career }) {
  const c = props.career;
  const club = c.clubs[c.userClub];
  if (!club) return null;
  const v = financeView(c);
  const p = v.proj;
  const L = v.ledger;
  const costs = p.wages + p.running + p.interest;
  const label = v.status === "healthy" ? "Healthy" : v.status === "tight" ? "Tight" : v.status === "danger" ? "In danger" : "Insolvent";
  const tagCls = v.status === "healthy" ? "fin-tag-ok" : v.status === "tight" ? "fin-tag-tight" : "fin-tag-bad";
  const ending = p.endBalance;
  const wageShare = v.wageIncome;
  const finished = c.phase === "review";
  const projection = ending >= 0
    ? `At this rate you will end the season at ${money(ending)}${ending > v.balance ? ", up" : ", down"} ${money(Math.abs(ending - v.balance))} from now.`
    : `At this rate you will end the season at ${money(ending)}. ${ending < -v.overdraft ? "That is past the overdraft limit. Expect an embargo." : "You will be in the overdraft."}`;
  const boardLines: string[] = [];
  if (v.embargo) boardLines.push("The board have frozen all paid transfers until the debt is cleared.");
  if (v.bill > v.wageBudget * 1.03) boardLines.push(`The wage bill is ${money(v.bill - v.wageBudget)} over budget and board confidence drops every week it stays that way.`);
  else boardLines.push("The wage bill is inside the board's budget.");
  if (v.transferLeft < 0) boardLines.push(`Transfer spending is ${money(-v.transferLeft)} over what the board allowed.`);
  else boardLines.push(`${money(v.transferLeft)} is left to spend on fees this season.`);
  if (wageShare > 0.9) boardLines.push(`Wages swallow ${pct(wageShare)} of income. Under ${pct(v.wageTarget + 0.1)} is what the board want.`);
  if (v.balance < 0) boardLines.push(`You are ${money(-v.balance)} overdrawn at 7% interest.`);
  if (v.insolvencies > 0) boardLines.push(`The club has been through administration ${v.insolvencies > 1 ? `${v.insolvencies} times` : "once"}. A second time means the sack.`);

  return (
    <div className="mt-4 grid gap-4">
      <section className="panel p-4">
        <div className="flex items-start gap-3">
          <ClubBadge club={c.userClub} size={44} />
          <div className="min-w-0 flex-1">
            <p className="headline text-2xl">{c.userClub}</p>
            <p className="flex items-center gap-1.5 text-sm font-semibold text-[var(--dim)]">
              <LeagueBadge league={v.league} size={15} />
              <span>{LEAGUE_NAMES[v.league]} {seasonLabel(c.season)}</span>
            </p>
            <ClubFacts club={c.userClub} />
          </div>
          <span className={`tag ${tagCls}`}>{label}</span>
        </div>
        <div className="mt-4 flex items-end justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--dim)]">Bank balance</p>
            <p className={`fin-big ${v.balance < 0 ? "fin-neg" : ""}`}>{money(v.balance)}</p>
          </div>
          <div className="text-right">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--dim)]">Overdraft limit</p>
            <p className="headline text-2xl">{money(v.overdraft)}</p>
          </div>
        </div>
        <p className="mt-3 font-semibold">{finished ? `Season closed at ${money(v.balance)}.` : projection}</p>
        <p className="fin-note mt-1">An estimate from this week's wages, fixtures and a prize for your current place.</p>
      </section>

      <section className="panel p-4">
        <h3 className="headline text-2xl">Season income</h3>
        <p className="fin-note mb-2">Full bar is the projection. Dark part is banked so far.{v.joinWeek ? ` Your own ledger counts from matchweek ${v.joinWeek + 1}, when you took over.` : ""}</p>
        <Bars rows={[
          { label: "Gate receipts", total: p.gates, done: L.gates },
          { label: "Broadcast", total: p.broadcast, done: L.broadcast },
          { label: "Commercial", total: p.commercial, done: L.commercial },
          { label: "Prize money", total: p.prize, done: L.prize },
          ...(p.parachute > 0.005 ? [{ label: "Parachute", total: p.parachute, done: L.parachute }] : []),
        ]} />
        <div className="mt-2 flex justify-between border-t-2 border-dashed border-[var(--rule)] pt-2 text-sm font-extrabold">
          <span>Total income</span><span>{money(p.revenue)}</span>
        </div>
        <h3 className="headline mt-4 text-2xl">Season costs</h3>
        <Bars cost rows={[
          { label: "Player wages", total: p.wages, done: L.wages },
          { label: "Running costs", total: p.running, done: L.running },
          ...(p.interest > 0.005 ? [{ label: "Interest", total: p.interest, done: L.interest }] : []),
        ]} />
        <div className="mt-2 flex justify-between border-t-2 border-dashed border-[var(--rule)] pt-2 text-sm font-extrabold">
          <span>Trading result</span><span className={p.revenue - costs < 0 ? "fin-neg" : ""}>{signed(p.revenue - costs)}</span>
        </div>
        <p className="fin-note mt-2">
          Home gate about {money(v.gatePerMatch)} a match, {v.attendance.toLocaleString("en-GB")} of {v.capacity.toLocaleString("en-GB")} seats.
          {v.parachute > 0 ? ` Includes ${money(v.parachute)} of parachute money after relegation.` : ""} Money is scaled to this game's wage levels, so treat it as an estimate.
        </p>
      </section>

      <section className="panel p-4">
        <h3 className="headline text-2xl">Cash flow</h3>
        <div className="mt-2"><CashFlow v={v} /></div>
      </section>

      <section className="panel p-4">
        <h3 className="headline text-2xl">Wage bill</h3>
        <p className="font-semibold">{money(v.bill)} a season, {pct(wageShare)} of projected income.</p>
        <Meter value={v.bill} budget={v.wageBudget} label="Wage bill" />
        <p className="fin-note mt-3">The board set the wage budget at the start of the season. Clubs in the {LEAGUE_NAMES[v.league]} spend about {pct(v.wageTarget)} of income on wages.</p>
      </section>

      <section className="panel p-4">
        <h3 className="headline text-2xl">Transfer budget</h3>
        <p className="font-semibold">{money(Math.max(0, v.transferLeft))} left of {money(v.transferBudget)}.</p>
        <Meter value={Math.max(0, v.transferBudget - v.transferLeft)} budget={v.transferBudget} label="Transfer spend" />
        <p className="fin-note mt-3">Half of any sale money is added back. Going over costs board confidence. Fees cannot pass your balance plus half the overdraft.</p>
      </section>

      <section className="panel p-4">
        <h3 className="headline text-2xl">The board on money</h3>
        <p className="font-semibold">Confidence {Math.round(v.confidence)}%</p>
        <ul className="mt-2 grid gap-1.5">
          {boardLines.map((t) => <li key={t} className="ticket px-3 py-2 text-sm font-semibold">{t}</li>)}
        </ul>
      </section>

      {v.past.length > 0 && (
        <section className="panel p-4">
          <h3 className="headline text-2xl">Past seasons</h3>
          <table className="fin-table mt-2">
            <thead><tr><th>Season</th><th>Income</th><th>Wages</th><th>Result</th><th>Bank</th></tr></thead>
            <tbody>
              {[...v.past].reverse().map((s) => {
                const inc = s.gates + s.broadcast + s.commercial + s.prize + s.parachute;
                const res = inc - s.wages - s.running - s.interest;
                return (
                  <tr key={s.season}><td>{seasonLabel(s.season)}{s.from ? <span className="fin-note"> from wk {s.from + 1}</span> : null}</td><td>{money(inc)}</td><td>{money(s.wages)}</td>
                    <td className={res < 0 ? "fin-neg" : ""}>{signed(res)}</td><td>{money(s.balanceEnd)}</td></tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
