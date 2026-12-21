// Flat mystery-card art for Who Am I? No photos: a silhouette on a programme card.
const INK = "#1a1d21", CREAM = "#fffdf4", NAVY = "#1d4e89", MUSTARD = "#f2b705", RED = "#c8102e";

export function MysteryArt() {
  return (
    <svg viewBox="0 0 120 100" className="h-full w-full" aria-hidden>
      <rect x="22" y="8" width="76" height="86" rx="6" fill={CREAM} stroke={INK} strokeWidth="2.4" />
      <rect x="22" y="8" width="76" height="14" fill={NAVY} stroke={INK} strokeWidth="2.4" />
      <circle cx="60" cy="44" r="14" fill={INK} />
      <path d="M32 92 C32 66 46 58 60 58 C74 58 88 66 88 92 Z" fill={INK} />
      <text x="60" y="52" textAnchor="middle" fontFamily="'Barlow Condensed',sans-serif" fontWeight="800" fontSize="26" fill={MUSTARD}>?</text>
      <rect x="30" y="80" width="22" height="4" fill={RED} />
    </svg>
  );
}
