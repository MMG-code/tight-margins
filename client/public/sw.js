// Tight Margins service worker: makes the hub's "works offline" true.
// Runtime cache-first for same-origin GETs (hashed assets are immutable);
// navigations fall back to the cached shell when the network is gone.
// Bump VERSION to drop old caches on a breaking deploy.
const VERSION = "tm-v14";
const CACHE = `tight-margins-${VERSION}`;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(["./", "./index.html", "./favicon.svg", "./icon.webp", "./manifest.webmanifest", "./art/hero-stadium.webp", "./art/mode-duel.webp", "./art/mode-draftcup.webp", "./art/mode-longhaul.webp", "./art/mode-guesswho.webp", "./art/mode-achievements.webp"])).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("tight-margins-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put("./index.html", copy));
          return res;
        })
        .catch(() => caches.match("./index.html")),
    );
    return;
  }
  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
        }
        return res;
      });
    }),
  );
});
