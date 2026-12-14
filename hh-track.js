/* HandHop by KLC: privacy-friendly visitor counter (one small file, no cookies, no third parties).
   Sends ONE anonymous page view per page load to our own database (hh_log_page_view). It sends: the page path (no query string,
   no hash), customer/contractor tab, language, the referring site's host name only (for example facebook.com), a campaign tag
   from ?utm_source if there is one, mobile/tablet/desktop, and a random id this browser made up for itself.
   It never sends an IP address, name, email, phone, user agent or full referrer, and it never touches private job, booking or slot links.
   It never blocks the page and fails silently. Skipped for: bots, localhost, signed-in crew in the app, and the owner's own browser
   (localStorage hh_no_track = "1", set when the owner opens Owner + Stats). */
(function () {
  try {
    var W = window, D = document, L = W.location, N = W.navigator;
    var DEBUG = false;
    try { DEBUG = W.localStorage.getItem("hh_track_debug") === "1"; } catch (e) {}
    var host = String(L.hostname || "").toLowerCase();
    if (!DEBUG && (host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "" || /\.local$/.test(host))) return;
    if (!DEBUG && N.webdriver) return;
    var ua = String(N.userAgent || "");
    if (/bot|crawl|spider|slurp|facebookexternalhit|preview|headless|lighthouse|pingdom|uptime|monitor|curl\/|wget|python-requests|httpclient/i.test(ua)) return;

    var path = String(L.pathname || "/").toLowerCase();
    if (/^\/(j|book|slot)(\/|$)/.test(path)) return;               // private job, booking and slot links are never counted
    var inApp = /^\/app(\/|$)/.test(path);
    var store = null; try { store = W.localStorage; } catch (e) {}
    if (store) {
      try { if (store.getItem("hh_no_track") === "1") return; } catch (e) {}
    }

    // random id made up by this browser (no personal data); falls back to a one-load id if storage is blocked
    function rid() {
      var s = "", a = "abcdefghijklmnopqrstuvwxyz0123456789", i;
      try { var u = new Uint8Array(16); W.crypto.getRandomValues(u); for (i = 0; i < 16; i++) s += a.charAt(u[i] % 36); }
      catch (e) { for (i = 0; i < 16; i++) s += a.charAt(Math.floor(Math.random() * 36)); }
      return s;
    }
    var vid = "";
    try { vid = (store && store.getItem("hh_vid")) || ""; } catch (e) {}
    if (!/^[a-z0-9]{8,40}$/.test(vid)) {
      vid = rid();
      try { if (store) store.setItem("hh_vid", vid); } catch (e) {}
    }

    var qs = new URLSearchParams(L.search || "");
    var tab = path !== "/" ? "" : (qs.get("tab") === "contractor" || qs.get("role") === "contractor" || L.hash === "#for-crews") ? "contractor" : "customer";   // the tab only means something on the home page
    var ref = "";
    try { if (D.referrer) { var rh = new URL(D.referrer).hostname.toLowerCase().replace(/^www\./, ""); if (rh && rh !== host.replace(/^www\./, "")) ref = rh; } } catch (e) {}
    // campaign tag: utm_source plus utm_campaign when both are there (for example facebook + fuel1214 = "facebook_fuel1214"), so each post can be told apart
    var clean = function (v) { return String(v || "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 30); };
    var us = clean(qs.get("utm_source")), uc = clean(qs.get("utm_campaign"));
    var src = (us && uc ? us + "_" + uc : (us || uc)).slice(0, 30).replace(/_+$/, "");
    var device = "desktop";
    try { var w = Math.min(W.screen && W.screen.width || 9999, W.innerWidth || 9999); var touch = N.maxTouchPoints > 1 || /Mobi|Android|iPhone|iPad/i.test(ua); device = touch ? (w >= 700 ? "tablet" : "mobile") : "desktop"; } catch (e) {}

    function build() {
      var lang = "en";
      try { var q = (qs.get("lang") || ""); if (!q) q = (store && store.getItem("hh_lang")) || (store && store.getItem("hh-lang")) || D.documentElement.lang || ""; lang = /^es/i.test(q) ? "es" : "en"; } catch (e) {}
        return JSON.stringify({ p_path: path.slice(0, 118), p_tab: tab || null, p_lang: lang, p_ref: ref || null, p_vid: vid, p_device: device, p_surface: inApp ? "app" : "site", p_src: src || null });
    }
    var KEY = "sb_publishable_T_SN-bIc6ZPVczlbVlIvGg_C53uDkGU";   // public anon/publishable key, same one every HandHop page already ships
    function send() {
      try {
        // signed-in crew opening the app are not visitors (checked at send time, after the app has restored or cleared its session)
        try { if (inApp && store && store.getItem("hh-session")) return; } catch (e) {}
        try { if (store && store.getItem("hh_no_track") === "1") return; } catch (e) {}
        var body = build();
        W.fetch("https://qxyhgtzyvwzjdpreszvk.supabase.co/rest/v1/rpc/hh_log_page_view", {
          method: "POST", keepalive: true, mode: "cors", credentials: "omit",
          headers: { "Content-Type": "application/json", "apikey": KEY, "Authorization": "Bearer " + KEY },
          body: body
        }).catch(function () {});
      } catch (e) {}
    }
    // after the page has finished its own work, never before
    if (D.readyState === "complete") setTimeout(send, 800);
    else W.addEventListener("load", function () { setTimeout(send, 800); });
  } catch (e) { /* never break the page */ }
})();
