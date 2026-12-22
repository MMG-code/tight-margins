// Save layer. Same eight calls the hosted version had, stored in this
// browser (IndexedDB) so the game needs no server and works on GitHub Pages.
// Saves live on the player's own device.
//
// Robustness (save phase 2): storage failure must never be silent.
// - A probe verifies IndexedDB actually persists (some private modes open
//   the DB but throw or evaporate on write). Failure -> memory-only mode,
//   surfaced via getSaveHealth()/subscribeSaveHealth() so the UI can warn
//   and prompt an export instead of pretending autosave worked.
// - A failed write mid-session falls back to a memory overlay (merged over
//   IndexedDB reads) and flips health to "degraded"; the next successful
//   write flushes the overlay back to disk.
// - Every state is wrapped in a versioned, checksummed envelope. Legacy
//   raw-JSON saves still load (migration guard); a save from a newer
//   envelope version is refused with a clear error, never mangled.
// - Each overwrite keeps the previous state as a backup slot. A corrupt
//   primary (checksum mismatch) recovers from it; if both are corrupt the
//   row is quarantined — kept for export, never silently deleted.

export interface MatchSummary {
  id: number;
  status: "playing" | "finished";
  player1: string;
  player2: string;
  spanStart: number;
  mode: string | null;
  leagues: string | null;
  teamSize: number | null;
  winner: string | null;
  score1: number | null;
  score2: number | null;
  updatedAt: string;
}

export interface CareerSummary {
  id: number;
  managerName: string;
  club: string;
  season: number;
  updatedAt: string;
}

type MatchRow = MatchSummary & { state: string; prevState?: string };
type CareerRow = CareerSummary & { state: string; prevState?: string };
type StoreName = "matches" | "careers";

// ---------------------------------------------------------- save health

export type StorageMode = "checking" | "persistent" | "memory-only" | "degraded";

export interface SaveHealth {
  mode: StorageMode;
  /** Player-readable reason when mode is not persistent. */
  reason: string | null;
  /** ISO time of the last write that reached durable storage. */
  lastDurableWriteAt: string | null;
  /** Writes currently held only in memory (lost on tab close). */
  unsavedWrites: number;
  /** Corrupt primaries recovered from the backup slot this session. */
  recovered: number;
  /** Rows found unreadable (kept, not deleted) this session. */
  quarantined: number;
  /** navigator.storage.persisted(), when the browser reports it. */
  persisted: boolean | null;
}

const health: SaveHealth = {
  mode: "checking", reason: null, lastDurableWriteAt: null,
  unsavedWrites: 0, recovered: 0, quarantined: 0, persisted: null,
};
const healthListeners = new Set<(h: SaveHealth) => void>();

export function getSaveHealth(): SaveHealth { return { ...health }; }

export function subscribeSaveHealth(fn: (h: SaveHealth) => void): () => void {
  healthListeners.add(fn);
  return () => { healthListeners.delete(fn); };
}

function setHealth(patch: Partial<SaveHealth>): void {
  Object.assign(health, patch);
  const snapshot = getSaveHealth();
  for (const fn of healthListeners) { try { fn(snapshot); } catch { /* listener bug must not break saves */ } }
}

const PRIVATE_MODE_REASON =
  "This browser is blocking save storage (private/incognito mode or site data is off), so saves only last until this tab closes. Export a backup to keep them.";

// ---------------------------------------------------------- envelope

/** Current envelope version. Bump only with a migration in unwrapState. */
export const SAVE_ENVELOPE_VERSION = 1;

function checksum(text: string): string {
  // FNV-1a 32-bit: corruption detector, not a security hash.
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

export function wrapState(kind: StoreName, state: string): string {
  let data: unknown;
  try { data = JSON.parse(state); } catch { data = undefined; }
  if (data === undefined || typeof data !== "object" || data === null)
    return JSON.stringify({ tmSave: SAVE_ENVELOPE_VERSION, kind, at: new Date().toISOString(), sum: checksum(state), raw: state });
  return JSON.stringify({ tmSave: SAVE_ENVELOPE_VERSION, kind, at: new Date().toISOString(), sum: checksum(JSON.stringify(data)), data });
}

export type UnwrapResult =
  | { ok: true; state: string; legacy: boolean }
  | { ok: false; error: "corrupt" | "future-version" | "empty" };

export function unwrapState(stored: string | null | undefined): UnwrapResult {
  if (!stored) return { ok: false, error: "empty" };
  let parsed: unknown;
  try { parsed = JSON.parse(stored); } catch { return { ok: false, error: "corrupt" }; }
  if (!parsed || typeof parsed !== "object") return { ok: false, error: "corrupt" };
  const env = parsed as { tmSave?: unknown; sum?: unknown; data?: unknown; raw?: unknown };
  if (typeof env.tmSave !== "number") return { ok: true, state: stored, legacy: true }; // pre-envelope save
  if (env.tmSave > SAVE_ENVELOPE_VERSION) return { ok: false, error: "future-version" };
  if (typeof env.raw === "string")
    return checksum(env.raw) === env.sum ? { ok: true, state: env.raw, legacy: false } : { ok: false, error: "corrupt" };
  if (env.data && typeof env.data === "object") {
    const state = JSON.stringify(env.data);
    return checksum(state) === env.sum ? { ok: true, state, legacy: false } : { ok: false, error: "corrupt" };
  }
  return { ok: false, error: "corrupt" };
}

// ---------------------------------------------------------- storage

const DB_NAME = "tight-margins";
const DB_VERSION = 2; // v2 adds the "meta" store used by the storage probe
/** Memory overlay: sole store in memory-only mode; write-failure spill otherwise. */
const memory: Record<StoreName, Map<number, unknown>> = { matches: new Map(), careers: new Map() };
/** Ids deleted while IndexedDB was unreachable; hidden from reads until flushed. */
const tombstones: Record<StoreName, Set<number>> = { matches: new Set(), careers: new Set() };
let dbPromise: Promise<IDBDatabase | null> | null = null;
let memorySeq = 0;
let probePromise: Promise<SaveHealth> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") { resolve(null); return; }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        // Guarded creates: v1 databases already have matches/careers.
        if (!db.objectStoreNames.contains("matches"))
          db.createObjectStore("matches", { keyPath: "id", autoIncrement: true });
        if (!db.objectStoreNames.contains("careers"))
          db.createObjectStore("careers", { keyPath: "id", autoIncrement: true });
        if (!db.objectStoreNames.contains("meta"))
          db.createObjectStore("meta", { keyPath: "key" });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function wrap<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("storage error"));
  });
}

/**
 * Verify storage really persists: write a sentinel, read it back, remove it.
 * Opening IndexedDB is not proof — some private modes open fine, then throw
 * on write or drop everything. Safe to call repeatedly; runs once.
 */
export function probeStorage(): Promise<SaveHealth> {
  if (probePromise) return probePromise;
  probePromise = (async () => {
    try {
      const persisted = typeof navigator !== "undefined"
        ? await navigator.storage?.persisted?.().catch(() => null) ?? null
        : null;
      if (persisted !== null) setHealth({ persisted });
    } catch { /* reporting only */ }
    const db = await openDb();
    if (!db) {
      setHealth({ mode: "memory-only", reason: PRIVATE_MODE_REASON });
      return getSaveHealth();
    }
    try {
      const sentinel = `probe-${Date.now()}`;
      await wrap(db.transaction("meta", "readwrite").objectStore("meta").put({ key: "probe", value: sentinel }));
      const back = await wrap(db.transaction("meta").objectStore("meta").get("probe")) as { value?: string } | undefined;
      await wrap(db.transaction("meta", "readwrite").objectStore("meta").delete("probe"));
      if (back?.value !== sentinel) throw new Error("probe read-back mismatch");
      if (health.mode === "checking") setHealth({ mode: "persistent", reason: null });
    } catch {
      setHealth({ mode: "memory-only", reason: PRIVATE_MODE_REASON });
    }
    return getSaveHealth();
  })();
  return probePromise;
}

function markDegraded(why: string): void {
  if (health.mode === "memory-only") return;
  setHealth({
    mode: "degraded",
    reason: `Saving to this device just failed (${why}). Your game is kept in memory for now — export a backup before closing this tab.`,
  });
}

function recountUnsaved(): void {
  const n = memory.matches.size + memory.careers.size;
  // In memory-only mode every overlay row is unsaved; in persistent mode the
  // overlay only holds spill from failed writes, which is also unsaved.
  if (n !== health.unsavedWrites) setHealth({ unsavedWrites: n });
}

async function all<T extends { id: number }>(store: StoreName): Promise<T[]> {
  const db = await openDb();
  const merged = new Map<number, T>();
  if (db) {
    try {
      for (const row of await wrap(db.transaction(store).objectStore(store).getAll()) as T[])
        if (!tombstones[store].has(row.id)) merged.set(row.id, row);
    } catch {
      markDegraded("could not read saved games");
    }
  }
  for (const [id, row] of memory[store]) if (!tombstones[store].has(id)) merged.set(id, row as T);
  return [...merged.values()];
}

async function get<T extends { id: number }>(store: StoreName, id: number): Promise<T | undefined> {
  if (tombstones[store].has(id)) return undefined;
  const overlay = memory[store].get(id) as T | undefined;
  if (overlay) return overlay;
  const db = await openDb();
  if (!db) return undefined;
  try {
    return await wrap(db.transaction(store).objectStore(store).get(id)) as T | undefined;
  } catch {
    markDegraded("could not read a saved game");
    return undefined;
  }
}

/**
 * Write via `writer`, spilling to the memory overlay on failure so the
 * session never loses the save and health reports it honestly.
 * Exported for the save-robustness rig (fake writers simulate quota/private
 * failures headlessly).
 */
export async function putWithFallback<T extends { id?: number | null }>(
  store: StoreName,
  row: T,
  writer: ((row: T) => Promise<number>) | null,
): Promise<number> {
  if (writer) {
    try {
      const id = await writer(row);
      memory[store].delete(id); // durable copy wins over any earlier spill
      tombstones[store].delete(id);
      recountUnsaved();
      setHealth({ lastDurableWriteAt: new Date().toISOString() });
      if (health.mode === "checking") setHealth({ mode: "persistent", reason: null });
      return id;
    } catch (err) {
      markDegraded(err instanceof Error && err.name === "QuotaExceededError" ? "storage is full" : "the browser refused the write");
    }
  }
  // Negative ids for memory-held new rows: they can never collide with an
  // IndexedDB auto-increment id when the overlay later flushes to disk.
  const id = row.id ?? --memorySeq;
  memory[store].set(id, { ...row, id });
  tombstones[store].delete(id);
  recountUnsaved();
  return id;
}

/** Push overlay spill + tombstones to IndexedDB once writes work again. */
async function flushOverlay(db: IDBDatabase): Promise<void> {
  for (const store of ["matches", "careers"] as StoreName[]) {
    for (const [id, row] of [...memory[store]]) {
      try {
        await wrap(db.transaction(store, "readwrite").objectStore(store).put(row));
        memory[store].delete(id);
      } catch { return; } // still failing; health already says so
    }
    for (const id of [...tombstones[store]]) {
      try {
        await wrap(db.transaction(store, "readwrite").objectStore(store).delete(id));
        tombstones[store].delete(id);
      } catch { return; }
    }
  }
  recountUnsaved();
  if (health.mode === "degraded" && health.unsavedWrites === 0)
    setHealth({ mode: "persistent", reason: null, lastDurableWriteAt: new Date().toISOString() });
}

async function put<T extends { id?: number | null; state: string; prevState?: string }>(
  store: StoreName, row: T,
): Promise<number> {
  // Keep the previous state as a recovery slot before overwriting.
  if (row.id != null && row.prevState === undefined) {
    const existing = await get<{ id: number; state: string }>(store, row.id);
    if (existing && existing.state !== row.state && unwrapState(existing.state).ok)
      row = { ...row, prevState: existing.state };
  }
  if (health.mode === "checking") void probeStorage();
  const db = await openDb();
  const writer = db
    ? async (r: T) => {
        const clean: Record<string, unknown> = { ...r };
        if (clean.id == null) delete clean.id;
        const key = await wrap(db.transaction(store, "readwrite").objectStore(store).put(clean));
        return key as number;
      }
    : null;
  const id = await putWithFallback(store, row, writer);
  if (db && health.mode === "degraded") void flushOverlay(db);
  return id;
}

async function remove(store: StoreName, id: number): Promise<void> {
  memory[store].delete(id);
  const db = await openDb();
  if (!db) { recountUnsaved(); return; }
  try {
    await wrap(db.transaction(store, "readwrite").objectStore(store).delete(id));
    tombstones[store].delete(id);
  } catch {
    tombstones[store].add(id); // hide it now, retry the delete on next flush
    markDegraded("could not delete a saved game");
  }
  recountUnsaved();
}

const byNewest = <T extends { updatedAt: string }>(rows: T[]) =>
  rows.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));

const summaryOf = <T extends { state: string; prevState?: string }>(row: T) => {
  const { state: _s, prevState: _p, ...summary } = row;
  return summary;
};

/** Read a row's state with corruption recovery. Never throws. */
async function readState(
  store: StoreName, id: number,
): Promise<{ state: string | null; saveError?: "corrupt" | "future-version" }> {
  const row = await get<MatchRow | CareerRow>(store, id);
  if (!row) return { state: null };
  const primary = unwrapState(row.state);
  if (primary.ok) return { state: primary.state };
  if (primary.error === "future-version") {
    setHealth({ reason: "One of your saves was made by a newer version of Tight Margins. Update the game to load it — it has not been touched." });
    return { state: null, saveError: "future-version" };
  }
  const backup = unwrapState(row.prevState);
  if (backup.ok) {
    setHealth({ recovered: health.recovered + 1 });
    // Repair the primary from the backup slot, best effort.
    void put(store, { ...row, state: row.prevState as string, prevState: row.prevState }).catch(() => undefined);
    return { state: backup.state };
  }
  setHealth({ quarantined: health.quarantined + 1 });
  return { state: null, saveError: "corrupt" };
}

export const api = {
  async listMatches(args: { limit?: number } = {}): Promise<{ matches: MatchSummary[] }> {
    const rows = byNewest(await all<MatchRow>("matches")).slice(0, args.limit ?? 50);
    return { matches: rows.map(summaryOf) };
  },

  async getMatch(args: { id: number }): Promise<{ state: string | null; saveError?: "corrupt" | "future-version" }> {
    return readState("matches", args.id);
  },

  async saveMatch(args: {
    id: number | null;
    status: "playing" | "finished";
    player1: string;
    player2: string;
    spanStart: number;
    mode?: string;
    leagues?: string;
    teamSize?: number;
    winner: string | null;
    score1: number | null;
    score2: number | null;
    state: string;
  }): Promise<{ id: number }> {
    const row = {
      id: args.id,
      status: args.status,
      player1: args.player1.trim().slice(0, 40) || "Player 1",
      player2: args.player2.trim().slice(0, 40) || "Player 2",
      spanStart: args.spanStart,
      mode: args.mode ?? "classic",
      leagues: args.leagues ?? "PL",
      teamSize: args.teamSize ?? 7,
      winner: args.winner,
      score1: args.score1 == null ? null : Math.round(args.score1),
      score2: args.score2 == null ? null : Math.round(args.score2),
      state: wrapState("matches", args.state),
      updatedAt: new Date().toISOString(),
    };
    return { id: await put("matches", row) };
  },

  async deleteMatch(args: { id: number }): Promise<{ ok: boolean }> {
    await remove("matches", args.id);
    return { ok: true };
  },

  async listCareers(args: { limit?: number } = {}): Promise<{ careers: CareerSummary[] }> {
    const rows = byNewest(await all<CareerRow>("careers")).slice(0, args.limit ?? 20);
    return { careers: rows.map(summaryOf) };
  },

  async getCareer(args: { id: number }): Promise<{ state: string | null; saveError?: "corrupt" | "future-version" }> {
    return readState("careers", args.id);
  },

  async saveCareer(args: {
    id: number | null;
    managerName: string;
    club: string;
    season: number;
    state: string;
  }): Promise<{ id: number }> {
    const row = {
      id: args.id,
      managerName: args.managerName.trim().slice(0, 40) || "Manager",
      club: args.club.trim().slice(0, 60),
      season: args.season,
      state: wrapState("careers", args.state),
      updatedAt: new Date().toISOString(),
    };
    return { id: await put("careers", row) };
  },

  async deleteCareer(args: { id: number }): Promise<{ ok: boolean }> {
    await remove("careers", args.id);
    return { ok: true };
  },
};

// ---------------------------------------------------------- save backup
// Saves live only in this browser's IndexedDB. Export/import lets a player
// move devices or keep a backup before clearing site data. Import is
// additive: rows get fresh ids, nothing existing is overwritten.

export interface SaveBackup {
  app: "tight-margins";
  version: 1;
  exportedAt: string;
  /** Storage mode at export time (additive; older importers ignore it). */
  storage?: StorageMode;
  matches: MatchRow[];
  careers: CareerRow[];
}

export async function exportSaves(): Promise<SaveBackup> {
  const strip = <T extends { prevState?: string }>(rows: T[]): T[] =>
    rows.map(({ prevState: _p, ...row }) => row as T);
  return {
    app: "tight-margins",
    version: 1,
    exportedAt: new Date().toISOString(),
    storage: health.mode,
    matches: strip(await all<MatchRow>("matches")),
    careers: strip(await all<CareerRow>("careers")),
  };
}

export function parseSaveBackup(text: string): SaveBackup {
  const data = JSON.parse(text) as Partial<SaveBackup>;
  if (data.app !== "tight-margins") throw new Error("Not a Tight Margins save backup.");
  if (typeof data.version === "number" && data.version > 1)
    throw new Error("This backup was made by a newer version of Tight Margins. Update the game, then import it.");
  if (data.version !== 1) throw new Error("Not a Tight Margins save backup.");
  const rows = (v: unknown): Record<string, unknown>[] =>
    Array.isArray(v) ? v.filter((r): r is Record<string, unknown> => !!r && typeof r === "object" && typeof (r as { state?: unknown }).state === "string") : [];
  return {
    app: "tight-margins",
    version: 1,
    exportedAt: typeof data.exportedAt === "string" ? data.exportedAt : "",
    matches: rows(data.matches) as unknown as MatchRow[],
    careers: rows(data.careers) as unknown as CareerRow[],
  };
}

/** A backup row is importable if its primary state loads, or its backup slot does. */
function importable(row: { state: string; prevState?: string }): boolean {
  const primary = unwrapState(row.state);
  if (primary.ok) return true;
  if (primary.error === "future-version") return false;
  return unwrapState(row.prevState).ok;
}

export async function importSaves(
  backup: SaveBackup,
): Promise<{ matches: number; careers: number; skipped: number }> {
  let matches = 0;
  let careers = 0;
  let skipped = 0;
  for (const row of backup.matches) {
    if (!importable(row)) { skipped++; continue; }
    await put("matches", { ...row, id: null }); matches++;
  }
  for (const row of backup.careers) {
    if (!importable(row)) { skipped++; continue; }
    await put("careers", { ...row, id: null }); careers++;
  }
  return { matches, careers, skipped };
}
