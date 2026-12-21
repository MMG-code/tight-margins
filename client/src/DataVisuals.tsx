// Data visuals: form graphs, value sparklines, table movement
// arrows and a season timeline. Printed-programme style — flat ink
// colours, hard borders, no gloss. Pure presentation: every number
// is derived by the caller from real game data, nothing is invented
// here. Mobile-first; each visual carries a text equivalent.
import "./datavisuals.css";

export type FormResult = "W" | "D" | "L";
const FORM_PTS: Record<FormResult, number> = { W: 3, D: 1, L: 0 };
const FORM_WORD: Record<FormResult, string> = { W: "win", D: "draw", L: "loss" };

/** Last-N results as printed columns: height = points won, oldest
 *  left, latest ringed. Empty state says so instead of faking bars. */
export function FormGraph(props: {
  results: FormResult[]; // oldest → newest
  label: string;
  max?: number;
}) {
  const shown = props.results.slice(-(props.max ?? 10));
  if (!shown.length)
    return <p className="dv-empty">No league results yet — form appears after matchweek one.</p>;
  const pts = shown.reduce((s, r) => s + FORM_PTS[r], 0);
  return (
    <figure className="dv-form" role="img"
      aria-label={`${props.label}: last ${shown.length} league results, oldest first — ${shown.map((r) => FORM_WORD[r]).join(", ")}. ${pts} points from ${shown.length}.`}>
      <div className="dv-form-cols" aria-hidden="true">
        {shown.map((r, i) => (
          <span key={i} className="dv-form-col">
            <span className={`dv-form-bar dv-${r.toLowerCase()}${i === shown.length - 1 ? " dv-latest" : ""}`}
              style={{ height: `${18 + FORM_PTS[r] * 26}%` }} />
            <span className="dv-form-letter">{r}</span>
          </span>
        ))}
      </div>
      <figcaption className="dv-caption">
        {pts} pts from last {shown.length} · oldest left, latest ringed
      </figcaption>
    </figure>
  );
}

/** Compact last-five pills for table rows. */
export function FormPills(props: { results: FormResult[]; club: string }) {
  const shown = props.results.slice(-5);
  if (!shown.length) return <span className="dv-none" aria-label={`${props.club}: no results yet`}>—</span>;
  return (
    <span className="dv-pills" role="img"
      aria-label={`${props.club} form, oldest first: ${shown.map((r) => FORM_WORD[r]).join(", ")}`}>
      {shown.map((r, i) => (
        <span key={i} aria-hidden="true" className={`dv-pill dv-${r.toLowerCase()}`}>{r}</span>
      ))}
    </span>
  );
}

/** Tiny value line with a dashed start-value baseline, end dot and
 *  optional signed delta. Needs 2+ points; one point renders a dot
 *  and no invented trend. `tone="light"` for dark scoreboards. */
export function ValueSparkline(props: {
  points: number[];
  label: string;
  format?: (v: number) => string;
  showDelta?: boolean;
  tone?: "ink" | "light";
  width?: number;
}) {
  const pts = props.points.filter((v) => Number.isFinite(v));
  if (!pts.length) return null;
  const w = props.width ?? 76;
  const h = 26;
  const pad = 3;
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = max - min || Math.max(1, Math.abs(max) * 0.1);
  const x = (i: number) => pad + (pts.length === 1 ? (w - pad * 2) / 2 : (i * (w - pad * 2)) / (pts.length - 1));
  const y = (v: number) => h - pad - ((v - min + span * 0.12) / (span * 1.24)) * (h - pad * 2);
  const first = pts[0] as number;
  const last = pts[pts.length - 1] as number;
  const delta = last - first;
  const fmt = props.format ?? ((v: number) => `${Math.round(v * 10) / 10}`);
  const line = pts.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const area = `${line} L${x(pts.length - 1).toFixed(1)},${h - 1} L${x(0).toFixed(1)},${h - 1} Z`;
  return (
    <span className={`dv-spark${props.tone === "light" ? " dv-spark-light" : ""}${delta < 0 ? " dv-down" : ""}`}
      role="img"
      aria-label={`${props.label}: ${fmt(first)} to ${fmt(last)} over ${pts.length} points`}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" focusable="false">
        {pts.length > 1 && <path d={area} className="dv-spark-area" />}
        {pts.length > 1 && (
          <line x1={pad} x2={w - pad} y1={y(first)} y2={y(first)} className="dv-spark-base" />
        )}
        {pts.length > 1 && <path d={line} className="dv-spark-line" />}
        <circle cx={x(pts.length - 1)} cy={y(last)} r={3} className="dv-spark-dot" />
      </svg>
      {props.showDelta && pts.length > 1 && (
        <span className={`dv-spark-delta ${delta >= 0 ? "dv-up-text" : "dv-down-text"}`} aria-hidden="true">
          {delta >= 0 ? "▲" : "▼"} {fmt(Math.abs(delta))}
        </span>
      )}
    </span>
  );
}

/** Places gained since the previous round. null/0 = no move shown
 *  as a dash, never a fake arrow. */
export function MovementArrow(props: { delta: number | null; club: string }) {
  const d = props.delta;
  if (d == null || d === 0)
    return <span className="dv-move dv-move-flat" role="img"
      aria-label={`${props.club}: no movement since last round`}>—</span>;
  const up = d > 0;
  return (
    <span className={`dv-move ${up ? "dv-up-text" : "dv-down-text"}`} role="img"
      aria-label={`${props.club}: ${up ? "up" : "down"} ${Math.abs(d)} ${Math.abs(d) === 1 ? "place" : "places"} since last round`}>
      <span aria-hidden="true">{up ? "▲" : "▼"}{Math.abs(d)}</span>
    </span>
  );
}

export interface TimelineItem {
  label: string;      // e.g. "2000/01"
  note?: string;      // e.g. "Leeds · 4th" or "Matchweek 12"
  state: "done" | "now" | "todo";
}

/** Season-by-season strip on a printed rule. Scrolls sideways on
 *  phones with snap points; the current season is the red stamp. */
export function SeasonTimeline(props: { items: TimelineItem[]; label: string }) {
  if (!props.items.length) return null;
  return (
    <ol className="dv-timeline" aria-label={props.label}>
      {props.items.map((it, i) => (
        <li key={`${it.label}-${i}`} className={`dv-tl-item dv-tl-${it.state}`}
          aria-current={it.state === "now" ? "true" : undefined}>
          <span className="dv-tl-dot" aria-hidden="true">{it.state === "done" ? "✓" : ""}</span>
          <span className="dv-tl-label">{it.label}</span>
          {it.note && <span className="dv-tl-note">{it.note}</span>}
        </li>
      ))}
    </ol>
  );
}
