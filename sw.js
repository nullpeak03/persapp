/* Personal Planner service worker — offline app shell.
   Network-first for same-origin assets so updates arrive immediately
   (the old cache-first strategy pinned stale CSS/JS in users' browsers).
   Bump CACHE_VERSION only when the offline CORE list itself changes. */
const CACHE_VERSION = "persapp-v7";
const CORE = [
  "./",
  "./index.html",
  "./app/",
  "./app/index.html",
  "./app/chess.js",
  "./styles.css",
  "./app.js",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(CORE)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  // App document: network-first (fresh HTML when online), fall back to cache offline.
  // Cache key is the request URL itself so / (landing) and /app/ (planner) stay separate.
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // Same-origin static assets: network-first (fresh file online, cache offline).
  // Cross-origin requests are left to the browser default.
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});

// Let a page ask this worker to activate immediately (used by the
// auto-update reload in app.js / landing.js).
self.addEventListener("message", (e) => {
  if (e.data && e.data.type === "SKIP_WAITING") self.skipWaiting();
});
