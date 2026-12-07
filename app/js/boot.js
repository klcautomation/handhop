/* HandHop crew app boot guard (p18). Runs first, before any other script.
   One time per device, the first time this build (20261206f) opens: if an older build left a service worker or caches behind,
   unregister every worker for this origin, delete every cache, and reload once so the app starts clean. Sign-in and
   unsent work (localStorage) are never touched. Loop guard: the build is stamped BEFORE the reload, so this can run only once. */
(function () {
  var BUILD = "20261206f", KEY = "hh-build";
  try {
    if (window.localStorage.getItem(KEY) === BUILD) return;
    window.localStorage.setItem(KEY, BUILD);   // stamp first = loop guard
  } catch (e) { return; }                       // no storage (private mode): never risk a reload loop
  if (!("serviceWorker" in navigator) && !window.caches) return;
  var regs = navigator.serviceWorker && navigator.serviceWorker.getRegistrations ? navigator.serviceWorker.getRegistrations() : Promise.resolve([]);
  var keys = window.caches && window.caches.keys ? window.caches.keys() : Promise.resolve([]);
  Promise.all([regs, keys]).then(function (r) {
    var had = (r[0] || []).length + (r[1] || []).length;
    if (!had) return;                            // clean device: nothing stale to clear
    return Promise.all((r[0] || []).map(function (g) { return g.unregister().catch(function () {}); })
      .concat((r[1] || []).map(function (k) { return window.caches.delete(k).catch(function () {}); })))
      .then(function () { window.location.reload(); });
  }).catch(function () {});
})();
