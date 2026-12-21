/** Compact UI glyphs and loading skeleton. Scene art lives in client/public/art/*.webp. */

/** Soccer ball used as a small control glyph, not a scene illustration. */
export function Ball(props: { size?: number; className?: string }) {
  const s = props.size ?? 40;
  return (
    <svg width={s} height={s} viewBox="0 0 48 48" className={props.className} aria-hidden>
      <circle cx="24" cy="24" r="21" fill="#eef3fb" />
      <polygon points="24,16.5 29.8,20.7 27.6,27.5 20.4,27.5 18.2,20.7" fill="#0c1424" />
      <circle cx="24" cy="24" r="21" fill="none" stroke="#0c1424" strokeWidth="2.2" />
    </svg>
  );
}

/** Tiny formation diagram for the setup stepper. */
export function FormationDiagram(props: { n: 7 | 11; active?: boolean }) {
  const rows = props.n === 7 ? [1, 2, 2, 2] : [1, 4, 4, 2];
  const cols = ["#f0b429", "#3d7cff", "#19c37d", "#ff3d57"];
  return (
    <svg viewBox="0 0 60 76" width="48" height="60" aria-hidden className="shrink-0">
      <rect x="1.5" y="1.5" width="57" height="73" rx="6" fill={props.active ? "#123526" : "#0c1424"} stroke="rgba(255,255,255,.28)" strokeWidth="1.5" />
      <g fill="none" stroke="#d7e2f2" strokeWidth="1.2" opacity=".85">
        <line x1="1.5" y1="38" x2="58.5" y2="38" /><circle cx="30" cy="38" r="7" />
        <rect x="16" y="1.5" width="28" height="10" /><rect x="16" y="64" width="28" height="10" />
      </g>
      {rows.map((count, r) => {
        const y = 68 - r * (props.n === 7 ? 18 : 17);
        return Array.from({ length: count }, (_, i) => (
          <circle key={`${r}-${i}`} cx={((i + 1) * 60) / (count + 1)} cy={y} r="4.2" fill={cols[r]} />
        ));
      })}
    </svg>
  );
}

export function ScreenSkeleton(props: { label?: string }) {
  return (
    <div className="mx-auto max-w-md px-4 pt-10" role="status" aria-live="polite">
      <div className="sk-ball"><Ball size={64} /></div>
      <p className="headline mt-4 text-center text-3xl font-bold">{props.label ?? "Loading"}</p>
      <div className="mt-6 grid gap-3">
        {[0, 1, 2].map((i) => <div key={i} className="sk-bar" style={{ animationDelay: `${i * 160}ms` }} />)}
      </div>
    </div>
  );
}
