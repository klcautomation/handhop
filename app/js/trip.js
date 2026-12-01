/* HandHop Crew — trip distance, out-of-route miles and quiet fuel + avg. insurance estimates ($0, no API, crew app only).
   Lives only inside the signed-in crew app (/app/). Addresses and coordinates never reach a public page.

   Distances: estimated DRIVING miles = straight-line (haversine) miles x 1.25 (an honest road-distance factor; no routing API, no cost).
   Geocoding: shared with map.js (HHMap): job.lat/lng -> localStorage hh_geo_cache_v1 -> polite OSM Nominatim (>= 1.1 s apart, 5-min backoff)
              -> Southern Indiana / Louisville town centers (marked approximate, shown with a "~").
   Fuel price baseline (REAL, not made up): U.S. Energy Information Administration (EIA) weekly retail prices, all taxes included,
              week of 2026-11-30 (released 2026-12-01): Regular gasoline $3.505/gal, On-Highway diesel (all types) $5.474/gal.
              Source: https://www.eia.gov/petroleum/gasdiesel/  (no CORS-safe free JSON feed exists, so this is a dated baseline the contractor can override).
   Settings persist in localStorage hh_trip_settings_v1. User text is only ever placed as text nodes. */
(function (root) {
  "use strict";
  var tt = function (k, v) { return (root.HH_I18N && root.HH_I18N.t) ? root.HH_I18N.t(k, v) : String(k); };

  var ROAD_FACTOR = 1.25;
  var FUEL = { gas: 3.505, diesel: 5.474, asOf: "2026-11-30", source: "EIA", url: "https://www.eia.gov/petroleum/gasdiesel/" };
  var DEFAULTS = { fuel: "gas", mpg: 18, ins: 0.15 };
  var KEY = "hh_trip_settings_v1";
  var NEAR_ZERO = 0.5; // detours under this many miles read as "On route"

  function HM() { return root.HHMap || null; }
  function validLL(lat, lng) { var m = HM(); return m ? m.validLL(lat, lng) : (lat != null && lng != null && isFinite(Number(lat)) && isFinite(Number(lng))); }
  function num(v) { if (v === "" || v == null) return NaN; var n = Number(v); return isFinite(n) ? n : NaN; }

  // ---------- geometry ----------
  function straightMiles(a, b) {
    var R = 3958.8, r = function (x) { return x * Math.PI / 180; }, dLa = r(b.lat - a.lat), dLo = r(b.lng - a.lng);
    var h = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function roadMiles(a, b) { return straightMiles(a, b) * ROAD_FACTOR; }
  function pathMiles(pts) { var s = 0; for (var i = 1; i < pts.length; i++) s += roadMiles(pts[i - 1], pts[i]); return s; }
  // Extra miles to add stop `x` to the route anchor -> s1 -> s2 ... (cheapest insertion; the day ends at the last stop).
  // anchor may be null (then the route is just the stops). Returns null when there are no other stops.
  function detourMiles(anchor, stops, x) {
    if (!x || !stops || !stops.length) return null;
    var pts = (anchor ? [anchor] : []).concat(stops), best = Infinity, i;
    if (pts.length === 1) return roadMiles(pts[0], x);
    for (i = 0; i < pts.length - 1; i++) best = Math.min(best, roadMiles(pts[i], x) + roadMiles(x, pts[i + 1]) - roadMiles(pts[i], pts[i + 1]));
    best = Math.min(best, roadMiles(pts[pts.length - 1], x)); // append after the last stop
    return Math.max(0, best);
  }

  // ---------- settings ----------
  function clean(s) {
    s = s && typeof s === "object" ? s : {};
    var o = { fuel: s.fuel === "diesel" ? "diesel" : "gas", mpg: num(s.mpg), ins: num(s.ins), gasPrice: num(s.gasPrice), dieselPrice: num(s.dieselPrice), office: null };
    if (!(o.mpg >= 1 && o.mpg <= 150)) o.mpg = DEFAULTS.mpg;
    if (!(o.ins >= 0 && o.ins <= 5)) o.ins = DEFAULTS.ins;
    if (!(o.gasPrice > 0 && o.gasPrice < 50)) o.gasPrice = null;
    if (!(o.dieselPrice > 0 && o.dieselPrice < 50)) o.dieselPrice = null;
    var of = s.office;
    if (of && typeof of === "object" && validLL(of.lat, of.lng)) o.office = { address: String(of.address || "").slice(0, 200), lat: Number(of.lat), lng: Number(of.lng), approx: !!of.approx };
    return o;
  }
  function load() { try { return clean(JSON.parse(root.localStorage.getItem(KEY) || "null")); } catch (e) { return clean(null); } }
  function save(s) { s = clean(s); try { root.localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} return s; }
  function patch(p) { var s = load(), k; for (k in p) if (Object.prototype.hasOwnProperty.call(p, k)) s[k] = p[k]; return save(s); }
  function priceInUse(s) {
    s = s || load();
    var own = s.fuel === "diesel" ? s.dieselPrice : s.gasPrice;
    return own != null ? own : (s.fuel === "diesel" ? FUEL.diesel : FUEL.gas);
  }
  function priceFor(s, kind) { var own = kind === "diesel" ? s.dieselPrice : s.gasPrice; return own != null ? own : FUEL[kind]; }

  // ---------- costs ----------
  function fuelCost(miles, s) { s = s || load(); return (miles / s.mpg) * priceInUse(s); }
  function insCost(miles, s) { s = s || load(); return miles * s.ins; }
  function money(n) { return "$" + (Math.round(n * 100) / 100).toFixed(2); }
  function mi(n) { return (Math.round(n * 10) / 10).toFixed(1); }

  // ---------- locating jobs (shared $0 geocoder) ----------
  var memo = {}; // jobId|address -> { lat, lng, approx } | { none: true }
  function keyOf(j) { return String(j.id) + "|" + String(j.address || "") + "|" + String(j.lat) + "," + String(j.lng); }
  function posNow(j) {
    var k = keyOf(j), m = memo[k]; if (m) return m.none ? null : m;
    var h = HM(); if (!h) return null;
    var r = h.resolveNow(j); if (r) { memo[k] = r; return r; }
    return null;
  }
  // geocode every job that has an address but no position yet; calls onEach(job, pos|null) as each finishes. Resolves when all done.
  function locateJobs(jobs, onEach) {
    var h = HM(); if (!h) return Promise.resolve();
    var todo = jobs.filter(function (j) { return !posNow(j) && !(memo[keyOf(j)] && memo[keyOf(j)].none) && j.address && String(j.address).trim(); });
    return todo.reduce(function (p, j) {
      return p.then(function () {
        return h.resolveLater(j).then(function (r) {
          memo[keyOf(j)] = r || { none: true };
          if (onEach) onEach(j, r || null);
        }, function () { memo[keyOf(j)] = { none: true }; if (onEach) onEach(j, null); });
      });
    }, Promise.resolve());
  }
  function isUnresolved(j) { var m = memo[keyOf(j)]; return !!(m && m.none) || !(j.address && String(j.address).trim()) && !posNow(j); }
  function pendingJobs(jobs) { return jobs.filter(function (j) { var m = memo[keyOf(j)]; return !posNow(j) && !(m && m.none) && j.address && String(j.address).trim(); }); }
  // geocode a free-typed office address: { lat, lng, approx } or null
  function geocodeAddress(address) {
    var h = HM(), a = String(address || "").trim(); if (!h || !a) return Promise.resolve(null);
    return h.resolveLater({ id: "office", address: a });
  }

  // ---------- compute the quiet lines for one job ----------
  var CLOSED = { done: 1, cancelled: 1, declined: 1 };
  // opts: { here:{lat,lng}|null, settings, todayJobs:[job], today:"YYYY-MM-DD" }
  function stopsFor(j, todayJobs) {
    return (todayJobs || []).filter(function (o) { return o && o.id !== j.id && !CLOSED[o.status]; })
      .sort(function (a, b) { return String(a.start || "99:99").localeCompare(String(b.start || "99:99")); })
      .map(function (o) { return posNow(o); }).filter(Boolean);
  }
  function compute(j, opts) {
    opts = opts || {};
    var pos = posNow(j); if (!pos) return null;
    var s = opts.settings || load(), here = opts.here && validLL(opts.here.lat, opts.here.lng) ? opts.here : null;
    var out = { approx: !!pos.approx, fromYou: null, fromOffice: null, detour: null, onRoute: false, round: null, cost: null, kind: null };
    if (here) out.fromYou = roadMiles(here, pos);
    if (s.office) out.fromOffice = roadMiles(s.office, pos);
    var anchor = here || s.office || null;
    var stops = stopsFor(j, opts.todayJobs);
    if (stops.length) {
      var d = detourMiles(anchor, stops, pos);
      if (d != null) { out.detour = d; out.onRoute = d < NEAR_ZERO; }
    }
    var base = out.fromYou != null ? out.fromYou : out.fromOffice;
    if (out.detour != null) { out.kind = "detour"; out.cost = { miles: out.detour, fuel: fuelCost(out.detour, s), ins: insCost(out.detour, s) }; }
    else if (base != null) { out.kind = "round"; out.round = base * 2; out.cost = { miles: out.round, fuel: fuelCost(out.round, s), ins: insCost(out.round, s) }; }
    return out;
  }
  function distanceText(c) {
    var parts = [], a = c.approx ? "~" : "";
    if (c.fromYou != null) parts.push(tt("{mi} mi from you", { mi: a + mi(c.fromYou) }));
    if (c.fromOffice != null) parts.push(tt("{mi} mi from office", { mi: a + mi(c.fromOffice) }));
    if (c.detour != null) parts.push(c.onRoute ? tt("On route (+{mi} mi)", { mi: mi(c.detour) }) : tt("+{mi} mi out of route", { mi: a + mi(c.detour) }));
    return parts.join(" · ");
  }
  function costText(c) {
    if (!c.cost) return "";
    var v = { fuel: "~" + money(c.cost.fuel), ins: "~" + money(c.cost.ins) };
    return c.kind === "detour" ? tt("Est. detour: {fuel} fuel · {ins} avg. ins.", v) : tt("Est. round-trip: {fuel} fuel · {ins} avg. ins.", v);
  }
  function el(tag, attrs, text) {
    var n = document.createElement(tag), a = attrs || {};
    Object.keys(a).forEach(function (k) { if (a[k] != null && a[k] !== false) n.setAttribute(k, a[k]); });
    if (text != null) n.textContent = text;
    return n;
  }
  // DOM block (two quiet muted lines) or null when no distance applies. Always plain text nodes.
  function lines(j, opts) {
    var c = compute(j, opts); if (!c) return null;
    var dist = distanceText(c), cost = costText(c);
    if (!dist && !cost) return null;
    var box = el("div", { class: "trip-lines", "data-trip": String(j.id) });
    if (dist) box.append(el("p", { class: "trip-dist", "data-trip-dist": "" }, dist));
    if (cost) box.append(el("p", { class: "trip-cost", "data-trip-cost": "" }, cost));
    return box;
  }

  // ---------- GPS ----------
  function geoGranted() {
    try {
      if (!root.navigator || !root.navigator.permissions || !root.navigator.permissions.query) return Promise.resolve(false);
      return root.navigator.permissions.query({ name: "geolocation" }).then(function (r) { return r.state === "granted"; }, function () { return false; });
    } catch (e) { return Promise.resolve(false); }
  }

  root.HHTrip = {
    ROAD_FACTOR: ROAD_FACTOR, FUEL: FUEL, DEFAULTS: DEFAULTS, KEY: KEY, NEAR_ZERO: NEAR_ZERO,
    straightMiles: straightMiles, roadMiles: roadMiles, pathMiles: pathMiles, detourMiles: detourMiles,
    load: load, save: save, patch: patch, clean: clean, priceInUse: priceInUse, priceFor: priceFor,
    fuelCost: fuelCost, insCost: insCost, money: money, mi: mi,
    posNow: posNow, locateJobs: locateJobs, pendingJobs: pendingJobs, isUnresolved: isUnresolved, geocodeAddress: geocodeAddress,
    compute: compute, distanceText: distanceText, costText: costText, lines: lines, geoGranted: geoGranted
  };
})(typeof window !== "undefined" ? window : this);
