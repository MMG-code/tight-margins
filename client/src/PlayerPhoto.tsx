// A player's photo when we have one, the generic silhouette when we do not.
// The photo list (Premier League, 1992/93 onwards) is a separate chunk that loads on first use,
// and each photo file is fetched only when its card is on screen. A missing file falls back to the
// silhouette, so a half-uploaded pack never shows a broken image.
import { memo, useEffect, useState } from "react";
import { Silhouette } from "./Silhouette";

type Pose = "G" | "D" | "M" | "F";
interface Entry { name: string; file: string; licence: string; author: string; source_url: string }
type Index = Record<string, Entry>;

let index: Index | null = null;
let loading: Promise<Index> | null = null;
function load(): Promise<Index> {
  if (index) return Promise.resolve(index);
  loading ??= import("./data/pl-player-imagery.json")
    .then((m) => { index = (m.default as unknown as { players: Index }).players; return index; })
    .catch(() => { index = {}; return index; });
  return loading;
}

/** Same folding as scripts/fetch_pl_player_imagery.py: accents off, lower case, dashes. */
export function playerSlug(name: string): string {
  return name.normalize("NFKD").replace(/[^\x00-\x7f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
export function photoFor(name: string): { src: string; credit: string } | null {
  const e = index?.[playerSlug(name)];
  if (!e) return null;
  const base = import.meta.env?.BASE_URL ?? "./";
  return { src: `${base}${e.file}`, credit: `Photo: ${e.author.replace(/<[^>]*>/g, "").slice(0, 60)}, ${e.licence}, via Wikimedia Commons` };
}

export const PlayerPhoto = memo(function PlayerPhoto(props: { name: string; pos: Pose; club?: string; size?: number }) {
  const [ready, setReady] = useState(index !== null);
  const [broken, setBroken] = useState<string | null>(null);
  useEffect(() => { if (!ready) { let live = true; load().then(() => { if (live) setReady(true); }); return () => { live = false; }; } }, [ready]);
  const photo = ready ? photoFor(props.name) : null;
  if (photo && broken !== photo.src) {
    return <img className="mx-photo" src={photo.src} alt="" title={photo.credit} loading="lazy" decoding="async" draggable={false}
      onError={() => setBroken(photo.src)} />;
  }
  return <Silhouette pos={props.pos} club={props.club} size={props.size} />;
});
