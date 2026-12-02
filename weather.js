/* HandHop Phase 4 — $0 National Weather Service helper for Louisville / SoIN.
   Keep this file identical to app/js/weather.js. No API keys, no PII. */
(function (root) {
  "use strict";

  var POINT = "38.2527,-85.7585";
  var POINTS_URL = "https://api.weather.gov/points/" + POINT;
  var ALERTS_URL = "https://api.weather.gov/alerts/active?point=" + POINT;
  var CACHE_KEY = "hh-weather-v1";
  var CACHE_MS = 30 * 60 * 1000;
  var FETCH_MS = 4500;
  var HORIZON_MS = 36 * 60 * 60 * 1000;

  var COPY = {
    rain: "Rain in the Louisville forecast — need gutters cleared or storm prep done before it hits?",
    freeze: "Freezing temps hitting Louisville & SoIN — need driveway salt, snow clearing, or pipes/heat checked?",
    heat: "High heat this week — need AC checked or yard work knocked out early?",
    clear: "Clear weather ahead — local crews have open afternoon slots nearby."
  };

  var CHIPS = {
    rain: [
      { label: "Gutter cleaning", category: "Gutters", title: "Gutter cleaning" },
      { label: "Storm cleanup", category: "Property maintenance", title: "Storm cleanup" },
      { label: "Roof / leak check", category: "Handyman", title: "Roof / leak check" }
    ],
    freeze: [
      { label: "Snow & ice clearing", category: "Property maintenance", title: "Snow & ice clearing" },
      { label: "Heat / pipe check", category: "Handyman", title: "Heat / pipe check" },
      { label: "Handyman fix", category: "Handyman", title: "Handyman fix" }
    ],
    heat: [
      { label: "AC / cooling check", category: "Handyman", title: "AC / cooling check" },
      { label: "Yard cleanup", category: "Yard work", title: "Yard cleanup" },
      { label: "Early-morning crew", category: "Handyman", title: "Early-morning crew" }
    ]
  };

  var PRESETS = {
    rain: {
      id: "rain",
      button: "Rain-day indoor slot",
      window: "Open mid-morning (indoor work)",
      note: "Rain in the forecast — in the area for indoor handyman work. Already nearby · no trip charge."
    },
    storm: {
      id: "storm",
      button: "Storm-cleanup slot",
      window: "Open after the rain, through late afternoon",
      note: "In the area for storm cleanup, gutters, or a roof / leak check. Already nearby · no trip charge."
    },
    freeze: {
      id: "freeze",
      button: "Freeze-prep / snow-clearing slot",
      window: "Open early morning",
      note: "Freeze in the forecast — in the area for snow & ice clearing or a heat / pipe check. Already nearby · no trip charge."
    },
    heat: {
      id: "heat",
      button: "Early-morning open slot",
      window: "Open early morning, before the heat",
      note: "High heat this week — in the area for early-morning yard work or an AC / cooling check. Already nearby · no trip charge."
    }
  };

  var STORM_RE = /thunderstorm|t-?\s*storm|tornado|high wind|extreme wind|wind advisory|severe wind|damaging wind|flash flood/i;
  var FREEZE_ALERT_RE = /winter storm|winter weather|ice storm|blizzard|snow squall|hard freeze|freeze watch|freeze warning|frost advisory|wind chill|freezing rain|sleet|cold weather/i;
  var SNOW_RE = /\b(snow|sleet|ice|freezing rain|wintry|frost)\b/i;
  var HEAT_ALERT_RE = /heat advisory|excessive heat|extreme heat|heat warning|heat watch/i;

  var memory = null;
  var inflight = null;

  function fallback() {
    return { ok: false, mode: "clear", banner: "", chips: null, preset: null };
  }

  function readCache() {
    try {
      var raw = root.sessionStorage && root.sessionStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      var row = JSON.parse(raw);
      if (!row || typeof row.ts !== "number" || (Date.now() - row.ts) > CACHE_MS) return null;
      if (!row.state || row.state.ok !== true) return null;
      return row.state;
    } catch (e) {
      return null;
    }
  }

  function writeCache(state) {
    try {
      if (!state || state.ok !== true) return;
      if (root.sessionStorage) root.sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), state: state }));
    } catch (e) {}
  }

  function fetchJson(url, signal) {
    return fetch(url, {
      method: "GET",
      headers: { Accept: "application/geo+json, application/ld+json, application/json" },
      cache: "no-cache",
      signal: signal
    }).then(function (res) {
      if (!res || !res.ok) throw new Error("unavailable");
      return res.json();
    });
  }

  function periodsOf(forecast) {
    var list = forecast && forecast.properties && forecast.properties.periods;
    return Array.isArray(list) ? list : [];
  }

  function alertsOf(bundle) {
    var list = bundle && bundle.features;
    return Array.isArray(list) ? list : [];
  }

  function alertBlob(feature) {
    var p = feature && feature.properties ? feature.properties : feature;
    return [p && p.event, p && p.headline, p && p.description].filter(Boolean).join(" ");
  }

  function inHorizon(period, now) {
    var start = Date.parse(period && period.startTime);
    var end = Date.parse(period && period.endTime);
    if (!isFinite(start)) return false;
    if (start > now + HORIZON_MS) return false;
    if (isFinite(end) && end < now) return false;
    return true;
  }

  function popValue(period) {
    var pop = period && period.probabilityOfPrecipitation;
    if (pop && typeof pop.value === "number") return pop.value;
    if (typeof period.pop === "number") return period.pop;
    return 0;
  }

  function tempF(period) {
    var t = period && period.temperature;
    if (typeof t !== "number" || !isFinite(t)) return null;
    var u = String(period.temperatureUnit || "F").toUpperCase();
    if (u.indexOf("C") === 0) return (t * 9) / 5 + 32;
    return t;
  }

  function periodText(period) {
    return [period && period.shortForecast, period && period.detailedForecast, period && period.name].filter(Boolean).join(" ");
  }

  function classify(forecast, alerts) {
    var now = Date.now();
    var periods = periodsOf(forecast).filter(function (p) { return inHorizon(p, now); });
    var alertText = alertsOf(alerts).map(alertBlob).join(" ");
    var rain = false, storm = false, freeze = false, heat = false;

    if (STORM_RE.test(alertText)) storm = true;
    if (FREEZE_ALERT_RE.test(alertText)) freeze = true;
    if (HEAT_ALERT_RE.test(alertText)) heat = true;

    periods.forEach(function (p) {
      var text = periodText(p);
      if (popValue(p) >= 50) rain = true;
      if (STORM_RE.test(text)) storm = true;
      if (SNOW_RE.test(text)) freeze = true;
      var temp = tempF(p);
      if (temp != null && temp <= 32) freeze = true;
      if (temp != null && temp >= 90) heat = true;
    });

    var mode = "clear";
    var preset = null;
    if (rain || storm) {
      mode = "rain";
      preset = storm ? PRESETS.storm : PRESETS.rain;
    } else if (freeze) {
      mode = "freeze";
      preset = PRESETS.freeze;
    } else if (heat) {
      mode = "heat";
      preset = PRESETS.heat;
    }

    return {
      ok: true,
      mode: mode,
      banner: COPY[mode],
      chips: CHIPS[mode] || null,
      preset: preset
    };
  }

  function fetchLive() {
    var ctrl = typeof AbortController === "function" ? new AbortController() : null;
    var timer = root.setTimeout(function () {
      try { if (ctrl) ctrl.abort(); } catch (e) {}
    }, FETCH_MS);
    var signal = ctrl && ctrl.signal;
    var forecastP = fetchJson(POINTS_URL, signal).then(function (pt) {
      var url = pt && pt.properties && pt.properties.forecast;
      if (typeof url !== "string" || url.indexOf("https://api.weather.gov/") !== 0) throw new Error("no forecast");
      return fetchJson(url, signal);
    }).catch(function () { return null; });
    var alertsP = fetchJson(ALERTS_URL, signal).catch(function () { return null; });
    return Promise.all([forecastP, alertsP]).then(function (pair) {
      var forecast = pair[0], alerts = pair[1];
      if (!forecast && !alerts) return fallback();
      return classify(forecast, alerts || { features: [] });
    }).catch(function () {
      return fallback();
    }).finally(function () {
      root.clearTimeout(timer);
    });
  }

  function load() {
    if (memory) return Promise.resolve(memory);
    if (inflight) return inflight;
    var cached = readCache();
    if (cached) {
      memory = cached;
      return Promise.resolve(cached);
    }
    inflight = fetchLive().then(function (state) {
      memory = state;
      if (state && state.ok) writeCache(state);
      return state;
    }).catch(function () {
      memory = fallback();
      return memory;
    }).finally(function () {
      inflight = null;
    });
    return inflight;
  }

  var lastBannerState = null;

  function displayBanner(state) {
    if (!state || !state.ok || !state.banner) return "";
    var i18n = root.HH_I18N;
    if (i18n && typeof i18n.t === "function") return i18n.t(state.banner);
    return state.banner;
  }


  function displayCta() {
    var key = "See crews in your area";
    var i18n = root.HH_I18N;
    if (i18n && typeof i18n.t === "function") return i18n.t(key);
    return key;
  }

  function renderBanner(el, state) {
    if (!el) return;
    if (state) lastBannerState = state;
    else state = lastBannerState;
    if (!state || !state.ok || !state.banner) {
      el.hidden = true;
      el.replaceChildren();
      return;
    }
    var mode = state.mode || "clear";
    var storm = !!(state.preset && state.preset.id === "storm") || mode === "storm";
    el.classList.add("weather-ticker");
    el.classList.toggle("is-clear", mode === "clear" && !storm);
    el.classList.toggle("is-watch", mode !== "clear" || storm);
    el.classList.toggle("is-rain", mode === "rain" && !storm);
    el.classList.toggle("is-storm", storm);
    el.classList.toggle("is-freeze", mode === "freeze");
    el.classList.toggle("is-heat", mode === "heat");
    var text = displayBanner(state);
    var ctaLabel = displayCta();
    var href = "#open-slots";
    try {
      var path = (root.location && root.location.pathname) || "";
      if (!/^\/(?:index\.html)?$/.test(path)) href = "/#open-slots";
    } catch (e) {}
    var badgeLabel = storm ? "ALERT" : "WEATHER";
    try {
      if (root.HH_I18N && typeof root.HH_I18N.t === "function") badgeLabel = root.HH_I18N.t(storm ? "ALERT" : "WEATHER");
    } catch (e) {}
    function item(isPrimary) {
      var wrap = document.createElement("div");
      wrap.className = "weather-ticker-item";
      if (!isPrimary) wrap.setAttribute("aria-hidden", "true");
      var p = document.createElement("p");
      p.className = "weather-copy";
      if (isPrimary) p.id = "weather-banner-copy";
      p.textContent = text;
      var a = document.createElement("a");
      a.className = "weather-ticker-cta";
      a.href = href;
      a.textContent = ctaLabel;
      if (!isPrimary) a.setAttribute("tabindex", "-1");
      wrap.appendChild(p);
      wrap.appendChild(a);
      return wrap;
    }
    var badge = document.createElement("span");
    badge.className = "weather-ticker-badge";
    badge.textContent = badgeLabel;
    var clip = document.createElement("div");
    clip.className = "weather-ticker-clip";
    var track = document.createElement("div");
    track.className = "weather-ticker-track";
    track.appendChild(item(true));
    track.appendChild(item(false));
    clip.appendChild(track);
    el.replaceChildren(badge, clip);
    el.hidden = false;
  }

  function bootBanner() {
    var el = document.getElementById("weather-banner");
    if (!el || !el.hasAttribute("data-weather-banner")) return;
    load().then(function (state) { renderBanner(el, state); }).catch(function () {});
    if (!document.documentElement.dataset.hhWeatherLang) {
      document.documentElement.dataset.hhWeatherLang = "1";
      document.addEventListener("hh:langchange", function () {
        var node = document.getElementById("weather-banner");
        if (node && lastBannerState) renderBanner(node, lastBannerState);
      });
    }
  }

  var api = {
    CACHE_KEY: CACHE_KEY,
    COPY: COPY,
    CHIPS: CHIPS,
    load: load,
    classify: classify,
    renderBanner: renderBanner,
    fallback: fallback
  };
  root.HandHopWeather = api;

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bootBanner);
  else bootBanner();
})(typeof window !== "undefined" ? window : this);
