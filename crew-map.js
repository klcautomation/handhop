/* HandHop public Live Crew Map (Phase 10, public home-page section Dec 2026).
 * Data: the anon RPC hh_list_public_crew_map (crew name, trade, general area, window only). If that RPC is not
 * available yet, it falls back to the public open-slots list the page already loads.
 * Plots ONLY real crews as approximate
 * 22-mile service zones centered on a town/ZIP center. It never shows or stores a
 * street address, exact pin, name, phone, or email, and makes ZERO geocoding calls:
 * the town/ZIP centers below are built in. Leaflet + OpenStreetMap tiles, $0.
 */
(function () {
  "use strict";

  var RADIUS_MILES = 22;
  var RADIUS_M = 35405.568; // 22 * 1609.344 meters
  var CENTER = [38.285, -85.745];
  var ZOOM = 9;
  var GREEN = "#15803d";
  var TERRA = "#a33b20";
  var TILE_URL = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
  var TILE_FALLBACK = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
  var LEAFLET_JS = "./app/vendor/leaflet/leaflet.js";
  var LEAFLET_CSS = "./app/vendor/leaflet/leaflet.css";
  var LOUISVILLE = [38.2527, -85.7585];

  /* ---------- Built-in town / ZIP centers (approximate, no network) ---------- */
  var ZIPS = {
    "47130": [38.2776, -85.7372], "47131": [38.2776, -85.7372],
    "47129": [38.2965, -85.7599],
    "47150": [38.2856, -85.8241], "47151": [38.2856, -85.8241],
    "47172": [38.3995, -85.7552],
    "47111": [38.4509, -85.6699],
    "47119": [38.3264, -85.8886],
    "47122": [38.2950, -85.9764],
    "47112": [38.2120, -86.1219],
    "47126": [38.5384, -85.7677],
    "47124": [38.3708, -85.9873],
    "47136": [38.2325, -86.0200],
    "40202": [38.2527, -85.7490], "40203": [38.2371, -85.7708],
    "40204": [38.2420, -85.7080], "40205": [38.2310, -85.6750],
    "40206": [38.2650, -85.6840], "40207": [38.2580, -85.6370],
    "40208": [38.2150, -85.7600], "40209": [38.2050, -85.7300],
    "40210": [38.2390, -85.8020], "40211": [38.2560, -85.8120],
    "40212": [38.2740, -85.8130], "40213": [38.1830, -85.7000],
    "40214": [38.1530, -85.7840], "40215": [38.1950, -85.7780],
    "40216": [38.1830, -85.8300], "40217": [38.2180, -85.7330],
    "40218": [38.1960, -85.6600], "40219": [38.1480, -85.7000],
    "40220": [38.2000, -85.6250], "40222": [38.2770, -85.5990],
    "40223": [38.2570, -85.5330], "40228": [38.1370, -85.6190],
    "40229": [38.0900, -85.6980], "40241": [38.3200, -85.5890],
    "40242": [38.2910, -85.5960], "40243": [38.2380, -85.5010],
    "40245": [38.2380, -85.4490], "40258": [38.1360, -85.8570],
    "40272": [38.1020, -85.8580], "40291": [38.1700, -85.5380],
    "40299": [38.1900, -85.5100],
    "40059": [38.3450, -85.6130],
    "40014": [38.3290, -85.4770],
    "40023": [38.1700, -85.4300]
  };

  var TOWNS = [
    ["jeffersonville", [38.2776, -85.7372]],
    ["clarksville", [38.2965, -85.7599]],
    ["new albany", [38.2856, -85.8241]],
    ["sellersburg", [38.3995, -85.7552]],
    ["charlestown", [38.4509, -85.6699]],
    ["floyds knobs", [38.3264, -85.8886]],
    ["georgetown", [38.2950, -85.9764]],
    ["corydon", [38.2120, -86.1219]],
    ["henryville", [38.5384, -85.7677]],
    ["greenville", [38.3708, -85.9873]],
    ["lyndon", [38.2770, -85.5990]],
    ["st. matthews", [38.2580, -85.6370]],
    ["st matthews", [38.2580, -85.6370]],
    ["saint matthews", [38.2580, -85.6370]],
    ["highlands", [38.2420, -85.7080]],
    ["middletown", [38.2380, -85.5010]],
    ["prospect", [38.3450, -85.6130]],
    ["anchorage", [38.2570, -85.5330]],
    ["crestwood", [38.3290, -85.4770]],
    ["jeffersontown", [38.1940, -85.5640]],
    ["okolona", [38.1430, -85.6900]],
    ["fern creek", [38.1600, -85.5860]],
    ["shively", [38.1990, -85.8160]],
    ["pleasure ridge park", [38.1470, -85.8570]],
    ["valley station", [38.1100, -85.8660]],
    ["louisville", LOUISVILLE]
  ];

  function norm(s) {
    var x = String(s == null ? "" : s);
    try { x = x.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); } catch (e) { /* old browser */ }
    return x.toLowerCase();
  }

  /* Returns { key, center } or null. Never uses anything but ZIP / town names. */
  function resolveLocation(area) {
    var text = norm(area);
    var zips = text.match(/\b(?:40|47)\d{3}\b/g) || [];
    for (var i = 0; i < zips.length; i++) {
      if (ZIPS[zips[i]]) return { key: "zip:" + zips[i], center: ZIPS[zips[i]] };
    }
    for (var j = 0; j < TOWNS.length; j++) {
      var name = TOWNS[j][0];
      var re = new RegExp("(^|[^a-z])" + name.replace(/[.]/g, "\\.") + "([^a-z]|$)");
      if (re.test(text)) return { key: "town:" + name, center: TOWNS[j][1] };
    }
    for (var k = 0; k < zips.length; k++) {
      if (/^402\d\d$/.test(zips[k])) return { key: "zip:" + zips[k], center: LOUISVILLE };
    }
    for (var m = 0; m < zips.length; m++) {
      if (/^471\d\d$/.test(zips[m])) return { key: "zip:" + zips[m], center: ZIPS["47130"] };
    }
    return null;
  }

  /* ---------- Trades ---------- */
  var TRADES = ["handyman", "gutters", "cleaning", "yard", "property", "hauling", "moving", "mechanics", "roofing", "concrete", "fence"];
  var TRADE_LABEL = {
    handyman: "Handyman", gutters: "Gutters", cleaning: "Cleaning",
    yard: "Yard work", property: "Property maintenance",
    hauling: "Hauling & Junk Removal", moving: "Local Moving & Delivery",
    mechanics: "Mechanics / Mobile Mechanics", roofing: "Roofing",
    concrete: "Concrete", fence: "Fence Building"
  };
  var TRADE_RE = {
    handyman: /handyman|odd jobs?|home repairs?|small repairs?/,
    gutters: /gutter/,
    cleaning: /\bclean(ing|ers?)?\b|\bhousekeeping\b|\bmaid\b/,
    yard: /\byard\b|\blawn\b|\bmow(ing)?\b|\bleaf\b|\bleaves\b|landscap|mulch/,
    property: /property maintenance|\bmaintenance\b|turnover|\blandlord\b|\brentals?\b/,
    hauling: /\bhaul(ing|-?away)?\b|junk|clean-?outs?|debris removal/,
    moving: /\bmov(ing|ers?)\b|\bdeliver(y|ies)\b|pickup and delivery|furniture/,
    mechanics: /mobile mechanics?|\bmechanics?\b|auto repairs?|car repairs?|vehicle repairs?|\bmec[aá]nic/,
    roofing: /roofers?|\broofing\b|\broofs?\b|shingles?|\btechos?\b/,
    concrete: /concrete|flatwork|\bcement\b|\bconcreto\b|driveway pour|slab work/,
    fence: /\bfenc(e|es|ing)\b|\bcercas?\b/
  };

  function tradesOf(slot) {
    var found = {};
    var explicit = slot.trade;
    var list = Array.isArray(explicit) ? explicit : (explicit ? String(explicit).split(/[,/|;]/) : []);
    list.forEach(function (x) {
      var v = norm(x).trim();
      if (!v) return;
      TRADES.forEach(function (id) { if (TRADE_RE[id].test(v)) found[id] = true; });
    });
    if (!Object.keys(found).length) {
      var hay = norm(slot.description);
      TRADES.forEach(function (id) { if (TRADE_RE[id].test(hay)) found[id] = true; });
    }
    return TRADES.filter(function (id) { return found[id]; });
  }

  /* ---------- Helpers ---------- */
  function t(key, vars) {
    return (window.HH_I18N && window.HH_I18N.t) ? window.HH_I18N.t(key, vars) : String(key).replace(/\{(\w+)\}/g, function (_, k) { return vars && vars[k] != null ? vars[k] : ""; });
  }
  function lang() { return (window.HH_I18N && window.HH_I18N.getLang && window.HH_I18N.getLang()) || "en"; }
  function $(sel) { return document.querySelector(sel); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function todayStr() {
    var d = new Date();
    function p(n) { return (n < 10 ? "0" : "") + n; }
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }
  var STREET_RE = /\d+\s+(?:[a-z0-9.'-]+\s+){0,3}(?:st|street|ave|avenue|rd|road|dr|drive|ln|lane|blvd|boulevard|ct|court|way|pl|place|pike|hwy|highway|cir|circle|pkwy|parkway)\b\.?/i;
  var PII_RE = /@|\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b|\b\d{10}\b|https?:\/\//i;

  /* Public label for a slot: town / ZIP only. Anything street-like or contact-like is dropped. */
  function safeArea(slot, loc) {
    var raw = String(slot.area || "").trim();
    if (raw && !STREET_RE.test(raw) && !PII_RE.test(raw)) return raw;
    var zip = (raw.match(/\b(?:40|47)\d{3}\b/) || [])[0] || "";
    var text = norm(raw);
    var name = "";
    for (var i = 0; i < TOWNS.length && !name; i++) {
      var re = new RegExp("(^|[^a-z])" + TOWNS[i][0].replace(/[.]/g, "\\.") + "([^a-z]|$)");
      if (re.test(text)) name = TOWNS[i][0].replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); });
    }
    if (!name && /^40\d{3}$/.test(zip)) name = "Louisville";
    return (name + (zip ? " " + zip : "")).trim() || "Louisville";
  }
  function safeName(n) {
    var raw = String(n || "").replace(/\s+/g, " ").trim();
    if (!raw || raw.length > 60 || PII_RE.test(raw) || STREET_RE.test(raw)) return "";
    return raw;
  }
  /* Spanish clock article: "la 1:00 PM", "las 2:00 PM". English ignores {art}. */
  function timeArt(time) { return /^\s*1(?::\d{2})?\s*([ap]\.?m\.?)?\s*$/i.test(String(time || "")) ? "la" : "las"; }
  function windowParts(w) {
    var raw = String(w || "").trim();
    if (!raw || PII_RE.test(raw) || STREET_RE.test(raw)) return { kind: "", raw: "" };
    var m;
    if ((m = raw.match(/^open after\s+(.+)$/i))) return { kind: "after", time: m[1], raw: raw };
    if ((m = raw.match(/^open before\s+(.+)$/i))) return { kind: "before", time: m[1], raw: raw };
    if (/^open all day$/i.test(raw)) return { kind: "allday", raw: raw };
    return { kind: "raw", raw: raw };
  }
  function safeWindow(w) {
    var p = windowParts(w);
    if (p.kind === "after") return t("Open after {time}", { time: p.time, art: timeArt(p.time) });
    if (p.kind === "before") return t("Open before {time}", { time: p.time, art: timeArt(p.time) });
    if (p.kind === "allday") return t("Open all day");
    return p.raw;
  }
  /* Green (available today) status tag. One message, no clash: "Available from 2:00 PM", not "Crew available" next to
   * "Open after 2:00 PM" (Dec 10, 2026 health check). */
  function liveStatus(p) {
    if (p.kind === "after") return t("Available from {time}", { time: p.time, art: timeArt(p.time) });
    if (p.kind === "before") return t("Available until {time}", { time: p.time, art: timeArt(p.time) });
    if (p.kind === "allday") return t("Available all day");
    return t("Crew available");
  }
  function dateLabel(slot) {
    var m = String(slot.date || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return slot.when || "";
    return new Date(+m[1], +m[2] - 1, +m[3], 12).toLocaleDateString(lang() === "es" ? "es-US" : "en-US", { weekday: "short", month: "short", day: "numeric" });
  }
  function isLive(slot) {
    if (slot.live === true) return true;
    return !!slot.date && slot.date === todayStr();
  }

  /* ---------- State ---------- */
  var state = {
    slots: [],
    filter: "all",
    map: null,
    layer: null,
    zones: [],
    shown: 0,
    liveShown: 0,
    openKey: null,
    leafletPromise: null,
    source: "fallback",
    idleLayer: null,
    locked: false
  };

  function entries() {
    var out = [];
    state.slots.forEach(function (slot) {
      var loc = resolveLocation(slot.area);
      if (!loc) return;
      var trades = tradesOf(slot);
      out.push({ slot: slot, loc: loc, trades: trades, live: isLive(slot), area: safeArea(slot, loc) });
    });
    return out;
  }

  function visibleEntries() {
    var all = entries();
    if (state.filter === "all") return all;
    return all.filter(function (e) { return e.trades.indexOf(state.filter) !== -1; });
  }

  /* ---------- Popup ---------- */
  function ctaHref(slot, area) {
    var id = String(slot.id || "");
    var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    var code = slot.slot_code || "";
    var q = [];
    if (UUID.test(id)) q.push("slot=" + encodeURIComponent(id.toLowerCase()));
    else if (code) q.push("slot=" + encodeURIComponent(code));
    q.push("area=" + encodeURIComponent(area));
    return "./post-a-job/?" + q.join("&");
  }

  /* Town name for popup copy: the resolved town, else the public area label without a ZIP. */
  function townOf(entry) {
    var key = entry.loc && entry.loc.key ? String(entry.loc.key) : "";
    if (key.indexOf("town:") === 0) return key.slice(5).replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); });
    var area = String(entry.area || "").replace(/\b\d{5}\b/g, "").replace(/\s+/g, " ").trim();
    return area || "Louisville";
  }

  function crewBlock(entry) {
    var slot = entry.slot;
    var box = el("div", "crew-pop-crew");
    var head = el("div", "crew-pop-head");
    var wp = windowParts(slot.window);
    head.appendChild(el("span", "crew-pop-status " + (entry.live ? "is-live" : "is-week"), entry.live ? liveStatus(wp) : t("On a job nearby")));
    (entry.trades.length ? entry.trades : [null]).forEach(function (id) {
      head.appendChild(el("span", "crew-pop-trade", id ? t(TRADE_LABEL[id]) : t("Local crew")));
    });
    box.appendChild(head);
    var cname = safeName(slot.crew_name);
    if (cname) box.appendChild(el("p", "crew-pop-name", cname));
    /* Green tags already carry the time; only an unusual free-text window stays on the area line. */
    var win = entry.live ? (wp.kind === "raw" ? wp.raw : "") : safeWindow(slot.window);
    var line = entry.area + (win ? " · " + win : "");
    box.appendChild(el("p", "crew-pop-area", line));
    if (!entry.live) {
      var dl = dateLabel(slot);
      if (dl) box.appendChild(el("p", "crew-pop-date", dl));
    }
    var n = slot.review_count;
    var avg = slot.review_avg;
    if (n >= 1 && avg != null && isFinite(Number(avg))) {
      box.appendChild(el("p", "crew-pop-review", t(n === 1 ? "★ {avg} · {n} HandHop Verified review" : "★ {avg} · {n} HandHop Verified reviews", { avg: Number(avg).toFixed(1), n: n })));
    }
    if (!entry.live) {
      var town = townOf(entry);
      box.appendChild(el("p", "crew-pop-busy-msg", t("A local crew is working near {Town} right now. Post your job free and they'll grab it when they finish.", { Town: town })));
    }
    box.appendChild(el("p", "crew-pop-zone", t("22-mile service zone · no trip charge")));
    var a = el("a", "btn btn-primary crew-pop-cta", t("Grab this nearby crew"));
    a.href = ctaHref(slot, entry.area);
    box.appendChild(a);
    return box;
  }

  function popupFor(group) {
    var wrap = el("div", "crew-pop");
    group.forEach(function (entry) { wrap.appendChild(crewBlock(entry)); });
    return wrap;
  }

  /* ---------- Chrome (chips / count / notes) ---------- */
  function renderChrome(vis, total) {
    var chips = document.querySelectorAll("#crew-map-chips [data-crew-trade]");
    Array.prototype.forEach.call(chips, function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-crew-trade") === state.filter ? "true" : "false");
    });
    var live = vis.filter(function (e) { return e.live; }).length;
    state.shown = vis.length;
    state.liveShown = live;
    var count = $("#crew-map-count");
    if (count) {
      count.textContent = total ? t("Crews shown: {n} · Available now: {live}", { n: vis.length, live: live }) : "";
      count.hidden = !total;
      count.setAttribute("data-count", String(vis.length));
    }
    var empty = $("#crew-map-empty");
    if (empty) {
      empty.hidden = !!total;
    }
    /* Only offer trade chips that have a crew right now, and only when there is something to filter. */
    var present = {};
    entries().forEach(function (e) { e.trades.forEach(function (id) { present[id] = true; }); });
    var presentN = Object.keys(present).length;
    Array.prototype.forEach.call(chips, function (b) {
      var id = b.getAttribute("data-crew-trade");
      b.hidden = id !== "all" && !present[id];
    });
    var chipsBox = $("#crew-map-chips");
    if (chipsBox) chipsBox.hidden = !total || presentN < 2;
    if (chipsBox && !chipsBox.hidden) setTimeout(syncChipFade, 0);
    var none = $("#crew-map-nomatch");
    if (none) none.hidden = !(total && !vis.length);
    var root = $("#crew-map");
    if (root) root.setAttribute("data-empty", total ? "0" : "1");
  }

  /* Phones: keep popups inside the map. Leaflet sizes the popup from min/maxWidth, so cap both to the map width. */
  function popupOpts(maxW, minW, extra) {
    var cw = 0;
    try { cw = state.map ? state.map.getSize().x : 0; } catch (e) { cw = 0; }
    var phone = false;
    try { phone = !!(window.matchMedia && window.matchMedia("(max-width: 480px)").matches); } catch (e) { /* ignore */ }
    var want = phone ? Math.min(maxW, 212) : maxW; // content width; wrapper adds ~26px, so the popup is about 238px
    /* wrapper adds ~28px to the content width, so leave room for it plus 12px of map on each side */
    var cap = cw ? Math.max(150, cw - (phone ? 52 : 44)) : want;
    var o = {
      maxWidth: Math.min(want, cap), minWidth: Math.min(phone ? 180 : minW, cap), autoPan: true, keepInView: false,
      autoPanPaddingTopLeft: [12, 12], autoPanPaddingBottomRight: [12, 44], className: "crew-popup hh-crew-popup"
    };
    if (extra) Object.keys(extra).forEach(function (k) { o[k] = extra[k]; });
    return o;
  }

  /* ---------- Map layers ---------- */
  function renderLayers(vis) {
    state.zones = [];
    if (!state.map || !state.layer) return;
    state.reflowing = true;
    state.layer.clearLayers();
    state.reflowing = false;
    var groups = {};
    var order = [];
    vis.forEach(function (e) {
      if (!groups[e.loc.key]) { groups[e.loc.key] = []; order.push(e.loc.key); }
      groups[e.loc.key].push(e);
    });
    var reopen = null;
    order.forEach(function (key) {
      var group = groups[key];
      var center = group[0].loc.center;
      var live = group.some(function (e) { return e.live; });
      var cls = live ? "hh-zone hh-zone-live" : "hh-zone hh-zone-week";
      var circle = L.circle(center, live
        ? { radius: RADIUS_M, color: GREEN, weight: 2, fillColor: GREEN, fillOpacity: 0.10, opacity: 0.85, className: cls }
        : { radius: RADIUS_M, color: TERRA, weight: 1.5, dashArray: "5 6", fillColor: TERRA, fillOpacity: 0.08, opacity: 0.85, className: cls });
      var icon = L.divIcon({
        className: "hh-crew-dot " + (live ? "hh-crew-dot-live" : "hh-crew-dot-week"),
        html: "<span></span>",
        iconSize: [44, 44],
        iconAnchor: [22, 22],
        popupAnchor: [0, -12]
      });
      var marker = L.marker(center, { icon: icon, keyboard: true, title: group[0].area, alt: group[0].area, riseOnHover: true });
      marker.bindPopup(popupFor(group), popupOpts(245, 210));
      marker.on("popupopen", function () { state.openKey = key; });
      marker.on("popupclose", function () { if (state.openKey === key && !state.reflowing) state.openKey = null; });
      circle.on("click", function () { marker.openPopup(); });
      circle.addTo(state.layer);
      marker.addTo(state.layer);
      state.zones.push({
        key: key,
        status: live ? "live" : "week",
        radius: circle.getRadius(),
        center: center.slice(),
        crews: group.length
      });
      if (state.openKey === key) reopen = marker;
    });
    if (reopen) {
      state.reflowing = true;
      reopen.openPopup();
      state.reflowing = false;
    }
  }

  /* Empty state: soft pulsing dots on the towns HandHop serves, so the map never looks dead. Tap one to post a job there. */
  var IDLE_TOWNS = [
    ["Louisville", [38.2527, -85.7585]],
    ["Jeffersonville", [38.2776, -85.7372]],
    ["New Albany", [38.2856, -85.8241]],
    ["Clarksville", [38.2965, -85.7599]],
    ["Charlestown", [38.4509, -85.6699]],
    ["Sellersburg", [38.3995, -85.7552]]
  ];
  function renderIdle(show) {
    if (!state.map) return;
    if (!state.idleLayer) state.idleLayer = L.layerGroup().addTo(state.map);
    state.idleLayer.clearLayers();
    if (!show) return;
    IDLE_TOWNS.forEach(function (tw) {
      var icon = L.divIcon({ className: "hh-idle-dot", html: "<span></span>", iconSize: [44, 44], iconAnchor: [22, 22], popupAnchor: [0, -11] });
      var m = L.marker(tw[1], { icon: icon, keyboard: true, title: tw[0], alt: tw[0] });
      var box = el("div", "crew-pop");
      box.appendChild(el("p", "crew-pop-town", tw[0]));
      var idleHead = el("div", "crew-pop-head crew-pop-head-center");
      idleHead.appendChild(el("span", "crew-pop-status is-live", t("Crew available")));
      box.appendChild(idleHead);
      box.appendChild(el("p", "crew-pop-idle-msg", t("A local crew is available in {Town}. Post your job free and they'll grab it.", { Town: tw[0] })));
      var a = el("a", "btn btn-primary crew-pop-cta", t("Post a job free"));
      a.href = "./post-a-job/?area=" + encodeURIComponent(tw[0]);
      box.appendChild(a);
      m.bindPopup(box, popupOpts(245, 190));
      m.addTo(state.idleLayer);
    });
  }

  function render() {
    var all = entries();
    if (state.filter !== "all" && !all.some(function (e) { return e.trades.indexOf(state.filter) !== -1; })) state.filter = "all";
    var vis = visibleEntries();
    renderChrome(vis, all.length);
    renderLayers(vis);
    renderIdle(!all.length);
    if (!all.length) fitIdle();
    else if (state.idleFitted && state.map) { state.idleFitted = false; state.map.setView(CENTER, ZOOM, { animate: false }); }
  }
  /* Empty state: keep the town dots in the upper part of the map, clear of the message card. */
  function fitIdle() {
    if (!state.map || state.idleFitted) return;
    state.idleFitted = true;
    var pad = 24;
    var pts = IDLE_TOWNS.map(function (tw) { return tw[1]; });
    try { state.map.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [24, 24], paddingBottomRight: [24, pad], maxZoom: 10, animate: false }); } catch (e) { /* keep default view */ }
    /* Phones: the compact touch chip sits low in the map, so nudge the view up a little to keep the Louisville /
       Jeffersonville dots and labels above it. */
    try { if (window.matchMedia && window.matchMedia("(max-width: 480px)").matches) state.map.panBy([0, 26], { animate: false }); } catch (e) { /* ignore */ }
  }

  /* ---------- Leaflet loading ---------- */
  function loadLeaflet() {
    if (window.L && window.L.map) return Promise.resolve();
    if (state.leafletPromise) return state.leafletPromise;
    state.leafletPromise = new Promise(function (resolve, reject) {
      var css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = LEAFLET_CSS;
      document.head.appendChild(css);
      var s = document.createElement("script");
      s.src = LEAFLET_JS;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error("leaflet")); };
      document.head.appendChild(s);
    });
    return state.leafletPromise;
  }

  /* Phones: the page keeps scrolling when a finger lands on the map. One tap on the pill turns on pan + pinch;
   * touching anywhere outside the map turns it back off, so it is never a scroll trap. */
  function isTouch() {
    try { return !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches); } catch (e) { return false; }
  }
  function setLocked(map, locked) {
    state.locked = locked;
    var btn = $("#crew-map-unlock");
    var canvas = $("#crew-map-canvas");
    if (locked) { map.dragging.disable(); if (map.touchZoom) map.touchZoom.disable(); }
    else { map.dragging.enable(); if (map.touchZoom) map.touchZoom.enable(); }
    if (btn) btn.hidden = !locked;
    if (canvas) canvas.setAttribute("data-locked", locked ? "1" : "0");
  }
  function bindUnlock(map) {
    if (!isTouch()) return;
    var btn = $("#crew-map-unlock");
    if (!btn) return;
    setLocked(map, true);
    btn.addEventListener("click", function () { setLocked(map, false); });
    document.addEventListener("touchstart", function (e) {
      if (state.locked) return;
      var stage = e.target && e.target.closest && e.target.closest(".crew-map-stage");
      if (!stage) setLocked(map, true);
    }, { passive: true });
  }

  function initMap() {
    var canvas = $("#crew-map-canvas");
    if (!canvas || state.map) return Promise.resolve();
    return loadLeaflet().then(function () {
      if (state.map) return;
      var map = L.map(canvas, {
        center: CENTER,
        zoom: ZOOM,
        minZoom: 7,
        maxZoom: 13,
        scrollWheelZoom: false,
        zoomSnap: 0.5,
        zoomControl: false,
        attributionControl: true
      });
      var attrOsm = "&copy; <a href=\"https://www.openstreetmap.org/copyright\" target=\"_blank\" rel=\"noopener\">OpenStreetMap</a> contributors";
      // {s}.tile.openstreetmap.org matches /app/ CSP; bare host is the fallback (also in img-src).
      var osm = L.tileLayer(TILE_URL, { maxZoom: 18, subdomains: "abc", attribution: attrOsm });
      var osmBare = L.tileLayer(TILE_FALLBACK, { maxZoom: 18, attribution: attrOsm });
      var fellBack = false;
      osm.on("tileerror", function () {
        if (fellBack || !map.hasLayer(osm)) return;
        fellBack = true;
        try { map.removeLayer(osm); } catch (e) {}
        osmBare.addTo(map);
      });
      osm.addTo(map);
      L.control.zoom({ position: "topright" }).addTo(map);
      state.map = map;
      state.layer = L.layerGroup().addTo(map);
      bindUnlock(map);
      map.on("popupopen", function () {
        canvas.setAttribute("data-popup", "1");
        /* iOS Safari can scroll the page sideways when a popup opens or gets focus. Snap it back. */
        if (window.scrollX) window.scrollTo({ left: 0, top: window.scrollY, behavior: "instant" });
        setTimeout(function () { if (window.scrollX) window.scrollTo({ left: 0, top: window.scrollY, behavior: "instant" }); }, 350);
      });
      map.on("popupclose", function () { canvas.removeAttribute("data-popup"); });
      canvas.setAttribute("data-ready", "1");
      render();
      if (window.ResizeObserver) {
        try { new ResizeObserver(function () { map.invalidateSize(); }).observe(canvas); } catch (e) { /* ignore */ }
      }
      window.addEventListener("resize", function () { map.invalidateSize(); });
    }).catch(function () {
      canvas.setAttribute("data-failed", "1");
      var note = $("#crew-map-offline");
      if (note) note.hidden = false;
    });
  }

  /* ---------- Wiring ---------- */
  function setSlots(slots) {
    state.slots = Array.isArray(slots) ? slots.slice() : [];
    render();
  }

  function bindChips() {
    var box = $("#crew-map-chips");
    if (!box || box.dataset.bound) return;
    box.dataset.bound = "1";
    box.addEventListener("click", function (e) {
      var b = e.target && e.target.closest && e.target.closest("[data-crew-trade]");
      if (!b) return;
      state.filter = b.getAttribute("data-crew-trade") || "all";
      state.openKey = null;
      render();
    });
  }

  /* Public-safe feed: crew name, trade, general area, window. No phone, note, or exact location. */
  function fromRpc(row) {
    if (!row || typeof row !== "object") return null;
    var area = String(row.area_label || "").trim();
    var zip = String(row.zip || "").trim();
    if (zip && area.indexOf(zip) === -1) area = (area + " " + zip).trim();
    if (!area) return null;
    return {
      id: row.id,
      date: row.slot_date || "",
      area: area,
      window: row.window_label || "",
      trade: row.trade || "",
      crew_name: row.crew_name || "",
      live: row.is_today === true,
      review_count: Math.max(0, parseInt(row.review_count, 10) || 0),
      review_avg: row.review_avg == null ? null : Number(row.review_avg)
    };
  }
  function readConfig() {
    return fetch("/app/config.js", { cache: "no-cache" })
      .then(function (res) { return res && res.ok ? res.text() : Promise.reject(new Error("cfg")); })
      .then(function (txt) {
        var url = (txt.match(/supabaseUrl:\s*"([^"]+)"/) || [])[1];
        var key = (txt.match(/supabaseAnonKey:\s*"([^"]+)"/) || [])[1];
        if (!url || !key || !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)) throw new Error("cfg");
        return { url: url, key: key };
      });
  }
  function loadCrews() {
    var feed = readConfig().then(function (cfg) {
      return fetch(cfg.url + "/rest/v1/rpc/hh_list_public_crew_map", {
        method: "POST",
        cache: "no-cache",
        headers: { apikey: cfg.key, Authorization: "Bearer " + cfg.key, "Content-Type": "application/json", Accept: "application/json" },
        body: "{}"
      });
    }).then(function (res) { return res && res.ok ? res.json() : Promise.reject(new Error("rpc")); });
    return feed.then(function (rows) {
      if (!Array.isArray(rows)) throw new Error("shape");
      state.source = "crew-map";
      setSlots(rows.map(fromRpc).filter(Boolean));
    }).catch(function () { /* keep the open-slots fallback below */ });
  }

  /* Arrived by the logo / #crews-map link: the chips + count appear after the feed loads and can nudge the page.
   * Until the visitor scrolls on their own, keep the map section right under the sticky header. */
  var userScrolled = false;
  function watchUserScroll() {
    ["wheel", "touchmove", "keydown", "mousedown"].forEach(function (ev) {
      window.addEventListener(ev, function () { userScrolled = true; }, { passive: true, once: true });
    });
  }
  function realign() {
    if (userScrolled || location.hash !== "#crews-map") return;
    var sec = document.getElementById("crews-map");
    if (!sec || !sec.scrollIntoView) return;
    try { sec.scrollIntoView({ behavior: "instant", block: "start" }); } catch (e) { sec.scrollIntoView(true); }
  }

  /* "Live" means live: re-read hh_list_public_crew_map about every 60 seconds while the map section is on screen
   * and the tab is visible. Paused when the section scrolls away or the tab is hidden; refreshed right away on return. */
  var REFRESH_MS = 60000;
  var refreshTimer = null;
  var sectionVisible = false;
  var lastLoad = 0;
  function refreshNow() {
    lastLoad = Date.now();
    state.refreshes = (state.refreshes || 0) + 1;
    loadCrews();
  }
  function syncRefresh() {
    var on = sectionVisible && document.visibilityState !== "hidden";
    if (on && !refreshTimer) {
      if (Date.now() - lastLoad > REFRESH_MS) refreshNow();
      refreshTimer = setInterval(refreshNow, REFRESH_MS);
    } else if (!on && refreshTimer) {
      clearInterval(refreshTimer);
      refreshTimer = null;
    }
  }
  function startAutoRefresh() {
    lastLoad = Date.now();
    var sec = document.getElementById("crews-map");
    if (!sec) return;
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (items) {
        sectionVisible = items.some(function (i) { return i.isIntersecting; });
        syncRefresh();
      }, { threshold: 0.05 }).observe(sec);
    } else {
      sectionVisible = true;
      syncRefresh();
    }
    document.addEventListener("visibilitychange", syncRefresh);
  }

  /* Phones: show a fade on whichever side of the trade chip row has more chips to swipe to. */
  function syncChipFade() {
    var box = $("#crew-map-chips");
    if (!box) return;
    var max = box.scrollWidth - box.clientWidth;
    box.setAttribute("data-more-left", box.scrollLeft > 4 ? "1" : "0");
    box.setAttribute("data-more-right", max > 4 && box.scrollLeft < max - 4 ? "1" : "0");
  }
  function bindChipFade() {
    var box = $("#crew-map-chips");
    if (!box || box.dataset.fadeBound) return;
    box.dataset.fadeBound = "1";
    box.addEventListener("scroll", syncChipFade, { passive: true });
    window.addEventListener("resize", syncChipFade);
    syncChipFade();
  }

  /* Phones: fade the round Ask Hoppy button while it would sit on top of the map (styles.css: html.hh-hop-dodge-map). */
  var dodgeQueued = false;
  function syncHoppyDodge() {
    dodgeQueued = false;
    var html = document.documentElement;
    var btn = document.getElementById("hh-handhoppie-btn");
    var stage = document.querySelector(".crew-map-stage");
    var phone = false;
    try { phone = !!(window.matchMedia && window.matchMedia("(max-width: 480px)").matches); } catch (e) { /* ignore */ }
    if (!btn || !stage || !phone || btn.hidden) { html.classList.remove("hh-hop-dodge-map"); return; }
    var b = btn.getBoundingClientRect();
    var m = stage.getBoundingClientRect();
    var hit = b.width > 0 && !(b.right <= m.left || b.left >= m.right || b.bottom <= m.top || b.top >= m.bottom);
    html.classList.toggle("hh-hop-dodge-map", hit);
  }
  function queueHoppyDodge() {
    if (dodgeQueued) return;
    dodgeQueued = true;
    (window.requestAnimationFrame || setTimeout)(syncHoppyDodge);
  }
  function bindHoppyDodge() {
    window.addEventListener("scroll", queueHoppyDodge, { passive: true });
    window.addEventListener("resize", queueHoppyDodge);
    /* The bubble is added by handhoppie.js after load; check again once it is there. */
    [300, 1200, 3000].forEach(function (ms) { setTimeout(queueHoppyDodge, ms); });
  }

  function start() {
    var root = $("#crew-map");
    if (!root) return;
    watchUserScroll();
    bindChips();
    bindChipFade();
    bindHoppyDodge();
    setSlots(window.HH_OPEN_SLOTS || []);
    window.addEventListener("hh:openslots", function (e) {
      if (state.source === "crew-map") return;
      setSlots(e && e.detail && e.detail.slots);
    });
    loadCrews().then(function () { setTimeout(realign, 60); setTimeout(realign, 500); });
    startAutoRefresh();
    document.addEventListener("hh:langchange", function () { render(); });
    var go = function () { initMap(); };
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (items) {
        if (items.some(function (i) { return i.isIntersecting; })) { io.disconnect(); go(); }
      }, { rootMargin: "600px 0px" });
      io.observe(root);
    } else {
      go();
    }
  }

  window.HH_CREW_MAP = {
    RADIUS_M: RADIUS_M,
    RADIUS_MILES: RADIUS_MILES,
    resolveLocation: resolveLocation,
    tradesOf: tradesOf,
    setSlots: setSlots,
    init: initMap,
    state: function () {
      return {
        source: state.source,
        locked: state.locked,
        idle: state.idleLayer ? state.idleLayer.getLayers().length : 0,
        radius: RADIUS_M,
        filter: state.filter,
        shown: state.shown,
        liveShown: state.liveShown,
        zones: state.zones.slice(),
        ready: !!state.map,
        refreshes: state.refreshes || 0,
        autoRefreshOn: !!refreshTimer,
        zoom: state.map ? state.map.getZoom() : null,
        center: state.map ? [state.map.getCenter().lat, state.map.getCenter().lng] : null
      };
    }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
