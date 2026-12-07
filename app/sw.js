// HandHop Crew offline shell. Same-origin app files only; backend data is never cached here.
const VERSION = "20261206e-self-update"; // the release build stamps this, so each release gets a fresh cache
const CACHE = "hh-crew-shell-" + VERSION;
const SHELL = ["./", "index.html", "styles.css?v=20261206e", "manifest.webmanifest", "config.js", "js/core.js?v=20261206e", "js/sync-client.js?v=20261206e",
  "js/adapter-supabase.js?v=20261206e", "js/app.js?v=20261206e", "js/phase1.js?v=20261206e", "js/phase2.js?v=20261206e",
  "js/phase3.js?v=20261206e", "js/owner.js?v=20261206e", "js/weather.js?v=20261206e", "js/i18n.js?v=20261206e", "js/map.js?v=20261206e", "js/trip.js?v=20261206e", "/rates-ticker.js", "vendor/leaflet/leaflet.js", "vendor/leaflet/leaflet.css", "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/favicon-32.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => {})))).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("hh-crew-shell-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  // Network first, never the HTTP cache for pages (p17): navigations and HTML are fetched with cache "reload", so a stale
  // index.html can't pin an old shell. Everything else is network first too (files carry ?v= cache-busts). Only good responses
  // are cached; the cache is the offline fallback.
  const isPage = e.request.mode === "navigate" || (e.request.headers.get("accept") || "").includes("text/html");
  const net = isPage ? fetch(e.request.url, { cache: "reload", credentials: "same-origin" }) : fetch(e.request);
  e.respondWith(net.then((r) => { if (r.ok && r.type === "basic") { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request).then((r) => r || (isPage ? caches.match("index.html") : Response.error()))));
});
