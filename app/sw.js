// HandHop Crew offline shell. Same-origin app files only; backend data is never cached here.
const VERSION = "20261208r1"; // the release build stamps this, so each release gets a fresh cache
const CACHE = "hh-crew-shell-" + VERSION;
const SHELL = ["./", "index.html", "styles.css?v=20261206f", "manifest.webmanifest", "config.js", "js/boot.js?v=20261206f", "release1.css?v=1", "js/release1.js?v=1", "js/release1-parts.js?v=1", "release1-store-data.json", "vendor/inter/InterVariable.woff2", "vendor/lucide/calendar-days.svg", "vendor/lucide/inbox.svg", "vendor/lucide/briefcase-business.svg", "vendor/lucide/user-round.svg", "js/core.js?v=20261206f", "js/sync-client.js?v=20261206f",
  "js/adapter-supabase.js?v=20261206f", "js/app.js?v=20261208r1", "js/phase1.js?v=20261206f", "js/phase2.js?v=20261206f",
  "js/phase3.js?v=20261206f", "js/owner.js?v=20261206f", "js/weather.js?v=20261206f", "js/i18n.js?v=20261206f", "js/map.js?v=20261206f", "js/trip.js?v=20261206f", "/rates-ticker.js", "vendor/leaflet/leaflet.js", "vendor/leaflet/leaflet.css", "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/favicon-32.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => {})))).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  // p18: keep ONLY this build's cache. Every other hh-crew-shell-* goes, and so does any handhop-shell-v<N> older than the public worker's
  // current v58 (caches are shared by the whole origin, so the public site's own current cache is left alone).
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => {
    if (k === CACHE) return false;
    if (k.startsWith("hh-crew-shell-")) return true;
    const m = /^handhop-shell-v(\d+)$/.exec(k);
    return !!(m && Number(m[1]) < 58);
  }).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  // p18: network only for the shell, never the HTTP cache (cache "no-store") and never an old cached copy: pages, scripts, styles
  // and the manifest always come from the network. The cache is used ONLY when the network request fails (offline).
  const isPage = e.request.mode === "navigate" || (e.request.headers.get("accept") || "").includes("text/html");
  const isCore = isPage || /\.(js|css|webmanifest)$/.test(u.pathname);
  const net = isCore ? fetch(e.request.url, { cache: "no-store", credentials: "same-origin" }) : fetch(e.request);
  e.respondWith(net.then((r) => { if (r.ok && r.type === "basic") { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: false }).then((r) => r || (isPage ? caches.match("index.html") : Response.error()))));
});
