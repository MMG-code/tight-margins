// A generic player silhouette in flat shapes. It is nobody in particular, so it
// is safe to use without any likeness licence. The pose follows the position,
// the colour follows the club, so a pack of cards reads like a team sheet.
import { memo } from "react";
import { clubStyle } from "./Badge";

type Pose = "G" | "D" | "M" | "F";

// Each figure is drawn on a 60 x 100 box: a head, a body and four thick rounded limbs.
const FIGURES: Record<Pose, { head: [number, number]; body: string; limbs: string[] }> = {
  // Goalkeeper: arms wide, knees bent.
  G: { head: [30, 14], body: "M22 26 L38 26 L40 56 L20 56 Z", limbs: ["M22 30 L6 22", "M38 30 L54 22", "M24 56 L18 80 L16 94", "M36 56 L42 80 L44 94"] },
  // Defender: side-on, braced for the tackle.
  D: { head: [32, 14], body: "M24 26 L40 26 L38 56 L22 56 Z", limbs: ["M24 31 L12 44", "M40 31 L52 40", "M26 56 L16 78 L10 94", "M36 56 L44 76 L52 94"] },
  // Midfielder: running, head up.
  M: { head: [34, 13], body: "M26 25 L42 27 L38 56 L22 55 Z", limbs: ["M26 30 L12 40 L10 52", "M42 31 L52 22", "M25 55 L14 76 L8 90", "M36 56 L48 72 L56 92"] },
  // Forward: mid-strike, one leg swung through.
  F: { head: [30, 13], body: "M22 25 L38 25 L40 54 L24 56 Z", limbs: ["M22 30 L8 36", "M38 30 L52 24", "M26 56 L22 78 L24 94", "M36 56 L50 66 L58 62"] },
};

// Pale kits (white, cream) would vanish on a light card, so fall back to the second colour, then to ink.
function lum(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0.5;
  const n = parseInt(m[1]!, 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
}
function tint(club?: string): string {
  if (!club) return "currentColor";
  const s = clubStyle(club);
  if (lum(s.primary) < 0.82) return s.primary;
  if (lum(s.secondary) < 0.82) return s.secondary;
  return "#1a1d21";
}

export const Silhouette = memo(function Silhouette(props: { pos: Pose; club?: string; size?: number; className?: string }) {
  const fig = FIGURES[props.pos] ?? FIGURES.M;
  const col = tint(props.club);
  const w = props.size ?? 56;
  return (
    <svg className={`mx-sil ${props.className ?? ""}`} width={w} height={w * (100 / 60)} viewBox="0 0 60 100" aria-hidden="true" focusable="false">
      <g fill={col} stroke={col} strokeLinecap="round" strokeLinejoin="round">
        <circle cx={fig.head[0]} cy={fig.head[1]} r="8" stroke="none" />
        <path d={fig.body} stroke="none" />
        {fig.limbs.map((d, i) => <path key={i} d={d} fill="none" strokeWidth="7" />)}
      </g>
    </svg>
  );
});
