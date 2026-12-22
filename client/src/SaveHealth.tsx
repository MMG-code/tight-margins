// Save-health banner: the honest autosave indicator. Silent when storage
// is healthy; loud when saves are memory-only (private mode), a write
// failed, or a corrupt save was recovered/quarantined — with a one-tap
// export so the player can keep their career/duel before closing the tab.
import { useEffect, useState } from "react";
import {
  exportSaves, getSaveHealth, probeStorage, subscribeSaveHealth, type SaveHealth,
} from "./api";

export async function downloadSaveBackup(): Promise<{ matches: number; careers: number }> {
  const backup = await exportSaves();
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `tight-margins-saves-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  return { matches: backup.matches.length, careers: backup.careers.length };
}

export function SaveHealthBanner() {
  const [health, setHealth] = useState<SaveHealth>(getSaveHealth);
  const [dismissedAt, setDismissedAt] = useState(-1);
  const [exported, setExported] = useState("");

  useEffect(() => {
    const unsub = subscribeSaveHealth(setHealth);
    void probeStorage().then(setHealth);
    return unsub;
  }, []);

  // Warn before the tab closes with saves held only in memory.
  const atRisk = health.unsavedWrites > 0 && health.mode !== "persistent";
  useEffect(() => {
    if (!atRisk) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [atRisk]);

  const problem = health.mode === "memory-only" || health.mode === "degraded";
  const notice = health.quarantined > 0
    ? "A saved game could not be read and has been kept aside untouched. Export a backup and it will be included."
    : health.recovered > 0
      ? "A damaged save was recovered from its backup copy. Nothing was lost."
      : null;
  // Reappear if more writes pile up unsaved after a dismissal.
  const show = (problem || notice) && health.unsavedWrites !== dismissedAt;
  if (!show) return null;

  return (
    <div
      role="alert"
      className="mx-auto mt-3 w-full max-w-3xl rounded-lg border-2 border-[var(--border)] bg-[var(--mustard)] px-4 py-3 text-[var(--text)] shadow-[3px_3px_0_var(--shadow)]"
    >
      <p className="text-sm font-bold">
        {problem ? "Saves are not being stored on this device." : "Save notice"}
      </p>
      <p className="mt-0.5 text-sm font-semibold">
        {problem ? health.reason : notice}
        {atRisk && ` ${health.unsavedWrites} save${health.unsavedWrites === 1 ? "" : "s"} held in memory only.`}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn-hard btn-sign px-4 py-2 text-sm"
          onClick={() => void downloadSaveBackup().then((c) =>
            setExported(`Backup exported: ${c.matches} duels, ${c.careers} careers.`))}
        >
          Export save backup now
        </button>
        <button
          type="button"
          className="btn-hard btn-ghost px-4 py-2 text-sm"
          onClick={() => setDismissedAt(health.unsavedWrites)}
        >
          Dismiss
        </button>
        {exported && <span role="status" className="text-sm font-bold">{exported}</span>}
      </div>
    </div>
  );
}
