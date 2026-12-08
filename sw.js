const CACHE = "handhop-shell-v61";
const SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./crew-map.js",
  "./i18n.js",
  "./weather.js",
  "./rates-ticker.js",
  "./handhoppie.js",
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
  "./post-a-job/post.js",
  "./post-a-job/release1.js",
  "./post-a-job/release1.css",
  "./join/",
  "./404.html"
];

const JOBS = "./jobs.json";
const JOBS_PATH = new URL(JOBS, self.location).pathname;
const SLOTS = "./open-slots.json";
const SLOTS_PATH = new URL(SLOTS, self.location).pathname;
// The HandHop Crew app under ./app/ has its own service worker and caches; this one never touches it.
const APP_PATH = new URL("./app/", self.location).pathname;
// Booking pages and private job status links always go to the network and are never cached.
const BOOK_PATH = new URL("./book/", self.location).pathname;
const PORTAL_PATH = new URL("./j/", self.location).pathname;
const REQUEST_PATH = new URL("./post-a-job/", self.location).pathname;
const SLOT_PATH = new URL("./slot/", self.location).pathname;
// Homeowner account pages and any same-origin API path always go to the network and are never cached.
const ACCOUNT_PATH = new URL("./account/", self.location).pathname;

self.addEventListener("install", (event) => {
  // Bypass the HTTP cache so a new cache version always starts from fresh files.
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) =>
        cache.addAll(SHELL.map((url) => new Request(url, { cache: "reload" }))).then(() =>
          // Best effort: a missing jobs.json or open-slots.json must never block the install.
          Promise.all([
            cache.add(new Request(JOBS, { cache: "reload" })).catch(() => {}),
            cache.add(new Request(SLOTS, { cache: "reload" })).catch(() => {}),
          ])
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
  if ([REQUEST_PATH, REQUEST_PATH.slice(0,-1), REQUEST_PATH+"index.html"].includes(url.pathname)
      && (url.searchParams.has("status") || url.searchParams.has("ref"))) {
    event.respondWith(fetch(request, {cache:"no-store"}));
    return;
  }
  if (url.pathname.startsWith(BOOK_PATH) || url.pathname.startsWith(PORTAL_PATH) || url.pathname.startsWith(SLOT_PATH)) return;
  if (url.pathname.startsWith(ACCOUNT_PATH) || url.pathname.startsWith("/auth/v1/") || url.pathname.startsWith("/rest/v1/")) return;

  if (url.pathname === JOBS_PATH || url.pathname === SLOTS_PATH) {
    // Network-first for jobs.json and open-slots.json so updates show up;
    // the cached copy is only the offline fallback.
    const cacheKey = url.pathname === SLOTS_PATH ? SLOTS : JOBS;
    event.respondWith(
      fetch(request.url, { cache: "no-cache", headers: { Accept: "application/json" } })
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            event.waitUntil(caches.open(CACHE).then((cache) => cache.put(cacheKey, copy)));
          }
          return response;
        })
        .catch(() =>
          caches.open(CACHE).then((cache) => cache.match(cacheKey)).then((cached) => cached || Response.error())
        )
    );
    return;
  }

  if (isHtmlRequest(request)) {
    // Network-first for pages, always past the HTTP cache (cache "reload", p17); the cache is only the offline fallback.
    event.respondWith(
      fetch(request.url, { cache: "no-store", credentials: "same-origin" })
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

  // Scripts and styles are the shell too: network-first past the HTTP cache, cache only when offline (p17), so an old
  // app.js/styles.css can never outlive a release.
  if (/\.(js|css)$/.test(url.pathname)) {
    event.respondWith(
      fetch(request.url, { cache: "no-store", credentials: "same-origin" })
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)));
          }
          return response;
        })
        .catch(() => caches.match(request).then((cached) => cached || Response.error()))
    );
    return;
  }

  // Other static assets (images, icons): serve from cache, refresh in the background.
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
