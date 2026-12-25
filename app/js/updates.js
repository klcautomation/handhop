/* HandHop contractor Updates notice. Staging branch feat/contractor-update-notifications.
   Reads the release manifest at app/data/releases.json (single source of truth, shared with scripts/render-release-email.mjs).
   - When a signed-in crew opens /app/ and the newest release id has not been seen on this device by this login,
     a notice pops up once. Closing it stores the newest release id, so it stays closed after reload.
   - A newer release id added to the manifest makes the notice pop up once again.
   - An "Updates" row in More (home list and the #/more screen) reopens the full release history any time,
     with a small dot while the newest release is unseen.
   - Never shows on the sign-in, password, create-workspace or paywall screens, so it never blocks signing in.
   Seen key: hh-updates-seen:<user id>:<workspace id or "default">, fallback hh-updates-seen:device when signed out storage is missing. */
(function () {
  "use strict";
  var MANIFEST = "data/releases.json";
  var PREFIX = "hh-updates-seen:";
  var data = null;          // parsed manifest
  var loading = null;
  var open = null;          // { mode: "popup" | "history", releaseId: string }
  var lastFocus = null;

  var STR = {
    en: {
      updates: "Updates",
      popupTitle: "HandHop updates",
      historyTitle: "HandHop update history",
      lead: "Here is what changed in HandHop and how it helps your crew.",
      historyLead: "Every HandHop update, newest first.",
      latest: "Latest",
      earlier: "Earlier updates",
      gotIt: "Got it",
      close: "Close",
      seeAll: "See all updates",
      unread: "not seen yet",
      released: "Released"
    },
    es: {
      updates: "Actualizaciones",
      popupTitle: "Actualizaciones de HandHop",
      historyTitle: "Historial de actualizaciones de HandHop",
      lead: "Esto es lo que cambió en HandHop y cómo ayuda a su cuadrilla.",
      historyLead: "Todas las actualizaciones de HandHop, de la más reciente a la más antigua.",
      latest: "Más reciente",
      earlier: "Actualizaciones anteriores",
      gotIt: "Entendido",
      close: "Cerrar",
      seeAll: "Ver todas las actualizaciones",
      unread: "sin ver todavía",
      released: "Publicado"
    }
  };

  function lang() {
    try { return window.HH_I18N && HH_I18N.getLang && HH_I18N.getLang() === "es" ? "es" : "en"; } catch (e) { return "en"; }
  }
  function s(key) { var L = STR[lang()]; return L[key] || STR.en[key] || key; }
  function pick(obj) { if (!obj) return ""; return obj[lang()] || obj.en || ""; }

  function ls(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) { /* private mode: notice may show again */ } }

  function seenKey() {
    var uid = ls("hh-session-user") || "";
    if (!uid) return PREFIX + "device";
    var ws = ls("hh-ws:" + uid) || "default";
    return PREFIX + uid + ":" + ws;
  }

  function releases() { return data && Array.isArray(data.releases) ? data.releases.filter(function (r) { return r && r.id; }) : []; }
  function latest() { return releases()[0] || null; }
  function indexOf(id) { var rs = releases(); for (var i = 0; i < rs.length; i++) if (rs[i].id === id) return i; return -1; }

  // Unseen when nothing stored, or the stored id is older than the newest (listed after it), or unknown.
  function hasUnseen() {
    var top = latest();
    if (!top) return false;
    var seen = ls(seenKey());
    if (!seen) return true;
    if (seen === top.id) return false;
    var i = indexOf(seen);
    return i !== 0;
  }
  function markSeen() { var top = latest(); if (top) lsSet(seenKey(), top.id); }

  function load() {
    if (data) return Promise.resolve(data);
    if (loading) return loading;
    loading = fetch(MANIFEST, { cache: "no-store", credentials: "same-origin" })
      .then(function (r) { if (!r.ok) throw new Error("manifest " + r.status); return r.json(); })
      .then(function (j) { data = j; return data; })
      .catch(function () { loading = null; return null; });
    return loading;
  }

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === "class") n.className = v;
      else if (k === "onclick") n.addEventListener("click", v);
      else if (k === "text") n.textContent = v;
      else n.setAttribute(k, v === true ? "" : v);
    });
    (kids || []).forEach(function (c) { if (c == null || c === false) return; n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }

  function fmtDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
    if (!m) return String(iso || "");
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    try { return d.toLocaleDateString(lang() === "es" ? "es-US" : "en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }); }
    catch (e) { return iso; }
  }

  function releaseBlock(r, badge) {
    var items = (r.items || []).map(function (it) {
      var c = pick(it);
      return el("li", { class: "hh-upd-item" }, [
        el("strong", { class: "hh-upd-item-title", text: c.title || "" }),
        el("span", { class: "hh-upd-item-body", text: c.body || "" })
      ]);
    });
    return el("section", { class: "hh-upd-release", "data-release": r.id }, [
      el("div", { class: "hh-upd-meta" }, [
        badge ? el("span", { class: "hh-upd-badge", text: badge }) : null,
        el("span", { class: "hh-upd-date", text: s("released") + " " + fmtDate(r.date) })
      ]),
      el("h3", { class: "hh-upd-release-title", text: pick(r.title) }),
      el("ul", { class: "hh-upd-list" }, items)
    ]);
  }

  // Signed-in crew shell only: the bottom bar or a More list is on screen, and no gate screen is showing.
  function inCrewShell() {
    var app = document.getElementById("app");
    if (!app) return false;
    if (app.querySelector("#login-title, #paywall-title, #create-ws-title, #forgot-form, .login")) return false;
    if (document.querySelector("#set-password-title, #setpw-title")) return false;
    return !!(app.querySelector(".bar, #more-list, #more-screen-list"));
  }

  function closeDialog(markIt) {
    var ov = document.getElementById("hh-upd-overlay");
    if (markIt && open && open.mode === "popup") markSeen();
    if (ov) ov.remove();
    open = null;
    document.body.classList.remove("hh-upd-lock");
    document.removeEventListener("keydown", onKey, true);
    refreshDots();
    if (lastFocus && lastFocus.focus && document.contains(lastFocus)) { try { lastFocus.focus(); } catch (e) {} }
    lastFocus = null;
  }

  function onKey(e) {
    if (e.key === "Escape") { e.preventDefault(); closeDialog(true); return; }
    if (e.key !== "Tab") return;
    var box = document.querySelector("#hh-upd-overlay .hh-upd-dialog");
    if (!box) return;
    var f = box.querySelectorAll("button, a[href], [tabindex]:not([tabindex='-1'])");
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  function renderDialog() {
    var old = document.getElementById("hh-upd-overlay");
    if (old) old.remove();
    if (!open) return;
    var rs = releases();
    if (!rs.length) return;
    var popup = open.mode === "popup";
    var body = [];
    if (popup) {
      body.push(releaseBlock(rs[0], s("latest")));
    } else {
      rs.forEach(function (r, i) { body.push(releaseBlock(r, i === 0 ? s("latest") : null)); });
    }
    var actions = [];
    if (popup) {
      actions.push(el("button", { type: "button", class: "hh-upd-btn hh-upd-primary", id: "hh-upd-got-it", onclick: function () { closeDialog(true); }, text: s("gotIt") }));
      if (rs.length > 1) actions.push(el("button", { type: "button", class: "hh-upd-btn hh-upd-secondary", id: "hh-upd-see-all", onclick: function () { markSeen(); open = { mode: "history" }; renderDialog(); }, text: s("seeAll") }));
    } else {
      actions.push(el("button", { type: "button", class: "hh-upd-btn hh-upd-primary", id: "hh-upd-close-btn", onclick: function () { closeDialog(false); }, text: s("close") }));
    }
    var titleId = "hh-upd-title";
    var dialog = el("div", { class: "hh-upd-dialog", role: "dialog", "aria-modal": "true", "aria-labelledby": titleId, id: "hh-upd-dialog", "data-mode": open.mode }, [
      el("div", { class: "hh-upd-head" }, [
        el("h2", { id: titleId, text: popup ? s("popupTitle") : s("historyTitle") }),
        el("button", { type: "button", class: "hh-upd-x", id: "hh-upd-x", "aria-label": s("close"), onclick: function () { closeDialog(true); }, text: "\u00d7" })
      ]),
      el("p", { class: "hh-upd-lead", text: popup ? s("lead") : s("historyLead") }),
      el("div", { class: "hh-upd-body", id: "hh-upd-body" }, body),
      el("div", { class: "hh-upd-actions" }, actions)
    ]);
    var overlay = el("div", { class: "hh-upd-overlay", id: "hh-upd-overlay" }, [dialog]);
    overlay.addEventListener("click", function (e) { if (e.target === overlay) closeDialog(true); });
    document.body.appendChild(overlay);
    document.body.classList.add("hh-upd-lock");
    document.addEventListener("keydown", onKey, true);
    var btn = dialog.querySelector(".hh-upd-primary");
    if (btn) { try { btn.focus({ preventScroll: true }); } catch (e) { btn.focus(); } }
  }

  function showHistory() {
    load().then(function () {
      if (!releases().length) return;
      if (!open) lastFocus = document.activeElement;
      markSeen();
      open = { mode: "history" };
      renderDialog();
      refreshDots();
    });
  }

  function maybePopup() {
    if (open) return;
    if (!inCrewShell()) return;
    load().then(function () {
      if (open || !inCrewShell()) return;
      if (!hasUnseen()) return;
      lastFocus = document.activeElement;
      open = { mode: "popup", releaseId: latest().id };
      renderDialog();
    });
  }

  function refreshDots() {
    var unseen = hasUnseen();
    document.querySelectorAll(".hh-upd-entry").forEach(function (b) {
      var dot = b.querySelector(".hh-upd-dot");
      if (dot) dot.hidden = !unseen;
      b.setAttribute("aria-label", s("updates") + (unseen ? " (" + s("unread") + ")" : ""));
    });
  }

  function entryButton(id) {
    var b = el("button", { type: "button", class: "hh-more-row hh-upd-entry", id: id, onclick: function () { showHistory(); } }, [
      el("span", { class: "hh-upd-entry-label", text: s("updates") }),
      el("span", { class: "hh-upd-dot", "aria-hidden": "true", hidden: true })
    ]);
    return b;
  }

  // Add the Updates row to each More list (home #more-list and #/more #more-screen-list), just above Sign out.
  function ensureEntries() {
    [["more-list", "more-updates"], ["more-screen-list", "more-screen-updates"]].forEach(function (pair) {
      var list = document.getElementById(pair[0]);
      if (!list || document.getElementById(pair[1])) return;
      var b = entryButton(pair[1]);
      var out = list.querySelector("#signout, #more-signout");
      if (out) list.insertBefore(b, out); else list.appendChild(b);
    });
    if (data) refreshDots();
    else load().then(function () { refreshDots(); });
  }

  var queued = false;
  function sync() {
    if (queued) return;
    queued = true;
    setTimeout(function () {
      queued = false;
      ensureEntries();
      if (open && !inCrewShell()) { closeDialog(false); return; }   // signed out or gate screen: never cover it
      if (open) return;
      maybePopup();
    }, 60);
  }

  function start() {
    var app = document.getElementById("app");
    if (app && window.MutationObserver) new MutationObserver(sync).observe(app, { childList: true, subtree: true });
    window.addEventListener("hashchange", sync);
    if (window.HH_I18N && typeof HH_I18N.onChange === "function") {
      HH_I18N.onChange(function () {
        // app.js re-routes on language change; relabel our rows and redraw an open dialog in the new language.
        setTimeout(function () {
          document.querySelectorAll(".hh-upd-entry .hh-upd-entry-label").forEach(function (n) { n.textContent = s("updates"); });
          if (open) renderDialog();
          refreshDots();
        }, 120);
      });
    }
    sync();
  }

  window.HHUpdates = { showHistory: showHistory, hasUnseen: hasUnseen, seenKey: seenKey };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
