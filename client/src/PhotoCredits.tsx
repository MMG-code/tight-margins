// Photo credits: author, licence and source for every player face photo.
// The imagery lists load only when this screen opens, and the list is
// windowed so a phone never mounts thousands of rows at once.
import { useEffect, useMemo, useState } from "react";
import "./photocredits.css";

interface RawEntry {
  name?: string;
  file?: string;
  league?: string;
  licence?: string | null;
  licence_url?: string | null;
  author?: string | null;
  source_url?: string | null;
  source_page?: string | null;
}

export interface CreditRow {
  slug: string;
  name: string;
  author: string | null;
  licence: string | null;
  licenceUrl: string | null;
  sourceUrl: string | null;
  complete: boolean;
}

const PAGE_SIZE = 40;

function clean(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
  return text || null;
}

function toRow(slug: string, entry: RawEntry): CreditRow | null {
  const name = clean(entry.name);
  if (!name) return null;
  const author = clean(entry.author);
  const licence = clean(entry.licence);
  const licenceUrl = clean(entry.licence_url);
  const sourceUrl = clean(entry.source_url) ?? clean(entry.source_page);
  return {
    slug,
    name,
    author,
    licence,
    licenceUrl,
    sourceUrl,
    complete: Boolean(author && licence),
  };
}

async function loadCredits(): Promise<CreditRow[]> {
  const base = import.meta.env.BASE_URL ?? "./";
  const [pl, all] = await Promise.all([
    import("./data/pl-player-imagery.json").catch(() => null),
    fetch(`${base}art/players/player-imagery.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
  ]);
  const merged = new Map<string, RawEntry>();
  const plPlayers = (pl?.default as unknown as { players?: Record<string, RawEntry> } | null)?.players ?? {};
  const allPlayers = (all as { players?: Record<string, RawEntry> } | null)?.players ?? {};
  for (const [slug, entry] of Object.entries(plPlayers)) merged.set(slug, entry);
  for (const [slug, entry] of Object.entries(allPlayers)) merged.set(slug, entry);
  const rows: CreditRow[] = [];
  for (const [slug, entry] of merged) {
    const row = toRow(slug, entry);
    if (row) rows.push(row);
  }
  rows.sort((a, b) => a.name.localeCompare(b.name, "en"));
  return rows;
}

function CreditItem({ row }: { row: CreditRow }) {
  if (!row.complete) {
    return (
      <article className="pc-row pc-gap">
        <h3 className="pc-name">{row.name}</h3>
        <p className="pc-source-line">
          source:{" "}
          {row.sourceUrl ? (
            <a href={row.sourceUrl} target="_blank" rel="noreferrer">{row.sourceUrl}</a>
          ) : (
            "file page missing"
          )}
        </p>
      </article>
    );
  }
  return (
    <article className="pc-row">
      <h3 className="pc-name">{row.name}</h3>
      <p className="pc-meta">
        <span className="pc-author">{row.author}</span>
        <span aria-hidden> · </span>
        {row.licenceUrl ? (
          <a href={row.licenceUrl} target="_blank" rel="noreferrer">{row.licence}</a>
        ) : (
          <span>{row.licence}</span>
        )}
      </p>
      <p className="pc-source-line">
        {row.sourceUrl ? (
          <a href={row.sourceUrl} target="_blank" rel="noreferrer">Source file</a>
        ) : (
          "Source file missing"
        )}
      </p>
    </article>
  );
}

function PagedList({ rows }: { rows: CreditRow[] }) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, pages - 1);
  const start = safePage * PAGE_SIZE;
  const slice = rows.slice(start, start + PAGE_SIZE);

  useEffect(() => { setPage(0); }, [rows]);

  const pager = pages > 1 ? (
    <div className="pc-pager">
      <button type="button" className="btn-hard btn-ghost px-3 py-2" disabled={safePage === 0} onClick={() => { setPage(safePage - 1); window.scrollTo({ top: 0 }); }}>
        Previous
      </button>
      <span className="pc-pager-status">
        {start + 1}–{Math.min(start + PAGE_SIZE, rows.length)} of {rows.length.toLocaleString("en-GB")}
      </span>
      <button type="button" className="btn-hard btn-ghost px-3 py-2" disabled={safePage >= pages - 1} onClick={() => { setPage(safePage + 1); window.scrollTo({ top: 0 }); }}>
        Next
      </button>
    </div>
  ) : null;

  return (
    <div className="pc-list-wrap">
      {pager}
      <div className="pc-list" role="list" aria-label="Photo credits">
        {slice.map((row) => (
          <div key={row.slug} role="listitem">
            <CreditItem row={row} />
          </div>
        ))}
      </div>
      {pager}
    </div>
  );
}

export function PhotoCredits(props: { onBack: () => void }) {
  const [rows, setRows] = useState<CreditRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState("");

  useEffect(() => {
    let live = true;
    loadCredits().then((list) => {
      if (!live) return;
      if (!list.length) setFailed(true);
      setRows(list);
    }).catch(() => {
      if (live) { setFailed(true); setRows([]); }
    });
    return () => { live = false; };
  }, []);

  const filtered = useMemo(() => {
    if (!rows) return { complete: [] as CreditRow[], gaps: [] as CreditRow[] };
    const needle = q.trim().toLowerCase();
    const match = (row: CreditRow) => !needle || row.name.toLowerCase().includes(needle);
    return {
      complete: rows.filter((row) => row.complete && match(row)),
      gaps: rows.filter((row) => !row.complete && match(row)),
    };
  }, [rows, q]);

  const gapCount = rows?.filter((row) => !row.complete).length ?? 0;

  return (
    <div className="pc-screen">
      <button type="button" onClick={props.onBack} className="btn-hard btn-ghost px-3 py-1.5">
        ← Back
      </button>
      <h1 className="headline mt-4 text-5xl font-bold">Photo credits</h1>
      <p className="mt-2 max-w-2xl text-sm text-[var(--dim)]">
        Player face photos come from Wikimedia Commons and related free sources.
        Each credited photo lists the player, author, licence and original file.
        {rows ? ` ${rows.length.toLocaleString("en-GB")} photos.` : " Loading credits…"}
        {rows && gapCount ? ` ${gapCount.toLocaleString("en-GB")} photos have no author on file and are listed by source.` : ""}
      </p>
      <label className="pc-search">
        <span className="sr-only">Search photo credits by player name</span>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search a player"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
        />
      </label>
      {failed && (
        <p className="pc-status" role="alert">Could not load the photo credits. Check your connection and try again.</p>
      )}
      {!rows && !failed && <p className="pc-status" role="status">Opening the credits list…</p>}
      {rows && !filtered.complete.length && !filtered.gaps.length && (
        <p className="pc-status" role="status">No player matches that search.</p>
      )}
      {filtered.complete.length > 0 && <PagedList rows={filtered.complete} />}
      {filtered.gaps.length > 0 && (
        <section className="pc-gaps" aria-label="Photos with incomplete credit">
          <h2 className="headline pc-gaps-h">Incomplete credit</h2>
          <p className="pc-gaps-note">
            These photos have no author on file. Each line points at the original file page.
          </p>
          {filtered.gaps.map((row) => (
            <CreditItem key={row.slug} row={row} />
          ))}
        </section>
      )}
    </div>
  );
}
