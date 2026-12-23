// A simple gallery of the player face photos, so they can be checked on the site.
import { useEffect, useMemo, useState } from "react";
import { playerSlug } from "./PlayerPhoto";

interface Entry {
  name: string;
  file: string;
  league?: string;
  season?: number;
  licence?: string;
  author?: string | null;
}

export function PlayerFaces(props: { onBack: () => void }) {
  const [players, setPlayers] = useState<Entry[] | null>(null);
  const [q, setQ] = useState("");
  useEffect(() => {
    let live = true;
    const base = import.meta.env.BASE_URL ?? "./";
    Promise.all([
      import("./data/pl-player-imagery.json").catch(() => null),
      fetch(`${base}art/players/player-imagery.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([pl, all]) => {
      if (!live) return;
      const merged = new Map<string, Entry>();
      const plPlayers = (pl?.default as unknown as { players?: Record<string, Entry> } | null)?.players ?? {};
      const allPlayers = (all as { players?: Record<string, Entry> } | null)?.players ?? {};
      for (const [slug, entry] of Object.entries(plPlayers)) merged.set(slug, { ...entry, league: entry.league ?? "PL" });
      for (const [slug, entry] of Object.entries(allPlayers)) merged.set(slug, entry);
      setPlayers([...merged.values()].sort((a, b) => a.name.localeCompare(b.name)));
    });
    return () => { live = false; };
  }, []);

  const shown = useMemo(() => {
    if (!players) return [];
    const needle = q.trim().toLowerCase();
    if (!needle) return players;
    return players.filter((p) => p.name.toLowerCase().includes(needle) || playerSlug(p.name).includes(needle));
  }, [players, q]);

  const base = import.meta.env.BASE_URL ?? "./";
  return (
    <div className="pt-6">
      <button type="button" onClick={props.onBack} className="btn-hard btn-ghost px-3 py-1.5">← Back</button>
      <h1 className="headline mt-4 text-5xl font-bold">Player faces</h1>
      <p className="mt-2 max-w-2xl text-sm text-[var(--dim)]">
        Small face pictures from Wikimedia Commons. {players ? `${players.length.toLocaleString("en-GB")} photos` : "Loading photos…"}.
        Players with no free photo keep the silhouette in the game.
      </p>
      <label className="mt-3 block">
        <span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>Search player faces</span>
        <input
          className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search a player"
        />
      </label>
      <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-4">
        {shown.map((p) => (
          <figure key={p.file} className="m-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2 text-center">
            <img
              src={`${base}${p.file}`}
              alt={p.name}
              width={72}
              height={72}
              loading="lazy"
              decoding="async"
              className="mx-auto h-[72px] w-[72px] rounded-full object-cover object-[50%_12%]"
            />
            <figcaption className="mt-2 text-xs font-bold leading-tight">{p.name}</figcaption>
            <p className="mt-1 text-[10px] leading-tight text-[var(--dim)]">{p.league ?? "PL"}{p.licence ? ` · ${p.licence}` : ""}</p>
          </figure>
        ))}
      </div>
    </div>
  );
}
