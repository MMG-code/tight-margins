// Hand-built flat SVG illustration. No gradients, no glow: ink keylines on flat
// print colours. All motion is CSS (see hub.css).
const INK = "#1a1d21";
const CREAM = "#fffdf4";
const RED = "#c8102e";
const NAVY = "#1d4e89";
const GREEN = "#1e7a46";
const MUSTARD = "#f2b705";

const pent = (cx: number, cy: number, r: number, rot: number) =>
  Array.from({ length: 5 }, (_, i) => {
    const a = ((rot + i * 72) * Math.PI) / 180;
    return `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`;
  }).join(" ");

const star = (cx: number, cy: number, r: number) => {
  const p = pent(cx, cy, r, -90).split(" ");
  return [0, 2, 4, 1, 3].map((i) => p[i]).join(" ");
};

/** Soccer ball: ink pentagons on white, classic seams. */
export function Ball(props: { size?: number; className?: string }) {
  const s = props.size ?? 40;
  const verts = Array.from({ length: 5 }, (_, i) => ((-90 + i * 72) * Math.PI) / 180);
  return (
    <svg width={s} height={s} viewBox="0 0 48 48" className={props.className} aria-hidden>
      <defs>
        <clipPath id="ball-clip"><circle cx="24" cy="24" r="21" /></clipPath>
      </defs>
      <circle cx="24" cy="24" r="21" fill={CREAM} />
      <g clipPath="url(#ball-clip)">
        <polygon points={pent(24, 24, 7.5, -90)} fill={INK} />
        {verts.map((a, i) => (
          <g key={i}>
            <line x1={24 + 7.5 * Math.cos(a)} y1={24 + 7.5 * Math.sin(a)} x2={24 + 14 * Math.cos(a)} y2={24 + 14 * Math.sin(a)} stroke={INK} strokeWidth="1.6" />
            <polygon points={pent(24 + 21 * Math.cos(a), 24 + 21 * Math.sin(a), 8, (a * 180) / Math.PI + 180)} fill={INK} />
            <line x1={24 + 14 * Math.cos(a)} y1={24 + 14 * Math.sin(a)} x2={24 + 14 * Math.cos(a + 0.63)} y2={24 + 14 * Math.sin(a + 0.63)} stroke={INK} strokeWidth="1.6" />
          </g>
        ))}
      </g>
      <circle cx="24" cy="24" r="21" fill="none" stroke={INK} strokeWidth="2.4" />
    </svg>
  );
}

/** Floodlight tower: pole, lamp head with a 3x2 grid, flat rays. */
export function Floodlight(props: { x: number; y: number; h: number; flip?: boolean; delay?: number }) {
  const { x, y, h } = props;
  const lamps = [0, 1, 2].flatMap((c) => [0, 1].map((r) => ({ c, r })));
  return (
    <g>
      <rect x={x - 2} y={y + 14} width="4" height={h} fill={INK} />
      <rect x={x - 12} y={y} width="24" height="16" rx="2" fill="#3a3f46" stroke={CREAM} strokeWidth="1.2" />
      {lamps.map(({ c, r }) => (
        <circle key={`${c}${r}`} cx={x - 7 + c * 7} cy={y + 4.5 + r * 7} r="2.6" fill={MUSTARD} className="lamp" style={{ animationDelay: `${(props.delay ?? 0) + (c + r * 3) * 90}ms` }} />
      ))}
      <g stroke={MUSTARD} strokeWidth="1.6" strokeLinecap="round" className="rays">
        {[-1, 0, 1].map((k) => (
          <line key={k} x1={x + k * 9} y1={y - 3} x2={x + k * 13} y2={y - 10} />
        ))}
      </g>
    </g>
  );
}

/** Wide hero scene: stand, crowd, floodlights, striped pitch and a rolling ball. */
export function HeroScene() {
  const crowd: { x: number; y: number; c: string; d: number }[] = [];
  const cols = [RED, MUSTARD, CREAM, NAVY, "#f26b7a"];
  for (let r = 0; r < 3; r++)
    for (let i = 0; i < 34; i++)
      crowd.push({ x: 8 + i * 11 + (r % 2) * 5, y: 66 + r * 9, c: cols[(i * 3 + r * 2) % cols.length] as string, d: (i * 37 + r * 91) % 900 });
  return (
    <svg viewBox="0 0 390 150" className="block w-full" role="img" aria-label="Floodlit stadium with a football on the pitch">
      <rect width="390" height="150" fill="none" />
      <path d="M0 62 L40 52 H350 L390 62 V102 H0 Z" fill={NAVY} stroke={CREAM} strokeWidth="1.2" strokeOpacity=".5" />
      <path d="M40 52 H350 L360 58 H30 Z" fill="#163a66" />
      {crowd.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r="3.1" fill={p.c} className="fan" style={{ animationDelay: `${p.d}ms` }} />
      ))}
      <rect x="0" y="100" width="390" height="5" fill={INK} />
      <g>
        {Array.from({ length: 8 }, (_, i) => (
          <rect key={i} x={i * 56} y="105" width="28" height="45" fill={GREEN} />
        ))}
        {Array.from({ length: 8 }, (_, i) => (
          <rect key={i} x={i * 56 + 28} y="105" width="28" height="45" fill="#17653a" />
        ))}
      </g>
      <path d="M0 126 H390" stroke={CREAM} strokeWidth="2" strokeOpacity=".7" />
      <circle cx="195" cy="126" r="16" fill="none" stroke={CREAM} strokeWidth="2" strokeOpacity=".7" />
      <Floodlight x={26} y={6} h={46} delay={200} />
      <Floodlight x={364} y={6} h={46} delay={500} />
      <Floodlight x={118} y={14} h={38} delay={800} />
      <Floodlight x={272} y={14} h={38} delay={1100} />
      <g className="hero-ball">
        <ellipse cx="0" cy="22" rx="14" ry="3" fill={INK} opacity=".35" />
        <g className="hero-ball-spin"><Ball size={30} /></g>
      </g>
    </svg>
  );
}

/** Two overlapping sealed-card tickets with a price stamp. */
export function TicketsArt() {
  return (
    <svg viewBox="0 0 120 100" className="h-full w-full" aria-hidden>
      <g transform="rotate(-9 40 50)">
        <path d="M14 18 H62 V42 a5 5 0 0 0 0 10 V84 H14 V52 a5 5 0 0 0 0 -10 Z" fill={CREAM} stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
        <rect x="20" y="24" width="36" height="9" fill={NAVY} />
        <rect x="20" y="60" width="26" height="4" fill={INK} opacity=".25" />
        <rect x="20" y="68" width="32" height="4" fill={INK} opacity=".25" />
      </g>
      <g transform="rotate(7 80 52)">
        <path d="M56 12 H104 V36 a5 5 0 0 0 0 10 V86 H56 V46 a5 5 0 0 0 0 -10 Z" fill={MUSTARD} stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
        <rect x="62" y="18" width="36" height="9" fill={RED} />
        <text x="80" y="62" textAnchor="middle" fontFamily="'Barlow Condensed',sans-serif" fontWeight="800" fontSize="30" fill={INK}>?</text>
        <line x1="56" y1="70" x2="104" y2="70" stroke={INK} strokeWidth="1.6" strokeDasharray="3 3" />
        <text x="80" y="82" textAnchor="middle" fontFamily="'Barlow Condensed',sans-serif" fontWeight="800" fontSize="11" fill={INK}>£12.5m</text>
      </g>
    </svg>
  );
}

export function TrophyArt() {
  return (
    <svg viewBox="0 0 120 100" className="h-full w-full" aria-hidden>
      <path d="M38 22 C18 22 16 52 40 56" fill="none" stroke={INK} strokeWidth="2.4" />
      <path d="M82 22 C102 22 104 52 80 56" fill="none" stroke={INK} strokeWidth="2.4" />
      <path d="M36 14 H84 V36 C84 54 72 62 60 62 C48 62 36 54 36 36 Z" fill={MUSTARD} stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M70 16 H84 V36 C84 54 72 62 60 62 C68 54 70 44 70 16 Z" fill="#c99200" />
      <polygon points={star(60, 36, 11)} fill={RED} stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />
      <rect x="54" y="62" width="12" height="14" fill={MUSTARD} stroke={INK} strokeWidth="2.4" />
      <path d="M40 76 H80 L84 90 H36 Z" fill={NAVY} stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
      <rect x="48" y="80" width="24" height="5" fill={CREAM} />
      <g transform="translate(92 70)"><Ball size={20} /></g>
    </svg>
  );
}

export function BoardArt() {
  return (
    <svg viewBox="0 0 120 100" className="h-full w-full" aria-hidden>
      <rect x="12" y="10" width="96" height="80" rx="5" fill={GREEN} stroke={INK} strokeWidth="2.4" />
      <rect x="40" y="6" width="40" height="9" rx="3" fill={MUSTARD} stroke={INK} strokeWidth="2" />
      <g fill="none" stroke={CREAM} strokeWidth="1.8" opacity=".9">
        <rect x="20" y="20" width="80" height="62" />
        <line x1="60" y1="20" x2="60" y2="82" />
        <circle cx="60" cy="51" r="9" />
        <rect x="20" y="36" width="12" height="30" />
        <rect x="88" y="36" width="12" height="30" />
      </g>
      <g stroke={CREAM} strokeWidth="3" strokeLinecap="round">
        <line x1="34" y1="30" x2="42" y2="38" /><line x1="42" y1="30" x2="34" y2="38" />
        <line x1="70" y1="60" x2="78" y2="68" /><line x1="78" y1="60" x2="70" y2="68" />
      </g>
      <circle cx="50" cy="62" r="4.5" fill="none" stroke={MUSTARD} strokeWidth="3" />
      <circle cx="84" cy="34" r="4.5" fill="none" stroke={MUSTARD} strokeWidth="3" />
      <path d="M52 58 C60 44 72 40 80 38" fill="none" stroke={RED} strokeWidth="3" strokeDasharray="5 4" strokeLinecap="round" />
      <polygon points="82,35 74,35 78,43" fill={RED} transform="rotate(-20 80 38)" />
    </svg>
  );
}

export function MedalArt() {
  return (
    <svg viewBox="0 0 120 100" className="h-full w-full" aria-hidden>
      <polygon points="38,6 60,6 70,46 54,46" fill={RED} stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
      <polygon points="60,6 82,6 66,46 50,46" fill={NAVY} stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
      <circle cx="60" cy="64" r="28" fill={MUSTARD} stroke={INK} strokeWidth="2.6" />
      <circle cx="60" cy="64" r="21" fill="none" stroke={INK} strokeWidth="1.6" strokeDasharray="2 3" />
      <polygon points="60,48 65,59 77,60 68,68 71,80 60,74 49,80 52,68 43,60 55,59" fill={RED} stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
      <g transform="translate(8 66)"><Ball size={22} /></g>
    </svg>
  );
}

export function BootArt(props: { className?: string }) {
  return (
    <svg viewBox="0 0 64 40" className={props.className} aria-hidden>
      <path d="M4 8 H18 C19 18 26 20 34 22 L52 26 C60 28 62 32 62 34 V36 H4 Z" fill={RED} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <rect x="4" y="32" width="58" height="5" fill={INK} />
      {[10, 22, 40, 54].map((x) => <rect key={x} x={x} y="37" width="4" height="3" fill={INK} />)}
      <g stroke={CREAM} strokeWidth="1.6" strokeLinecap="round"><line x1="22" y1="22" x2="27" y2="19" /><line x1="28" y1="24" x2="33" y2="21" /><line x1="34" y1="26" x2="39" y2="23" /></g>
    </svg>
  );
}

/** Tiny formation diagram for the setup stepper. */
export function FormationDiagram(props: { n: 7 | 11; active?: boolean }) {
  const rows = props.n === 7 ? [1, 2, 2, 2] : [1, 4, 4, 2];
  const cols = [MUSTARD, NAVY, GREEN, RED];
  return (
    <svg viewBox="0 0 60 76" width="48" height="60" aria-hidden className="shrink-0">
      <rect x="1.5" y="1.5" width="57" height="73" rx="3" fill={props.active ? GREEN : "#cfd8c4"} stroke={INK} strokeWidth="2" />
      <g fill="none" stroke={CREAM} strokeWidth="1.2" opacity=".85">
        <line x1="1.5" y1="38" x2="58.5" y2="38" /><circle cx="30" cy="38" r="7" />
        <rect x="16" y="1.5" width="28" height="10" /><rect x="16" y="64" width="28" height="10" />
      </g>
      {rows.map((count, r) => {
        const y = 68 - r * (props.n === 7 ? 18 : 17);
        return Array.from({ length: count }, (_, i) => (
          <circle key={`${r}-${i}`} cx={((i + 1) * 60) / (count + 1)} cy={y} r="4.2" fill={cols[r]} stroke={INK} strokeWidth="1.4" />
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
