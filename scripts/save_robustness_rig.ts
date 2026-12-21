// Save robustness rig: failure modes for the save layer (phase 2).
// Node has no IndexedDB, so this exercises the exact memory-only path a
// private-mode browser takes, plus fake writers for quota/refused writes,
// envelope versioning, checksum corruption and backup-slot recovery.
import {
  api, exportSaves, getSaveHealth, importSaves, parseSaveBackup, probeStorage,
  putWithFallback, unwrapState, wrapState, type SaveBackup,
} from "../client/src/api";

let checks = 0;
const ok = (cond: boolean, label: string) => { checks++; if (!cond) throw new Error(`FAIL: ${label}`); };

// --- probe: no IndexedDB -> memory-only, said out loud, never silent
const health = await probeStorage();
ok(health.mode === "memory-only", "probe reports memory-only without IndexedDB");
ok(!!health.reason && /private|blocking/i.test(health.reason), "memory-only reason is player-readable");

// --- envelope round-trip + legacy migration guard
const duelState = JSON.stringify({ version: 2, phase: "draft", sides: [{ cash: 42 }] });
const wrapped = wrapState("matches", duelState);
const unwrapped = unwrapState(wrapped);
ok(unwrapped.ok && !unwrapped.legacy && unwrapped.state === duelState, "envelope round-trip is exact");
const legacy = unwrapState(duelState);
ok(legacy.ok && legacy.legacy && legacy.state === duelState, "legacy raw save still loads");
ok(!unwrapState("{not json").ok, "garbage state is corrupt, not a crash");
ok(!unwrapState("").ok, "empty state refused");

// --- corruption: flip a payload digit, checksum must catch it
const tampered = wrapped.replace('"cash":42', '"cash":99');
ok(tampered !== wrapped && !unwrapState(tampered).ok, "tampered payload fails checksum");

// --- future version guard
const future = JSON.stringify({ tmSave: 99, kind: "matches", sum: "x", data: { version: 9 } });
const futureResult = unwrapState(future);
ok(!futureResult.ok && futureResult.error === "future-version", "newer envelope refused, not mangled");

// --- save/load through the memory-only path, health counts unsaved writes
const saved = await api.saveMatch({
  id: null, status: "playing", player1: "Mason", player2: "CPU",
  spanStart: 2006, winner: null, score1: null, score2: null, state: duelState,
});
ok(saved.id !== 0, "memory-only save still returns an id");
ok(getSaveHealth().unsavedWrites >= 1, "unsaved writes counted for the warning banner");
const loaded = await api.getMatch({ id: saved.id });
ok(loaded.state === duelState && !loaded.saveError, "memory-only save loads back exactly");

// --- overwrite keeps a backup slot; summaries never leak state
const duelState2 = JSON.stringify({ version: 2, phase: "finished", sides: [{ cash: 7 }] });
await api.saveMatch({
  id: saved.id, status: "finished", player1: "Mason", player2: "CPU",
  spanStart: 2006, winner: "Mason", score1: 10, score2: 5, state: duelState2,
});
const summaries = await api.listMatches();
ok(summaries.matches.length === 1, "overwrite does not duplicate");
ok(!("state" in summaries.matches[0]!) && !("prevState" in summaries.matches[0]!), "summary strips state + backup slot");
const backup = await exportSaves();
ok(backup.storage === "memory-only", "export records storage mode honestly");
ok(!("prevState" in backup.matches[0]!), "export strips backup slot");

// --- recovery: corrupt primary + valid backup slot (via import, real path)
const careerState = JSON.stringify({ version: 1, season: 2001, userClub: "Leeds United" });
const corruptPrimary = wrapState("careers", careerState).replace("2001", "2002");
const recoveryBackup: SaveBackup = {
  app: "tight-margins", version: 1, exportedAt: "",
  matches: [],
  careers: [{
    id: 555, managerName: "Mason", club: "Leeds United", season: 2001,
    updatedAt: new Date().toISOString(), state: corruptPrimary,
    prevState: wrapState("careers", careerState),
  }],
};
const recoveredBefore = getSaveHealth().recovered;
const imp1 = await importSaves(recoveryBackup);
ok(imp1.careers === 1 && imp1.skipped === 0, "corrupt-primary/valid-backup row imports");
const careers = await api.listCareers();
const recovered = await api.getCareer({ id: careers.careers[0]!.id });
ok(recovered.state === careerState, "corrupt primary recovers from backup slot");
ok(getSaveHealth().recovered === recoveredBefore + 1, "recovery counted for the notice");

// --- quarantine: both slots corrupt -> import skips it, nothing half-loads
const deadBackup: SaveBackup = {
  app: "tight-margins", version: 1, exportedAt: "",
  matches: [{
    id: 556, status: "playing", player1: "A", player2: "B", spanStart: 2006,
    mode: "classic", leagues: "PL", teamSize: 7, winner: null,
    score1: null, score2: null, updatedAt: new Date().toISOString(),
    state: corruptPrimary, prevState: "{broken",
  }],
  careers: [],
};
const imp2 = await importSaves(deadBackup);
ok(imp2.matches === 0 && imp2.skipped === 1, "fully corrupt row skipped on import, counted");

// --- future-version backup file + rows refused with a clear message
let futureMsg = "";
try { parseSaveBackup(JSON.stringify({ app: "tight-margins", version: 2, matches: [], careers: [] })); }
catch (err) { futureMsg = err instanceof Error ? err.message : ""; }
ok(/newer version/i.test(futureMsg), "future backup file rejected with update message");
const imp3 = await importSaves({
  app: "tight-margins", version: 1, exportedAt: "", matches: [],
  careers: [{
    id: 557, managerName: "Future", club: "Leeds United", season: 2030,
    updatedAt: new Date().toISOString(), state: future,
  }],
});
ok(imp3.careers === 0 && imp3.skipped === 1, "future-version row skipped on import");

// --- write failure spill: quota/refused writer -> memory overlay + degraded
const quota = Object.assign(new Error("full"), { name: "QuotaExceededError" });
const spilledId = await putWithFallback("matches",
  { id: null, state: wrapped },
  async () => { throw quota; });
ok(spilledId < 0, "spilled new row gets a collision-proof negative id");
ok(getSaveHealth().mode === "memory-only" || getSaveHealth().mode === "degraded",
  "failed write never reports persistent");
const afterSpill = await api.listMatches();
ok(afterSpill.matches.some((m) => m.id === spilledId), "spilled row still visible in-session");

// --- delete in memory-only mode
await api.deleteMatch({ id: spilledId });
const afterDelete = await api.listMatches();
ok(!afterDelete.matches.some((m) => m.id === spilledId), "delete removes memory-held row");

console.log(`save_robustness_rig: ${checks} checks, 0 issues`);
