// Tight Margins service worker: makes "ready to play offline" true.
// The build fills in the placeholders (offlinePlugin in vite.config.ts), so
// there is no version to bump by hand: any changed file makes a new worker.
//
//   ASSETS  hashed code, data and fonts. Never change, so they carry over
//           from one release to the next and only new files are downloaded.
//   SHELL   the page, art and crests of this release. Replaced each release.
const BUILD = "__BUILD__";
const SHELL_FILES = __SHELL_FILES__;
const START_ASSETS = __START_ASSETS__;
const ALL_ASSETS = __ALL_ASSETS__;
const ASSETS = "tight-margins-assets";
const SHELL = `tight-margins-shell-${BUILD}`;
// Some hosts add a Vary header that would hide a saved file from the page.
const ANY = { ignoreVary: true };
const at = (path) => new URL(path, self.registration.scope).href;

// First visit: everything the front page needs, or the install fails and the
// browser tries again next time. The modes are saved after that by offline.ts.
self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const assets = await caches.open(ASSETS);
    await Promise.all(START_ASSETS.map(async (f) => { if (!(await assets.match(at(f), ANY))) await assets.add(at(f)); }));
    const shell = await caches.open(SHELL);
    await shell.addAll(SHELL_FILES.map((f) => new Request(at(f), { cache: "reload" })));
    // A page from another release would ask for files we did not save.
    const page = await (await shell.match(at("index.html"), ANY)).text();
    if (!START_ASSETS.filter((f) => f.endsWith(".js")).every((f) => page.includes(f))) {
      await caches.delete(SHELL);
      throw new Error("page and worker are from different releases");
    }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) {
      if (k.startsWith("tight-margins-") && k !== ASSETS && k !== SHELL) await caches.delete(k);
    }
    const keep = new Set(ALL_ASSETS.map(at));
    const assets = await caches.open(ASSETS);
    for (const req of await assets.keys()) if (!keep.has(req.url)) await assets.delete(req);
    await self.clients.claim();
  })());
});

const savedPage = async () => (await caches.open(SHELL)).match(at("index.html"), ANY);

// Newest page when the network answers, the saved one when it is gone or slow.
async function page(req) {
  const net = fetch(req).then((res) => { if (!res.ok) throw new Error(String(res.status)); return res; });
  const slow = new Promise((resolve) => setTimeout(resolve, 4000));
  try {
    const first = await Promise.race([net, slow]);
    return first ?? (await savedPage()) ?? (await net);
  } catch {
    return (await savedPage()) ?? Response.error();
  }
}

async function file(event) {
  const req = event.request;
  const hashed = req.url.startsWith(at("assets/"));
  const cache = await caches.open(hashed ? ASSETS : SHELL);
  const hit = await cache.match(req, ANY);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.status === 200) event.waitUntil(cache.put(req, res.clone()).catch(() => { /* storage full: still playable online */ }));
  return res;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || !req.url.startsWith(self.registration.scope)) return;
  // Films are streamed in pieces, which a saved copy cannot answer on iPhone.
  if (req.headers.has("range") || req.url.endsWith(".mp4") || /\/(sw\.js|offline\.json)$/.test(req.url)) return;
  event.respondWith(req.mode === "navigate" ? page(req) : file(event));
});
