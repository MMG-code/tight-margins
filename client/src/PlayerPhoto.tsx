// A player's photo when we have one, the generic silhouette when we do not.
// The photo list loads on first use, and each photo file is fetched only when
// its face is on screen. A missing file falls back to the silhouette.
import { memo, useEffect, useState } from "react";
import { Silhouette } from "./Silhouette";

type Pose = "G" | "D" | "M" | "F";
type PhotoVariant = "card" | "portrait" | "avatar";
/** `ids` is set when several players share a name: the photo belongs to those game ids only. */
interface Entry { name: string; file: string; ids?: string[]; licence?: string; author?: string | null; source_url?: string | null }
type Index = Record<string, Entry>;

let index: Index | null = null;
let byName: Record<string, Entry[]> | null = null;
let loading: Promise<Index> | null = null;

export function remember(players: Index) {
  index = players;
  byName = {};
  for (const entry of Object.values(players)) {
    if (entry?.name) (byName[playerSlug(entry.name)] ??= []).push(entry);
  }
}

function load(): Promise<Index> {
  if (index) return Promise.resolve(index);
  const base = import.meta.env?.BASE_URL ?? "./";
  loading ??= Promise.all([
    import("./data/pl-player-imagery.json").catch(() => null),
    fetch(`${base}art/players/player-imagery.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
  ]).then(([pl, all]) => {
    const merged: Index = {};
    const plPlayers = (pl?.default as unknown as { players?: Index } | null)?.players;
    const allPlayers = (all as { players?: Index } | null)?.players;
    if (plPlayers) Object.assign(merged, plPlayers);
    if (allPlayers) Object.assign(merged, allPlayers);
    remember(merged);
    return merged;
  }).catch(() => { remember({}); return index as Index; });
  return loading;
}

/** Accents off, a few letters that NFKD leaves intact folded, lower case, dashes. */
export function playerSlug(name: string): string {
  const folded = name
    .replace(/[ðÐ]/g, "d").replace(/[þÞ]/g, "th").replace(/[łŁ]/g, "l")
    .replace(/[øØ]/g, "o").replace(/ß/g, "ss").replace(/æ/g, "ae").replace(/œ/g, "oe");
  return folded.normalize("NFKD").replace(/[^\x00-\x7f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
/** The photo for a player. Pass the game id where there is one, so two players with one name never swap faces. */
export function photoFor(name: string, id?: string): { src: string; credit: string } | null {
  const key = playerSlug(name);
  const same = [index?.[key], ...(byName?.[key] ?? [])].filter((x): x is Entry => !!x);
  const e = same.find((x) => (x.ids ? id !== undefined && x.ids.includes(id) : true));
  if (!e) return null;
  const base = import.meta.env?.BASE_URL ?? "./";
  const author = (e.author ?? "Wikimedia Commons").replace(/<[^>]*>/g, "").slice(0, 60);
  const licence = e.licence ?? "see credits";
  return { src: `${base}${e.file}`, credit: `Photo: ${author}, ${licence}, via Wikimedia Commons` };
}

export const PlayerPhoto = memo(function PlayerPhoto(props: {
  name: string; id?: string; pos: Pose; club?: string; size?: number; variant?: PhotoVariant;
}) {
  const variant = props.variant ?? "card";
  const [ready, setReady] = useState(index !== null);
  const [broken, setBroken] = useState<string | null>(null);
  useEffect(() => { if (!ready) { let live = true; load().then(() => { if (live) setReady(true); }); return () => { live = false; }; } }, [ready]);
  const photo = ready ? photoFor(props.name, props.id) : null;
  if (photo && broken !== photo.src) {
    return <img className={`mx-photo mx-photo-${variant}`} src={photo.src} alt="" title={photo.credit} loading="lazy" decoding="async" draggable={false}
      width={props.size} height={props.size}
      onError={() => setBroken(photo.src)} />;
  }
  if (variant === "card") return <Silhouette pos={props.pos} club={props.club} size={props.size} />;
  return <span className={`mx-photo-fallback mx-photo-${variant}`} aria-hidden><Silhouette pos={props.pos} club={props.club} size={props.size ?? (variant === "avatar" ? 28 : 56)} /></span>;
});
