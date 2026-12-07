// HandHop Crew offline shell. Same-origin app files only; backend data is never cached here.
const VERSION = "20261206d-lead-follow-up"; // the release build stamps this, so each release gets a fresh cache
const CACHE = "hh-crew-shell-" + VERSION;
const SHELL = ["./", "index.html", "styles.css?v=20261206d", "manifest.webmanifest", "config.js", "js/core.js?v=20261206d", "js/sync-client.js",
  "js/adapter-supabase.js?v=20261206b", "js/app.js?v=20261206d", "js/phase1.js", "js/phase2.js?v=20261206d",
  "js/phase3.js", "js/owner.js?v=20261206d", "js/weather.js?v=20261204a", "js/i18n.js?v=20261206d", "js/map.js", "js/trip.js", "/rates-ticker.js", "vendor/leaflet/leaflet.js", "vendor/leaflet/leaflet.css", "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/favicon-32.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => {})))).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("hh-crew-shell-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  // network first (fresh code); only good responses are cached (P5); cache when offline
  e.respondWith(fetch(e.request).then((r) => { if (r.ok && r.type === "basic") { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request).then((r) => r || (e.request.mode === "navigate" ? caches.match("index.html") : Response.error()))));
});
