const CACHE = "handhop-shell-v23";
const SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-192-maskable.png",
  "./icons/icon-512-maskable.png",
  "./icons/apple-touch-icon.png",
  "./icons/favicon-32.png",
  "./images/banner.jpg",
  "./images/logo.png",
  "./favicon.ico",
  "./privacy/",
  "./terms/",
  "./thanks/",
  "./checkout/contractor/",
  "./checkout/founding/",
  "./post-a-job/",
  "./join/",
  "./404.html"
];

const JOBS = "./jobs.json";
const JOBS_PATH = new URL(JOBS, self.location).pathname;
// The HandHop Crew app under ./app/ has its own service worker and caches; this one never touches it.
const APP_PATH = new URL("./app/", self.location).pathname;

self.addEventListener("install", (event) => {
  // Bypass the HTTP cache so a new cache version always starts from fresh files.
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) =>
        cache.addAll(SHELL.map((url) => new Request(url, { cache: "reload" }))).then(() =>
          // Best effort: a missing jobs.json must never block the install.
          cache.add(new Request(JOBS, { cache: "reload" })).catch(() => {})
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      // Only this site's own old caches. Other caches on this origin (e.g. the app's hh-crew-shell-*) are left alone.
      const old = keys.filter((key) => key.startsWith("handhop-shell-") && key !== CACHE);
      return Promise.all(old.map((key) => caches.delete(key)))
        .then(() => self.clients.claim())
        .then(() => {
          // Upgrading from an older cache: reload open pages once so they are
          // not left showing the old cached page. Not awaited on purpose: the
          // reload's fetch can't be handled until activation has finished.
          if (old.length > 0) reloadOpenPages();
        });
    })
  );
});

function reloadOpenPages() {
  self.clients.matchAll({ type: "window" }).then((clients) => {
    clients.forEach((client) => {
      client.navigate(client.url).catch(() => {});
    });
  });
}

function isHtmlRequest(request) {
  if (request.mode === "navigate") return true;
  const accept = request.headers.get("accept") || "";
  return accept.includes("text/html");
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith(APP_PATH)) return;

  if (url.pathname === JOBS_PATH) {
    // Network-first for the job board so new posts show up; the cached copy
    // is only the offline fallback. If neither works, the app falls back to
    // its built-in examples.
    event.respondWith(
      fetch(request.url, { cache: "no-cache", headers: { Accept: "application/json" } })
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            event.waitUntil(caches.open(CACHE).then((cache) => cache.put(JOBS, copy)));
          }
          return response;
        })
        .catch(() =>
          caches.open(CACHE).then((cache) => cache.match(JOBS)).then((cached) => cached || Response.error())
        )
    );
    return;
  }

  if (isHtmlRequest(request)) {
    // Network-first for pages (revalidated, not from HTTP cache); cache is only the offline fallback.
    event.respondWith(
      fetch(request, { cache: "no-cache" })
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)));
          }
          return response;
        })
        .catch(() =>
          caches.match(request).then((cached) => cached || caches.match("./index.html"))
        )
    );
    return;
  }

  // Static assets: serve from cache, refresh in the background.
  event.respondWith(
    caches.open(CACHE).then((cache) =>
      cache.match(request).then((cached) => {
        const network = fetch(request)
          .then((response) => {
            if (response && response.ok) cache.put(request, response.clone());
            return response;
          })
          .catch(() => undefined);
        if (cached) {
          event.waitUntil(network);
          return cached;
        }
        return network.then((response) => response || Response.error());
      })
    )
  );
});
