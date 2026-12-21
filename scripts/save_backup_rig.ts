// Save backup rig: export/import round-trip on the in-memory fallback
// (Node has no IndexedDB, api.ts falls back to memory — same code path
// private-mode browsers take). Import must be additive with fresh ids.
import { api, exportSaves, importSaves, parseSaveBackup } from "../client/src/api";

let checks = 0;
const ok = (cond: boolean, label: string) => { checks++; if (!cond) throw new Error(`FAIL: ${label}`); };

await api.saveMatch({ id: null, status: "finished", player1: "Mason", player2: "CPU", spanStart: 2006, winner: "Mason", score1: 648, score2: 430, state: "{\"v\":2}" });
await api.saveCareer({ id: null, managerName: "Mason", club: "Leeds United", season: 2000, state: "{\"version\":1}" });

const backup = await exportSaves();
ok(backup.app === "tight-margins" && backup.version === 1, "backup header");
ok(backup.matches.length === 1 && backup.careers.length === 1, "backup counts");

const parsed = parseSaveBackup(JSON.stringify(backup));
const counts = await importSaves(parsed);
ok(counts.matches === 1 && counts.careers === 1, "import counts");

const matches = await api.listMatches();
const careers = await api.listCareers();
ok(matches.matches.length === 2, "import additive, original kept");
ok(new Set(matches.matches.map((m) => m.id)).size === 2, "fresh ids on import");
ok(careers.careers.length === 2, "careers additive");

let rejected = false;
try { parseSaveBackup("{\"app\":\"other\",\"version\":1}"); } catch { rejected = true; }
ok(rejected, "foreign file rejected");
const junk = parseSaveBackup(JSON.stringify({ app: "tight-margins", version: 1, matches: [{ nope: 1 }, null], careers: "x" }));
ok(junk.matches.length === 0 && junk.careers.length === 0, "junk rows dropped");

console.log(`save_backup_rig: ${checks} checks, 0 issues`);
