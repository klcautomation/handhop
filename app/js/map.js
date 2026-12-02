/* HandHop Crew — job maps ($0). Everything here lives inside the signed-in crew app (/app/); the public site never loads it.
   - Job detail: embedded Google Map iframe + "Open in Google Maps" (no API key, no billing).
   - #/map: Leaflet + OpenStreetMap multi-pin map of the crew's jobs (Leaflet is bundled under vendor/leaflet/, loaded on first use).
   Geocoding order: job.lat/lng -> localStorage cache (hh_geo_cache_v1) -> OSM Nominatim (one request at a time, >= 1.1 s apart, cached)
   -> built-in Southern Indiana / Louisville town centers, always tagged "Approximate town pin".
   User text is only ever placed as text nodes / attributes, never as markup. */
(function (root) {
  "use strict";
  var tt = function (k, v) { return (root.HH_I18N && root.HH_I18N.t) ? root.HH_I18N.t(k, v) : String(k); };

  // ---------- URLs ----------
  function embedSrc(q) { return "https://maps.google.com/maps?q=" + encodeURIComponent(String(q || "")) + "&t=&z=15&ie=UTF8&iwloc=&output=embed"; }
  function mapsUrl(q) { return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(String(q || "")); }
  function dirUrl(q) { return "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(String(q || "")); }
  function addVoyagerTiles(L, map, opts) {
    opts = opts || {};
    var contrib = opts.contributors || "contributors";
    var attrOsm = "&copy; <a href=\"https://www.openstreetmap.org/copyright\" target=\"_blank\" rel=\"noopener noreferrer\">OpenStreetMap</a> " + contrib;
    // Use {s} subdomains so tiles match the /app/ CSP allow-list (https://*.tile.openstreetmap.org).
    // The bare host https://tile.openstreetmap.org is also in img-src as a fallback.
    // Do not use CARTO Voyager here: without an API key those tiles render "API KEY REQUIRED" watermarks.
    var osm = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: Math.min(opts.maxZoom || 19, 19), subdomains: "abc", attribution: attrOsm
    });
    var osmBare = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: Math.min(opts.maxZoom || 19, 19), attribution: attrOsm
    });
    var fellBack = false;
    osm.on("tileerror", function () {
      if (fellBack || !map.hasLayer(osm)) return;
      fellBack = true;
      try { map.removeLayer(osm); } catch (e) {}
      osmBare.addTo(map);
    });
    osm.addTo(map);
    return osm;
  }
  // the location string a job can be shown / searched by: its address, else its saved coordinates
  function locString(j) {
    if (j && j.address && String(j.address).trim()) return String(j.address).trim();
    if (j && validLL(j.lat, j.lng)) return Number(j.lat).toFixed(6) + "," + Number(j.lng).toFixed(6);
    return "";
  }
  function validLL(lat, lng) {
    if (lat == null || lng == null || lat === "" || lng === "") return false;
    lat = Number(lat); lng = Number(lng);
    return isFinite(lat) && isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
  }

  // ---------- towns (centers; deliberately approximate) ----------
  var TOWNS = {
    "jeffersonville": [38.2776, -85.7372], "clarksville": [38.2970, -85.7597], "new albany": [38.2856, -85.8241],
    "sellersburg": [38.3978, -85.7550], "charlestown": [38.4503, -85.6700], "louisville": [38.2527, -85.7585],
    "lyndon": [38.2567, -85.6006], "utica": [38.3453, -85.6369], "memphis": [38.4378, -85.7708], "henryville": [38.5373, -85.7641],
    "georgetown": [38.2967, -85.9700], "floyds knobs": [38.3184, -85.8889], "borden": [38.4698, -85.9549],
    "st matthews": [38.2514, -85.6558], "saint matthews": [38.2514, -85.6558], "jeffersontown": [38.1942, -85.5658],
    "shively": [38.1992, -85.8219], "okolona": [38.1417, -85.6894], "anchorage": [38.2656, -85.5330], "prospect": [38.3484, -85.6055],
    "crestwood": [38.3267, -85.4733], "pleasure ridge park": [38.1550, -85.8600], "middletown": [38.2434, -85.5311]
  };
  var TOWN_NAMES = Object.keys(TOWNS).sort(function (a, b) { return b.length - a.length; });
  var NOISE = /\b(in|ind|indiana|ky|kentucky|usa|us|united states)\b/g;
  function plain(s) {
    return String(s || "").toLowerCase().replace(/\./g, "").replace(/[,;#]/g, " ").replace(/\s+/g, " ").trim();
  }
  function normAddr(s) { return plain(s).replace(/\s*-\s*/g, " "); }
  function townOf(address) {
    var p = " " + plain(address) + " ";
    for (var i = 0; i < TOWN_NAMES.length; i++) if (p.indexOf(" " + TOWN_NAMES[i] + " ") >= 0) return TOWN_NAMES[i];
    return null;
  }
  // "Jeffersonville", "Jeffersonville, IN 47130" ... (no street part at all)
  function isTownOnly(address) {
    var town = townOf(address); if (!town) return false;
    var rest = plain(address).replace(/\b\d{5}(-\d{4})?\b/g, " ").replace(NOISE, " ").replace(new RegExp(town), " ").replace(/\s+/g, " ").trim();
    return rest === "" || rest === "saint" || rest === "city of" || rest === "city";
  }
  function townCenter(address) { var k = townOf(address); return k ? { lat: TOWNS[k][0], lng: TOWNS[k][1], town: k } : null; }

  // ---------- geocode cache (localStorage hh_geo_cache_v1) ----------
  var CACHE_KEY = "hh_geo_cache_v1", MAX_CACHE = 300, MISS_MS = 24 * 3600 * 1000;
  function cacheLoad() {
    try { var v = JSON.parse(root.localStorage.getItem(CACHE_KEY) || "null"); if (v && typeof v === "object" && v.items && typeof v.items === "object") return v; } catch (e) {}
    return { v: 1, items: {} };
  }
  function cacheSave(c) {
    try {
      var keys = Object.keys(c.items);
      if (keys.length > MAX_CACHE) { keys.sort(function (a, b) { return (c.items[a].ts || 0) - (c.items[b].ts || 0); }); keys.slice(0, keys.length - MAX_CACHE).forEach(function (k) { delete c.items[k]; }); }
      root.localStorage.setItem(CACHE_KEY, JSON.stringify(c));
    } catch (e) { /* private mode / full: just not cached */ }
  }
  function cacheGet(address) {
    var e = cacheLoad().items[normAddr(address)];
    if (!e) return null;
    if (e.miss) return Date.now() - (e.ts || 0) < MISS_MS ? { miss: true } : null;
    return validLL(e.lat, e.lng) ? { lat: Number(e.lat), lng: Number(e.lng) } : null;
  }
  function cachePut(address, val) {
    var c = cacheLoad(), k = normAddr(address); if (!k) return;
    c.items[k] = val ? { lat: val.lat, lng: val.lng, ts: Date.now() } : { miss: 1, ts: Date.now() };
    cacheSave(c);
  }

  // ---------- Nominatim (polite: sequential, >= 1.1 s apart, cached, stops for 5 min after a 429/5xx/network failure) ----------
  var NOMINATIM = "https://nominatim.openstreetmap.org/search?format=json&limit=1&q=";
  var GAP_MS = 1100, lastCall = 0, chain = Promise.resolve(), downUntil = 0, inflight = {};
  var LOU = { lat: 38.2527, lng: -85.7585 };
  function miles(a, b) {
    var R = 3958.8, r = function (x) { return x * Math.PI / 180; }, dLa = r(b.lat - a.lat), dLo = r(b.lng - a.lng);
    var h = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function nominatim(address) {
    var key = normAddr(address);
    if (inflight[key]) return inflight[key];
    var p = chain.then(function () {
      if (Date.now() < downUntil) return { down: true };
      var wait = Math.max(0, lastCall + GAP_MS - Date.now());
      return new Promise(function (r) { setTimeout(r, wait); }).then(function () {
        lastCall = Date.now();
        var ctl = typeof AbortController === "function" ? new AbortController() : null, to = setTimeout(function () { if (ctl) ctl.abort(); }, 9000);
        return root.fetch(NOMINATIM + encodeURIComponent(String(address)) + "&countrycodes=us", { headers: { Accept: "application/json" }, signal: ctl ? ctl.signal : undefined, credentials: "omit", referrerPolicy: "origin" })
          .then(function (res) {
            clearTimeout(to);
            if (res.status === 429 || res.status >= 500) { downUntil = Date.now() + 5 * 60 * 1000; return { down: true }; }
            if (!res.ok) return { none: true };
            return res.json().then(function (arr) {
              var f = Array.isArray(arr) && arr[0], lat = f && parseFloat(f.lat), lng = f && parseFloat(f.lon);
              if (!f || !validLL(lat, lng)) return { none: true };
              if (miles({ lat: lat, lng: lng }, LOU) > 150) return { none: true }; // wrong-state match: don't pin it
              return { lat: lat, lng: lng };
            });
          })
          .catch(function () { clearTimeout(to); downUntil = Date.now() + 5 * 60 * 1000; return { down: true }; });
      });
    }).then(function (r) { delete inflight[key]; return r; }, function () { delete inflight[key]; return { down: true }; });
    inflight[key] = p; chain = p.then(function () {}, function () {});
    return p;
  }
  // instant answer if we have one (no network): { lat, lng, approx, src } or null
  function resolveNow(j) {
    if (validLL(j.lat, j.lng)) return { lat: Number(j.lat), lng: Number(j.lng), approx: false, src: "job" };
    var a = j.address && String(j.address).trim(); if (!a) return null;
    var c = cacheGet(a); if (c && !c.miss) return { lat: c.lat, lng: c.lng, approx: false, src: "cache" };
    if (isTownOnly(a)) { var tc = townCenter(a); if (tc) return { lat: tc.lat, lng: tc.lng, approx: true, src: "town" }; }
    return null;
  }
  // full answer (may call Nominatim once): { lat, lng, approx, src } or null
  function resolveLater(j) {
    var a = j.address && String(j.address).trim(); if (!a) return Promise.resolve(null);
    var cached = cacheGet(a), fallback = function () { var tc = townCenter(a); return tc ? { lat: tc.lat, lng: tc.lng, approx: true, src: "town" } : null; };
    if (cached && cached.miss) return Promise.resolve(fallback());
    return nominatim(a).then(function (r) {
      if (r.lat != null) { cachePut(a, r); return { lat: r.lat, lng: r.lng, approx: false, src: "nominatim" }; }
      if (r.none) cachePut(a, null);
      return fallback();
    });
  }

  // ---------- DOM + Leaflet loading ----------
  function el(tag, attrs) {
    var n = document.createElement(tag), a = attrs || {};
    Object.keys(a).forEach(function (k) {
      var v = a[k]; if (v == null || v === false) return;
      if (k.indexOf("on") === 0) n.addEventListener(k.slice(2), v);
      else if (k === "class") n.className = v;
      else n.setAttribute(k, v === true ? "" : v);
    });
    for (var i = 2; i < arguments.length; i++) { var kid = arguments[i]; if (kid == null || kid === false) continue; n.append(kid instanceof Node ? kid : document.createTextNode(String(kid))); }
    return n;
  }
  var leafletP = null;
  function loadLeaflet() {
    if (root.L && root.L.map) return Promise.resolve(root.L);
    if (leafletP) return leafletP;
    leafletP = new Promise(function (resolve, reject) {
      if (!document.querySelector('link[data-hh-leaflet]')) {
        var css = el("link", { rel: "stylesheet", href: "vendor/leaflet/leaflet.css", "data-hh-leaflet": "" }); document.head.appendChild(css);
      }
      var s = el("script", { src: "vendor/leaflet/leaflet.js", "data-hh-leaflet": "" });
      s.onload = function () { root.L && root.L.map ? resolve(root.L) : reject(new Error("leaflet")); };
      s.onerror = function () { leafletP = null; s.remove(); reject(new Error("leaflet")); };
      document.head.appendChild(s);
    });
    return leafletP;
  }

  // ---------- the #/map view ----------
  var CLOSED = { done: 1, cancelled: 1, declined: 1 };
  var current = null, lastView = null;
  function destroy() { if (current) { current.destroy(); current = null; } }
  var FILTERS = ["today", "this_week", "all_open"];
  function filterLabel(k) { return k === "today" ? tt("Today") : k === "this_week" ? tt("This week") : tt("All open"); }

  // o: { jobs, today, weekRange:{from,to}, filter, onFilter(k), fmtDay(d), fmtTime(s), statusLabel(s), isLead(j), onOpen(j), toList() }
  function createView(o) {
    destroy();
    var st = { filter: FILTERS.indexOf(o.filter) >= 0 ? o.filter : "all_open", map: null, L: null, layer: null, pins: {}, token: 0, gone: false, restored: false };
    var chips = el("div", { class: "chips", id: "map-filters", role: "group", "aria-label": tt("Map filters") });
    var fit = el("button", { type: "button", id: "map-fit", onclick: function () { fitAll(true); } }, tt("Fit all pins"));
    var box = el("div", { id: "map-canvas", class: "map-canvas", role: "region", "aria-label": tt("Job map") });
    var status = el("p", { class: "map-status muted small", id: "map-status", "aria-live": "polite" });
    var summary = el("p", { class: "count", id: "map-count", "aria-live": "polite" });
    var empty = el("p", { class: "empty", id: "map-empty", hidden: true }, tt("No jobs to show on the map for this filter."));
    var offline = el("p", { class: "map-note", id: "map-offline", hidden: true }, tt("The map needs an internet connection."));
    var missing = el("div", { id: "map-missing" });
    var note = el("p", { class: "muted small", id: "map-privacy" }, tt("Pins are placed with OpenStreetMap (free). Addresses stay inside this app and are only looked up to find them on the map."));
    var root_ = el("section", { id: "job-map", class: "job-map" }, el("div", { class: "map-tools" }, chips, fit), box, offline, status, summary, empty, missing, note);

    function inFilter(j) {
      if (CLOSED[j.status]) return false;
      if (st.filter === "today") return j.date === o.today;
      if (st.filter === "this_week") return j.date >= o.weekRange.from && j.date <= o.weekRange.to;
      return true;
    }
    var sortKey = function (a, b) { return (a.date + (a.start || "")).localeCompare(b.date + (b.start || "")); };
    function renderChips() {
      chips.replaceChildren.apply(chips, FILTERS.map(function (k) {
        return el("button", { type: "button", class: "chip" + (k === st.filter ? " on" : ""), "aria-pressed": String(k === st.filter), "data-map-filter": k,
          onclick: function () { st.filter = k; if (o.onFilter) o.onFilter(k); lastView = null; st.restored = false; st.touched = false; refresh(); } }, filterLabel(k));
      }));
    }
    function pinIcon(j, approx) {
      var cls = "hh-pin" + (o.isLead && o.isLead(j) ? " lead" : "") + (approx ? " approx" : "");
      return st.L.divIcon({ className: cls, html: '<span class="hh-pin-dot"></span>', iconSize: [32, 40], iconAnchor: [16, 40], popupAnchor: [0, -34] });
    }
    function popup(j, pos) {
      var when = (j.date ? o.fmtDay(j.date) : "") + " · " + (j.start ? o.fmtTime(j.start) : tt("Any time"));
      var loc = locString(j), kids = [
        el("div", { class: "pp-title wrap-any" }, j.customerName || j.service || tt("Job")),
        el("div", { class: "pp-row" }, el("span", { class: "tag " + (j.status === "done" ? "done" : "") }, o.statusLabel(j.status)), el("span", { class: "pp-when" }, when)),
        j.service ? el("div", { class: "pp-svc wrap-any" }, j.service) : null,
        el("div", { class: "pp-addr wrap-any" }, j.address || loc),
        pos.approx ? el("div", { class: "pp-approx" }, tt("Approximate town pin")) : null,
        el("div", { class: "pp-actions" },
          el("button", { type: "button", class: "primary", "data-pp": "open", onclick: function () { o.onOpen(j); } }, tt("Open this job")),
          el("a", { class: "btn", "data-pp": "gmaps", href: mapsUrl(loc), target: "_blank", rel: "noopener noreferrer" }, tt("Open in Google Maps")),
          el("a", { class: "btn", "data-pp": "gdir", href: dirUrl(loc), target: "_blank", rel: "noopener noreferrer" }, tt("Directions")))];
      return el.apply(null, ["div", { class: "hh-pp" }].concat(kids));
    }
    function spread(list) { // jobs at the same spot (or the same town center) get a small spiral so every pin is tappable
      var seen = {};
      list.forEach(function (p) {
        var k = p.lat.toFixed(5) + "," + p.lng.toFixed(5), n = seen[k] = (seen[k] || 0) + 1;
        if (n === 1) { p.mlat = p.lat; p.mlng = p.lng; return; }
        var step = p.approx ? 0.006 : 0.00018, ang = (n - 1) * 2.4, rad = step * Math.sqrt(n - 1);
        p.mlat = p.lat + rad * Math.sin(ang); p.mlng = p.lng + rad * Math.cos(ang) / Math.cos(p.lat * Math.PI / 180);
      });
    }
    function fitAll(force) {
      if (!st.map) return;
      if (force) st.touched = false; else if (st.touched) return;
      if (st.map._animatingZoom) { st.map.once("zoomend", function () { fitAll(force); }); return; } // let a running zoom animation finish first
      var pts = Object.keys(st.pins).map(function (id) { return [st.pins[id].mlat, st.pins[id].mlng]; });
      if (!pts.length) return;
      if (pts.length === 1) st.map.setView(pts[0], 14, { animate: false }); else st.map.fitBounds(pts, { padding: [36, 36], maxZoom: 15, animate: false });
      if (force) { lastView = null; st.restored = false; }
    }
    function drawPins() {
      if (!st.map || st.gone) return;
      st.layer.clearLayers();
      var list = Object.keys(st.pins).map(function (id) { return st.pins[id]; }).sort(function (a, b) { return sortKey(a.job, b.job); });
      spread(list);
      list.forEach(function (p) {
        var j = p.job, label = tt("Map pin for {name}", { name: j.customerName || j.service || "" });
        var m = st.L.marker([p.mlat, p.mlng], { icon: pinIcon(j, p.approx), title: label, alt: label, keyboard: true, riseOnHover: true });
        m.on("add", function () { var e = m.getElement(); if (e) { e.setAttribute("data-job", j.id); e.setAttribute("role", "button"); if (p.approx) e.setAttribute("data-approx", "1"); } });
        m.bindPopup(function () { return popup(j, p); }, { maxWidth: 290, minWidth: 220, className: "hh-popup", autoPanPaddingTopLeft: [20, 60], autoPanPaddingBottomRight: [20, 20] });
        m.addTo(st.layer);
      });
    }
    function renderSummary(jobs, pending, unplaced) {
      var n = Object.keys(st.pins).length, approx = Object.keys(st.pins).filter(function (id) { return st.pins[id].approx; }).length;
      var txt = n === 1 ? tt("{n} job mapped", { n: n }) : tt("{n} jobs mapped", { n: n });
      if (approx) txt += " · " + tt("{n} approximate", { n: approx });
      summary.textContent = txt;
      status.textContent = pending > 0 ? (pending === 1 ? tt("Locating 1 address…") : tt("Locating {n} addresses…", { n: pending })) : "";
      empty.hidden = jobs.length !== 0;
      var rows = [];
      jobs.filter(function (j) { return !st.pins[j.id]; }).forEach(function (j) {
        if (pending > 0 && !unplaced[j.id] && locString(j)) return; // still being located
        var why = locString(j) ? tt("Couldn't find this address on the map.") : tt("No address");
        rows.push(el("article", { class: "card job map-missing-row", "data-missing": j.id },
          el("div", { class: "cust wrap-any" }, j.customerName || j.service || tt("Job")),
          el("div", { class: "meta wrap-any" }, (j.date ? o.fmtDay(j.date) + " · " : "") + why + (locString(j) && j.address ? " — " + j.address : "")),
          el("div", { class: "actions" }, el("button", { type: "button", class: "primary", onclick: function () { o.onOpen(j); } }, tt("Open")))));
      });
      missing.replaceChildren.apply(missing, rows.length ? [el("h2", { class: "sub", id: "map-missing-title" }, tt("Not on the map"))].concat(rows) : []);
    }
    function refresh() {
      renderChips();
      var token = ++st.token, jobs = o.jobs.filter(inFilter).sort(sortKey);
      var keep = {}; jobs.forEach(function (j) { keep[j.id] = 1; });
      Object.keys(st.pins).forEach(function (id) { if (!keep[id]) delete st.pins[id]; });
      var later = [], unplaced = {};
      jobs.forEach(function (j) {
        if (!locString(j)) return;
        var r = resolveNow(j);
        if (r) st.pins[j.id] = { job: j, lat: r.lat, lng: r.lng, approx: r.approx }; else { delete st.pins[j.id]; later.push(j); }
      });
      var firstPaint = !st.restored;
      drawPins(); renderSummary(jobs, later.length, unplaced);
      if (st.map) { if (firstPaint && lastView) { st.map.setView(lastView.c, lastView.z, { animate: false }); st.restored = true; } else if (!st.restored) fitAll(false); }
      var left = later.length;
      later.reduce(function (p, j) {
        return p.then(function () {
          if (st.gone || token !== st.token) return;
          return resolveLater(j).then(function (r) {
            if (st.gone || token !== st.token) return;
            left--;
            if (r) st.pins[j.id] = { job: j, lat: r.lat, lng: r.lng, approx: r.approx }; else unplaced[j.id] = 1;
            drawPins(); renderSummary(jobs, left, unplaced);
            if (!st.restored) fitAll(false);
          });
        });
      }, Promise.resolve());
    }
    function start() {
      renderChips(); refresh();
      offline.hidden = navigator.onLine !== false;
      loadLeaflet().then(function (L) {
        if (st.gone) return;
        st.L = L;
        st.map = L.map(box, { zoomControl: false, zoomSnap: 0.5, attributionControl: true, center: [38.2860, -85.7600], zoom: 11 });
        L.control.zoom({ zoomInTitle: tt("Zoom in"), zoomOutTitle: tt("Zoom out") }).addTo(st.map);
        ["pointerdown", "wheel", "touchstart", "keydown"].forEach(function (ev) { box.addEventListener(ev, function () { st.touched = true; }, { passive: true }); });
        addVoyagerTiles(L, st.map, { maxZoom: 19, contributors: tt("contributors") });
        st.map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener noreferrer">Leaflet</a>');
        st.layer = L.layerGroup().addTo(st.map);
        st.map.on("moveend", function () { var c = st.map.getCenter(); lastView = { c: [c.lat, c.lng], z: st.map.getZoom() }; });
        refresh();
        setTimeout(function () { if (st.map && !st.gone) st.map.invalidateSize(); }, 250);
      }).catch(function () {
        if (st.gone) return;
        box.replaceChildren(el("p", { class: "map-note", id: "map-load-error", role: "alert" }, tt("The map couldn't load. Check your connection and try again.")));
      });
    }
    function destroyView() { st.gone = true; st.token++; try { if (st.map) { st.map.stop(); st.map.off(); st.map.remove(); } } catch (e) {} st.map = null; }
    current = { destroy: destroyView, state: st };
    return { el: root_, start: start, destroy: destroyView };
  }

  root.HHMap = {
    embedSrc: embedSrc, mapsUrl: mapsUrl, dirUrl: dirUrl, locString: locString, validLL: validLL,
    normAddr: normAddr, townOf: townOf, isTownOnly: isTownOnly, townCenter: townCenter, TOWNS: TOWNS,
    resolveNow: resolveNow, resolveLater: resolveLater, cacheGet: cacheGet, cachePut: cachePut,
    createView: createView, destroy: destroy, loadLeaflet: loadLeaflet
  };
})(typeof window !== "undefined" ? window : this);
