// Saves the whole game on the device after the hub is up. The build writes
// offline.json (see vite.config.ts): the asset cache name and every code and
// data file, in the order a player is most likely to need them. Files are
// fetched one at a time so a mode the player opens still gets the line.
import { useSyncExternalStore } from "react";

type State = "idle" | "saving" | "ready" | "partial";
let state: State = "idle";
let percent = 0;
let running = false;
const subs = new Set<() => void>();
const text = () =>
  state === "ready" ? "Ready to play offline."
    : state === "saving" ? `Saving for offline play, ${percent}%.`
    : state === "partial" ? "Not fully saved for offline play yet."
    : "";
let line = "";
const set = (s: State, p = percent) => {
  state = s; percent = p;
  const next = text();
  if (next !== line) { line = next; for (const f of subs) f(); }
};

interface OfflineList { cache: string; files: [url: string, bytes: number][] }

export async function saveForOffline(): Promise<void> {
  if (running || state === "ready" || !import.meta.env.PROD || !("serviceWorker" in navigator) || !("caches" in window)) return;
  running = true;
  try {
    // Without a worker in charge the saved files would never be served.
    await navigator.serviceWorker.ready;
    // Straight from the network when there is one: right after an update the
    // saved copy still describes the last release.
    const fresh = await fetch("./offline.json", { cache: "no-cache" }).catch(() => undefined);
    const res = fresh?.ok ? fresh : await caches.match("./offline.json", { ignoreVary: true });
    if (!res) { set("partial"); return; }
    const list = (await res.json()) as OfflineList;
    const cache = await caches.open(list.cache);
    const have = new Set((await cache.keys()).map((r) => r.url));
    const todo = list.files.filter(([u]) => !have.has(new URL(u, location.href).href));
    if (!todo.length) { set("ready", 100); return; }
    const saver = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (saver) { set("partial"); return; } // the player asked to save data
    const total = list.files.reduce((s, f) => s + f[1], 0);
    let left = todo.reduce((s, f) => s + f[1], 0);
    let missed = false;
    set("saving", Math.round((1 - left / total) * 100));
    for (const [url, bytes] of todo) {
      try {
        const res = await fetch(url, { priority: "low" } as RequestInit);
        if (!res.ok) throw new Error(String(res.status));
        await cache.put(url, res);
        left -= bytes;
        set("saving", Math.min(99, Math.round((1 - left / total) * 100)));
      } catch {
        missed = true;
        if (!navigator.onLine) break;
      }
    }
    set(missed ? "partial" : "ready", missed ? percent : 100);
  } catch {
    set("partial");
  } finally {
    running = false;
  }
}

if (typeof window !== "undefined") window.addEventListener("online", () => { if (state === "partial") void saveForOffline(); });

/** One short, true sentence for the hub. Empty until we know. */
export const useOfflineStatus = (): string =>
  useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => line, () => "");
