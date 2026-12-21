// Save layer. Same eight calls the hosted version had, stored in this
// browser (IndexedDB) so the game needs no server and works on GitHub Pages.
// Saves live on the player's own device. Falls back to memory if the browser
// blocks storage (some private modes), so the game still plays.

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

type MatchRow = MatchSummary & { state: string };
type CareerRow = CareerSummary & { state: string };
type StoreName = "matches" | "careers";

const DB_NAME = "tight-margins";
const memory: Record<StoreName, Map<number, unknown>> = { matches: new Map(), careers: new Map() };
let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        db.createObjectStore("matches", { keyPath: "id", autoIncrement: true });
        db.createObjectStore("careers", { keyPath: "id", autoIncrement: true });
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

async function all<T>(store: StoreName): Promise<T[]> {
  const db = await openDb();
  if (!db) return [...memory[store].values()] as T[];
  return wrap(db.transaction(store).objectStore(store).getAll()) as Promise<T[]>;
}

async function get<T>(store: StoreName, id: number): Promise<T | undefined> {
  const db = await openDb();
  if (!db) return memory[store].get(id) as T | undefined;
  return wrap(db.transaction(store).objectStore(store).get(id)) as Promise<T | undefined>;
}

async function put<T extends { id?: number | null }>(store: StoreName, row: T): Promise<number> {
  const db = await openDb();
  if (!db) {
    const id = row.id ?? Math.max(0, ...memory[store].keys()) + 1;
    memory[store].set(id, { ...row, id });
    return id;
  }
  const clean: Record<string, unknown> = { ...row };
  if (clean.id == null) delete clean.id;
  const key = await wrap(db.transaction(store, "readwrite").objectStore(store).put(clean));
  return key as number;
}

async function remove(store: StoreName, id: number): Promise<void> {
  const db = await openDb();
  if (!db) { memory[store].delete(id); return; }
  await wrap(db.transaction(store, "readwrite").objectStore(store).delete(id));
}

const byNewest = <T extends { updatedAt: string }>(rows: T[]) =>
  rows.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));

export const api = {
  async listMatches(args: { limit?: number } = {}): Promise<{ matches: MatchSummary[] }> {
    const rows = byNewest(await all<MatchRow>("matches")).slice(0, args.limit ?? 50);
    return { matches: rows.map(({ state: _s, ...summary }) => summary) };
  },

  async getMatch(args: { id: number }): Promise<{ state: string | null }> {
    return { state: (await get<MatchRow>("matches", args.id))?.state ?? null };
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
      state: args.state,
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
    return { careers: rows.map(({ state: _s, ...summary }) => summary) };
  },

  async getCareer(args: { id: number }): Promise<{ state: string | null }> {
    return { state: (await get<CareerRow>("careers", args.id))?.state ?? null };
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
      state: args.state,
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
  matches: MatchRow[];
  careers: CareerRow[];
}

export async function exportSaves(): Promise<SaveBackup> {
  return {
    app: "tight-margins",
    version: 1,
    exportedAt: new Date().toISOString(),
    matches: await all<MatchRow>("matches"),
    careers: await all<CareerRow>("careers"),
  };
}

export function parseSaveBackup(text: string): SaveBackup {
  const data = JSON.parse(text) as Partial<SaveBackup>;
  if (data.app !== "tight-margins" || data.version !== 1) throw new Error("Not a Tight Margins save backup.");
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

export async function importSaves(backup: SaveBackup): Promise<{ matches: number; careers: number }> {
  let matches = 0;
  let careers = 0;
  for (const row of backup.matches) { await put("matches", { ...row, id: null }); matches++; }
  for (const row of backup.careers) { await put("careers", { ...row, id: null }); careers++; }
  return { matches, careers };
}
