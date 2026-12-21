/* HandHop Crew, screens. All user data goes on the page with textContent
   (never innerHTML), so typed text can't run as code. No test hooks here:
   the local practice backend is a separate file that the release build drops. */
(function () {
  "use strict";
  const t = (key, vars) => (window.HH_I18N && typeof window.HH_I18N.t === "function") ? window.HH_I18N.t(key, vars) : String(key ?? "");
  const loc = () => (window.HH_I18N && HH_I18N.getLang && HH_I18N.getLang() === "es") ? "es-US" : "en-US";
  const C = window.HHCore;
  const $app = document.getElementById("app");
  const CFG = window.HH_CONFIG || {};
  const B = window.HHBackend || null; // set only by the local practice backend file

  function bootError(msg) {
    const p = document.createElement("p"); p.className = "err"; p.id = "boot-error"; p.textContent = msg;
    $app.replaceChildren(p);
  }
  let server, kv;
  if (B) { server = B.server; kv = B.kv; }
  else if (CFG.supabaseUrl && CFG.supabaseAnonKey && window.HHSupabase) {
    server = new window.HHSupabase.SupabaseServer({ url: CFG.supabaseUrl, anonKey: CFG.supabaseAnonKey });
    kv = { get: (k) => localStorage.getItem(k), set: (k, v) => localStorage.setItem(k, v) };
  } else { bootError(t("This copy of the app isn't set up yet (no backend settings). Nothing was saved.")); return; }

  let bootLink = takeLink(); // invite/recovery tokens leave the address bar before anything else runs
  const client = new window.HHSync.LocalClient(server, kv, { online: navigator.onLine });
  let me = null, ws = null, wsId = null, here = null, lastRouteDay = null;
  let publicLeadFilter = "all", publicHowOpen = false;
  let unreadOnlyList = false, unreadOnlyLeads = false;
  let itemReads = new Set(), itemReadsWs = null, itemReadsUser = null;
  const today = () => C.louDay(Date.now());
  const STATUS_TXT = { new: "New lead", declined: "Declined", scheduled: "Scheduled", on_the_way: "On the way", in_progress: "Working", done: "Done", cancelled: "Cancelled" };
  const TAG_TXT = { paid: "Paid", unpaid: "Unpaid", partial: "Part paid", overpaid: "Overpaid", refunded: "Refunded", "no charge": "No price yet" };
  const statusLabel = (k) => t(STATUS_TXT[k] || k);
  const tagLabel = (k) => t(TAG_TXT[k] || k);
  const BUMPS = ["updateJob", "recordPayment", "addPhoto", "assignJob"]; // ops that raise the job version
  const SERVICE_TRADES = ["Cleaning", "Gutters", "Yard work", "Handyman", "Hauling & Junk Removal", "Local Moving & Delivery", "Mechanics / Mobile Mechanics", "Roofing", "Concrete", "Fence Building", "Property maintenance", "Other"];

  // ---------- tiny DOM helpers ----------
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (k === "class") el.className = v;
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    return el;
  }

  function svgIcon(name) {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "18");
    svg.setAttribute("height", "18");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("class", "ico-svg");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    const add = (tag, attrs) => { const n = document.createElementNS(NS, tag); Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v)); svg.appendChild(n); };
    const map = {
      plus: [["path", { d: "M12 5v14M5 12h14" }]],
      pin: [["path", { d: "M12 21s7-6.4 7-11a7 7 0 1 0-14 0c0 4.6 7 11 7 11z" }], ["circle", { cx: "12", cy: "10", r: "2.2" }]],
      arrow: [["path", { d: "M5 12h14M13 6l6 6-6 6" }]],
      phone: [["path", { d: "M6.6 3.8h3.1l1.4 3.7-2.2 1.3a13 13 0 0 0 6.3 6.3l1.3-2.2 3.7 1.4v3.1c0 1.1-1.1 2.1-2.3 2.1C10.4 19.5 4.5 13.6 4.5 6.1c0-1.2 1-2.3 2.1-2.3z" }]],
      leads: [["path", { d: "M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2" }], ["circle", { cx: "9.5", cy: "7", r: "3" }], ["path", { d: "M22 21v-2a3.5 3.5 0 0 0-3-3.45" }], ["path", { d: "M16 4.1a3 3 0 0 1 0 5.8" }]],
      near: [["circle", { cx: "12", cy: "12", r: "3" }], ["path", { d: "M12 5v2" }], ["path", { d: "M12 17v2" }], ["path", { d: "M5 12h2" }], ["path", { d: "M17 12h2" }], ["circle", { cx: "12", cy: "12", r: "8" }]],
      expense: [["rect", { x: "5", y: "3.5", width: "14", height: "17", rx: "2" }], ["path", { d: "M9 8h6M9 12h6M9 16h3" }]],
      bell: [["path", { d: "M6 8.5a6 6 0 1 1 12 0c0 7 3 7 3 9H3c0-2 3-2 3-9z" }], ["path", { d: "M10 20.5a2 2 0 0 0 4 0" }]],
      list: [["path", { d: "M8 6h13M8 12h13M8 18h13" }], ["circle", { cx: "4.5", cy: "6", r: "1" }], ["circle", { cx: "4.5", cy: "12", r: "1" }], ["circle", { cx: "4.5", cy: "18", r: "1" }]],
      jobs: [["rect", { x: "8", y: "3.5", width: "12", height: "17", rx: "2" }], ["path", { d: "M8 7H6.5A2.5 2.5 0 0 0 4 9.5v9A2.5 2.5 0 0 0 6.5 21H16" }], ["path", { d: "M11 9h6M11 13h6M11 17h3" }]],
      slot: [["rect", { x: "4", y: "5", width: "16", height: "15", rx: "2" }], ["path", { d: "M8 3v4M16 3v4M4 10h16" }]],
      home: [["path", { d: "M3.5 11 12 4l8.5 7" }], ["path", { d: "M5.5 9.5V20h13V9.5" }], ["path", { d: "M10 20v-5.5h4V20" }]],
      inbox: [["path", { d: "M4 13.5 6.2 4.8A2 2 0 0 1 8.1 3.5h7.8a2 2 0 0 1 1.9 1.3L20 13.5v6a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19.5z" }], ["path", { d: "M4 13.5h4.2a3 3 0 0 0 2.4 1.2h2.8a3 3 0 0 0 2.4-1.2H20" }]]
    };
    (map[name] || map.plus).forEach((spec) => add(spec[0], spec[1]));
    return svg;
  }
  function icoWell(name, well) {
    return h("span", { class: "q-ico-well" + (well ? " " + well : ""), "aria-hidden": "true" }, svgIcon(name));
  }

  function langToggle() {
    const cur = (window.HH_I18N && HH_I18N.getLang && HH_I18N.getLang()) || "en";
    return h("div", { class: "lang-bar" },
      h("div", { class: "lang-toggle", "data-hh-lang-toggle": "", role: "group", "aria-label": t("Language") },
        h("button", { type: "button", "data-hh-lang": "en", "aria-pressed": cur === "en" ? "true" : "false" }, "EN"),
        h("span", { class: "lang-sep", "aria-hidden": "true" }, "|"),
        h("button", { type: "button", "data-hh-lang": "es", "aria-pressed": cur === "es" ? "true" : "false" }, "ES")
      )
    );
  }
  // Legal: one neutral-platform line plus Terms and Privacy links, shown at the bottom of every screen (login included).
  const SITE_ORIGIN = "https://handhop.klcautomation.net";
  function legalLinks() {
    return [h("a", { href: SITE_ORIGIN + "/terms/", target: "_blank", rel: "noopener" }, t("Terms of Service")), " " + t("and") + " ",
      h("a", { href: SITE_ORIGIN + "/privacy/", target: "_blank", rel: "noopener" }, t("Privacy Policy"))];
  }
  function legalFooter() {
    return h("footer", { class: "legal-foot", id: "legal-foot" },
      h("p", { class: "tiny muted legal-line" }, t("HandHop by KLC Automation LLC is a neutral connection platform only. Service providers are independent businesses solely responsible for their own licensing, insurance, and work.")),
      h("p", { class: "small legal-links" }, legalLinks()),
      h("p", { class: "tiny muted legal-copy" }, "© 2026 KLC Automation LLC. " + t("All rights reserved.") + " " + t("HandHop™ is a product of KLC Automation LLC.")));
  }
  function show(...kids) { $app.replaceChildren(langToggle(), ...kids.flat(Infinity).filter((k) => k != null && k !== false), legalFooter()); window.scrollTo(0, 0); }
  function toast(msg) { const t = document.getElementById("toast"); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 2200); }
  function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }
  function nameOf(id) { const m = ws && ws.members.find((x) => x.id === id); return m ? m.name : id ? "Someone" : "Unassigned"; }
  // Display-only label for a job's stored Source. The stored value stays as written ("Angi" from the import automation and old jobs);
  // crews only ever see the plain label.
  function srcLabel(v) {
    const raw = String(v == null ? "" : v);
    if (/^\s*angi(e'?s)?\b/i.test(raw)) return t("Partner import");
    return raw ? t(raw) : raw;
  }
  function short(n) { return String(n).replace(/ \(TEST.*?\)/, ""); }
  function fmtTime(time) { if (!time) return ""; const [H, M] = time.split(":").map(Number); return ((H + 11) % 12 + 1) + ":" + String(M).padStart(2, "0") + (H < 12 ? " " + t("AM") : " " + t("PM")); }
  function fmtDay(d) { return new Date(d + "T12:00:00").toLocaleDateString(loc(), { weekday: "short", month: "short", day: "numeric" }); }
  function displayPhone(p) { return C.fmtDisplayPhone(p); }
  function phoneLine(p, tag) {
    const shown = displayPhone(p);
    if (!shown) return null;
    return h(tag || "div", { class: "meta wrap-any phone-line", "data-contact": "phone" }, shown);
  }
  function callBtn(phone, attrs) {
    const shown = displayPhone(phone);
    const digits = C.normPhone(phone);
    if (!shown || !digits) return null;
    const text = t("Call") + " " + shown;
    return h("a", Object.assign({ class: "btn btn-call", href: "tel:" + digits, "aria-label": text }, attrs || {}), svgIcon("phone"), text);
  }
  function can(action, job) { return C.can(me, action, wsId, job); }
  function inlineErr(id) { return h("p", { class: "err", id, role: "alert" }); }
  async function guard(fn) {
    try { return await fn(); }
    catch (e) {
      if (e && e.code === "unauthenticated") { me = null; route(); return undefined; }
      if (e && e.code === "network") { toast("No signal. Showing what's saved on this phone."); return undefined; }
      toast((e && e.message) || t("Something went wrong")); return undefined;
    }
  }
  function add(el, ...kids) { for (const k of kids.flat(Infinity)) if (k != null && k !== false) el.append(k); return el; }
  function busy(btn, on, label) { if (!btn) return; if (on) { btn.dataset.label = btn.textContent; btn.textContent = label || t("Saving…"); btn.disabled = true; } else { btn.disabled = false; if (btn.dataset.label) btn.textContent = btn.dataset.label; } }

  // ---------- email-style read / unread (localStorage, instant, per workspace + user) ----------
  function readsStorageKey() { return "hh-reads:" + (wsId || "") + ":" + ((me && me.id) || ""); }
  function loadItemReads() {
    itemReads = new Set();
    itemReadsWs = wsId || null;
    itemReadsUser = (me && me.id) || null;
    try {
      const raw = localStorage.getItem(readsStorageKey());
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) parsed.forEach((x) => { if (x) itemReads.add(String(x)); });
      else if (parsed && typeof parsed === "object") Object.keys(parsed).forEach((k) => itemReads.add(k));
    } catch (e) { itemReads = new Set(); }
  }
  function ensureReads() {
    if (itemReadsWs !== (wsId || null) || itemReadsUser !== ((me && me.id) || null)) loadItemReads();
  }
  function itemKey(kind, id) { return String(kind || "") + ":" + String(id || ""); }
  function isItemRead(kind, id) {
    if (!id) return false;
    ensureReads();
    return itemReads.has(itemKey(kind, id));
  }
  function saveItemReads() {
    try { localStorage.setItem(readsStorageKey(), JSON.stringify([...itemReads])); } catch (e) {}
  }
  function attrSel(name, id) {
    const v = String(id).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    return "[" + name + '="' + v + '"]';
  }
  function applyReadClass(el, read) {
    if (!el) return;
    el.classList.toggle("is-read", !!read);
    el.classList.toggle("is-unread", !read);
    el.setAttribute("data-read", read ? "1" : "0");
  }
  function paintItemRead(kind, id, read) {
    if (!id) return;
    const sels = kind === "job" ? [attrSel("data-job", id), attrSel("data-lead", id)]
      : kind === "request" ? [attrSel("data-request", id)]
      : kind === "pub" ? [attrSel("data-pub", id)] : [];
    if (!sels.length) return;
    document.querySelectorAll(sels.join(",")).forEach((el) => applyReadClass(el, read));
    const btn = document.getElementById("read-toggle-" + kind + "-" + id);
    if (btn) btn.textContent = read ? t("Mark unread") : t("Mark read");
  }
  function markItemRead(kind, id) {
    if (!id) return;
    ensureReads();
    const k = itemKey(kind, id);
    if (!itemReads.has(k)) { itemReads.add(k); saveItemReads(); }
    paintItemRead(kind, id, true);
  }
  function markItemUnread(kind, id) {
    if (!id) return;
    ensureReads();
    itemReads.delete(itemKey(kind, id));
    saveItemReads();
    paintItemRead(kind, id, false);
  }
  function titleRow(text, cls, tag) {
    return h("div", { class: "item-title-row" },
      h("span", { class: "unread-dot", "aria-hidden": "true" }),
      h(tag || "div", { class: (cls || "cust") + " wrap-any" }, text));
  }
  function withReadState(el, kind, id) {
    if (el && id) {
      if (kind === "job") { /* data-job / data-lead already set by the card */ }
      applyReadClass(el, isItemRead(kind, id));
    }
    return el;
  }
  function onUseMarkRead(kind, id, node) {
    if (!node || !id) return node;
    node.addEventListener("click", () => markItemRead(kind, id));
    return node;
  }
  function readToggleBtn(kind, id) {
    if (!id) return null;
    return h("button", {
      type: "button",
      class: "link read-toggle",
      id: "read-toggle-" + kind + "-" + id,
      onclick: (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (isItemRead(kind, id)) markItemUnread(kind, id);
        else markItemRead(kind, id);
      }
    }, isItemRead(kind, id) ? t("Mark unread") : t("Mark read"));
  }
  function unreadCount(kind, list, idOf) {
    return (list || []).reduce((n, row) => n + (isItemRead(kind, idOf ? idOf(row) : row && row.id) ? 0 : 1), 0);
  }
  // finish a write: queued / ok / error. Immediate errors are shown inline and
  // NOT left in the needs-attention list (the person is looking at them).
  function settle(res, opId, errEl) {
    if (res.queued) { toast(res.duplicateTap ? t("Already saving that") : t("Saved on this phone · Pending sync")); return "queued"; }
    if (res.error) { client.discardFailed(opId); if (errEl) errEl.textContent = res.error.message; else toast(res.error.message); return "error"; }
    return "ok";
  }

  // ---------- show / hide password (every type=password field in /app/) ----------
  function pwField(input) {
    const shown = () => input.type === "text";
    const sync = () => {
      const on = shown();
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      btn.setAttribute("aria-label", on ? t("Hide password") : t("Show password"));
      btn.textContent = on ? t("Hide") : t("Show");
    };
    const btn = h("button", { type: "button", class: "pw-toggle", id: input.id ? input.id + "-toggle" : null, "data-pw-toggle": "",
      onclick: (e) => {
        e.preventDefault();
        const start = input.selectionStart, end = input.selectionEnd, val = input.value, had = document.activeElement === input;
        input.type = shown() ? "password" : "text";
        if (input.value !== val) input.value = val; // iOS Safari can drop the value when flipping type
        sync();
        try {
          if (had) input.focus({ preventScroll: true });
          if (had && typeof start === "number" && input.setSelectionRange) input.setSelectionRange(start, end);
        } catch (err) {}
      } });
    sync();
    return h("div", { class: "pw-field" }, input, btn);
  }
  // ---------- sign in ----------
  function wantsLoginScreen() {
    try {
      const q = new URLSearchParams(location.search);
      if ((q.get("mode") || "").toLowerCase() === "login") return true;
    } catch (e) {}
    const hash = (location.hash || "").replace(/^#\/?/, "").split("?")[0].toLowerCase();
    return hash === "login";
  }
  function viewLogin(msg, opts) {
    const mode = (opts && opts.mode) || "login";
    const prefill = (opts && opts.email) || "";
    if (mode === "forgot" || mode === "sent") return viewForgotPassword(prefill, mode === "sent", msg);
    const err = h("p", { class: "err", id: "login-err", role: "alert" }, msg || "");
    const btn = h("button", { class: "primary block", type: "submit", id: "signin" }, t("Log In"));
    const email = h("input", { id: "username", name: "username", autocomplete: "username", autocapitalize: "none", spellcheck: "false", required: true, maxlength: 120, inputmode: B ? null : "email", value: prefill });
    const form = h("form", { id: "login-form", autocomplete: "on", onsubmit: async (e) => {
      e.preventDefault(); const f = new FormData(form); err.textContent = ""; busy(btn, true, t("Signing in…"));
      try { me = await client.login(f.get("username"), f.get("password")); location.hash = "#/"; await route(); }
      catch (x) { err.textContent = x && x.code === "network" ? t("No signal. Sign-in needs internet.") : (x.message || t("Couldn't sign in")); busy(btn, false); }
    } },
      h("label", { for: "username" }, B ? t("Username") : t("Email")),
      email,
      h("label", { for: "password" }, t("Password")),
      pwField(h("input", { id: "password", name: "password", type: "password", autocomplete: "current-password", required: true, maxlength: 100 })),
      B ? null : h("button", { type: "button", class: "link forgot-link", id: "forgot-password", onclick: () => viewForgotPassword(email.value || "", false, "") }, t("Forgot password?")),
      h("div", { class: "gap" }), btn, err);
    const tabs = h("div", { class: "auth-tabs", role: "tablist", "aria-label": t("Log In") },
      h("button", { type: "button", class: "tab", role: "tab", "aria-pressed": "true", id: "auth-tab-login" }, t("Log In")),
      h("a", { class: "btn tab", id: "auth-tab-signup", href: "https://handhop.klcautomation.net/join/" }, t("Create your login")));
    show(h("section", { class: "login" },
      h("img", { class: "logo", src: "icons/icon-192.png", alt: "" }),
      h("h1", { id: "login-title" }, t("Log In")),
      h("p", { class: "muted" }, t("Sign in to see your jobs, schedule and pay.")),
      tabs, form,
      h("p", { class: "small muted auth-alt" }, t("First time here? Create your login at HandHop."), " ",
        h("a", { href: "https://handhop.klcautomation.net/join/" }, t("Create your login"))),
      h("p", { class: "small muted", id: "login-legal" }, t("By signing in or creating a login you agree to our") + " ", legalLinks(), "."),
      B && B.banner ? h("p", { class: "test-banner" }, B.banner) : null));
  }
  function viewForgotPassword(email, sent, msg) {
    const err = h("p", { class: "err", id: "forgot-err", role: "alert" }, sent ? "" : (msg || ""));
    const ok = h("p", { class: "ok-msg", id: "forgot-ok", hidden: !sent }, sent ? t("Check your email for a reset link") : "");
    const btn = h("button", { class: "primary block", type: "submit", id: "forgot-send" }, t("Send reset link"));
    const emailIn = h("input", { id: "forgot-email", name: "email", type: "email", autocomplete: "username", autocapitalize: "none", spellcheck: "false", required: true, maxlength: 120, inputmode: "email", value: email || "" });
    const form = h("form", { id: "forgot-form", onsubmit: async (e) => {
      e.preventDefault();
      err.textContent = "";
      ok.hidden = true;
      const em = String(emailIn.value || "").trim();
      if (!em) { err.textContent = t("Enter your email first."); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { err.textContent = t("Enter a valid email address."); return; }
      busy(btn, true, t("Sending…"));
      try {
        await client.resetPasswordForEmail(em, "https://handhop.klcautomation.net/app/");
        busy(btn, false);
        ok.textContent = t("Check your email for a reset link");
        ok.hidden = false;
        toast(t("Check your email for a reset link"));
      } catch (x) {
        busy(btn, false);
        err.textContent = x && x.code === "network" ? t("No signal. Sending a reset email needs internet.") : ((x && x.message) || t("Couldn't send the reset email. Try again."));
      }
    } },
      h("label", { for: "forgot-email" }, t("Email")),
      emailIn,
      h("div", { class: "gap" }), btn, ok, err);
    show(h("section", { class: "login" },
      h("img", { class: "logo", src: "icons/icon-192.png", alt: "" }),
      h("h1", { id: "forgot-title" }, t("Forgot password?")),
      h("p", { class: "muted" }, t("Enter the email for your HandHop login and we'll send a reset link.")),
      form,
      h("button", { type: "button", class: "link", id: "forgot-back", onclick: () => viewLogin("", { email: emailIn.value || "" }) }, t("Back to Log In"))));
  }

  // ---------- invite / recovery links + t("Set your password") ----------
  // Supabase sends people to the Site URL with #access_token=…&refresh_token=…&type=invite|recovery
  // (or #error=…&error_code=otp_expired). Take it off the address bar and history at once so the
  // tokens are never left in the URL, a screenshot, or a shared link.
  function stripAuthParams() {
    let search = location.search;
    try {
      const q = new URLSearchParams(location.search);
      ["code", "token_hash", "token", "type", "error", "error_code", "error_description"].forEach((k) => q.delete(k));
      const s = q.toString();
      search = s ? "?" + s : "";
    } catch (e) {}
    try { history.replaceState(null, "", location.pathname + search + "#/"); } catch (e) {}
  }
  function takeLink() {
    const raw = location.hash.replace(/^#\/?/, "");
    if (/(^|&)(access_token|error_code|error)=/.test(raw)) {
      const q = new URLSearchParams(raw);
      try { history.replaceState(null, "", location.pathname + location.search + "#/"); } catch (e) {}
      if (q.get("error") || q.get("error_code")) return { error: q.get("error_code") || q.get("error") };
      const type = (q.get("type") || "").toLowerCase();
      return { type: ["invite", "recovery", "magiclink", "signup", "email_change"].includes(type) ? type : "link",
        params: { access_token: q.get("access_token") || "", refresh_token: q.get("refresh_token") || "", expires_at: q.get("expires_at") || "", expires_in: q.get("expires_in") || "" } };
    }
    try {
      const q = new URLSearchParams(location.search);
      const typ = (q.get("type") || "").toLowerCase();
      const code = q.get("code") || "";
      const tokenHash = q.get("token_hash") || "";
      if (q.get("error") || q.get("error_code")) {
        if (q.get("error_description") || typ === "recovery" || typ === "invite" || typ === "magiclink") {
          const err = q.get("error_code") || q.get("error");
          stripAuthParams();
          return { error: err };
        }
      }
      if (code || tokenHash) {
        stripAuthParams();
        const type = ["invite", "recovery", "magiclink", "signup", "email_change"].includes(typ) ? typ : "recovery";
        return { type, params: { access_token: "", refresh_token: "", code, token_hash: tokenHash, type } };
      }
    } catch (e) {}
    return null;
  }
  function viewLinkProblem(msg) {
    show(h("section", { class: "login" }, h("img", { class: "logo", src: "icons/icon-192.png", alt: "" }),
      h("h1", { id: "link-problem" }, t("This link didn't work")),
      h("p", {}, msg || t("This sign-in link has expired or was already used. Ask Jacob to send you a new one.")),
      h("p", { class: "small muted" }, "Links work once and only for a short time. If you already set a password, just sign in."),
      h("button", { class: "primary block", id: "to-signin", onclick: () => { location.hash = "#/"; route(); } }, t("Go to sign in"))));
  }
  async function handleLink(link) {
    if (link.error) return viewLinkProblem(/expired|otp/i.test(link.error) ? t("This sign-in link has expired or was already used. Ask Jacob to send you a new one.") : "");
    try { me = await client.adoptLink(link.params); }
    catch (e) { me = null; return viewLinkProblem(e && e.code === "network" ? t("No signal. Connect to the internet, then tap the link in the email again.") : e && e.message); }
    return viewSetPassword(link.type);
  }
  function viewSetPassword(kind) {
    const err = h("p", { class: "err", id: "setpw-err", role: "alert" });
    const btn = h("button", { class: "primary block", type: "submit", id: "setpw-save" }, t("Save password"));
    const pw1 = h("input", { id: "new-password", name: "new-password", type: "password", autocomplete: "new-password", required: true, maxlength: 72 });
    const pw2 = h("input", { id: "new-password2", name: "new-password2", type: "password", autocomplete: "new-password", required: true, maxlength: 72 });
    const form = h("form", { id: "setpw-form", onsubmit: async (e) => {
      e.preventDefault(); err.textContent = "";
      const a = pw1.value, b = pw2.value;
      if (a.length < 10) { err.textContent = t("Use at least 10 characters."); return; }
      if (a.length > 72) { err.textContent = t("Use 72 characters or fewer."); return; }
      if (a !== b) { err.textContent = t("The two passwords don't match."); return; }
      if (/^(.)\1+$/.test(a) || /^(0123456789|1234567890|password\d*|qwerty\w*)$/i.test(a)) { err.textContent = t("That password is too easy to guess."); return; }
      busy(btn, true, t("Saving…"));
      try {
        await client.setPassword(a); pw1.value = ""; pw2.value = "";
        me = await client.me(); toast("Password saved. You're signed in.");
        location.hash = "#/"; await route();
      } catch (x) {
        busy(btn, false);
        if (x && x.code === "unauthenticated") { me = null; return viewLinkProblem(x.message); }
        err.textContent = x && x.code === "network" ? t("No signal. Saving a password needs internet.") : (x && x.message) || t("Couldn't save the password.");
      }
    } },
      // the email field lets iPhone Passwords / iCloud Keychain save the new login
      h("label", { for: "setpw-email" }, t("Email")),
      h("input", { id: "setpw-email", name: "email", autocomplete: "username", readonly: true, value: client.email() || "" }),
      h("label", { for: "new-password" }, t("New password (10+ characters)")), pwField(pw1),
      h("label", { for: "new-password2" }, t("Type it again")), pwField(pw2),
      h("div", { class: "gap" }), btn, err);
    show(h("section", { class: "login" }, h("img", { class: "logo", src: "icons/icon-192.png", alt: "" }),
      h("h1", { id: "setpw-title" }, kind === "recovery" ? t("Set a new password") : t("Set your password")),
      h("p", { class: "muted" }, kind === "invite" ? "Welcome to HandHop Crew" + (me && me.name && me.name !== "Me" ? ", " + me.name : "") + ". Pick a password to finish setting up your login."
        : kind === "recovery" ? t("Pick a new password for your login.") : t("Pick your own password before you go on. Don't reuse the temporary one.")),
      form,
      h("p", { class: "small muted", id: "setpw-legal" }, t("By setting your password and continuing you agree to our") + " ", legalLinks(), "."),
      h("button", { class: "link", id: "setpw-signout", onclick: () => signOut() }, t("Not you? Sign out"))));
  }

  // ---------- pending (outbox) overlay ----------
  function pendingOps(jobId) { return client.pendingFor(jobId); }
  function pendingPay(jobId) { return pendingOps(jobId).filter((o) => o.method === "recordPayment" && o.args[1].kind === "payment").reduce((a, o) => a + (C.parseCents(o.args[1].amount) || 0), 0); }
  function expectedVersion(job) { return job.version + pendingOps(job.id).filter((o) => BUMPS.includes(o.method)).length; }

  function syncBar() {
    const n = client.outbox.length, f = client.failed.length;
    const out = [];
    if (!client.online) out.push(h("p", { class: "sync off", id: "offline-bar" }, "No signal · showing what's saved on this phone"));
    if (n) out.push(h("p", { class: "sync", id: "pending-bar" }, n + (n === 1 ? " change" : " changes") + " waiting to send · Pending sync"));
    if (client.needsSignIn) out.push(h("p", { class: "sync warn", id: "signin-bar" }, "Sign in again to send your saved changes. Nothing is lost."));
    if (f) out.push(h("button", { class: "attn block", id: "attention-link", onclick: () => go("#/attention") }, f + (f === 1 ? " change needs" : " changes need") + " your attention"));
    return out;
  }

  // ---------- owner home (p13 calm layout; same layout for everyone, contents follow the role) ----------
  // One next-step card, four plain tiles, trust lines, a collapsed More, availability, and a short Today list.
  function greeting() {
    let hr = 9;
    try { hr = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" }).format(new Date())) % 24; } catch (e) { /* old browser: morning */ }
    return hr < 12 ? t("Good morning") : hr < 17 ? t("Good afternoon") : t("Good evening");
  }
  function townOf(addr) {
    const parts = String(addr || "").split(",").map((s) => s.trim()).filter(Boolean);
    return parts.length >= 3 ? parts[parts.length - 2] : parts.length === 2 ? parts[1].replace(/\s+[A-Z]{2}(\s+\d{5}(-\d{4})?)?$/, "") : "";
  }
  function moreRow(id, label, hash, extra) {
    return h("button", Object.assign({ type: "button", class: "hh-more-row", id, onclick: () => go(hash) }, extra || {}), label);
  }
  function asMoreRow(btn) {
    if (!btn || !btn.classList) return null;
    btn.querySelectorAll(".q-ico-well").forEach((n) => n.remove());
    btn.className = "hh-more-row";
    btn.type = "button";
    return btn;
  }
  // Everything that is not a daily driver lives here (home "More" and the #/more screen share it).
  function moreItems(o) {
    const opts = o || {};
    const none = () => null;
    const extras = [];
    if (window.HHPhase1 && can("lead:decide")) extras.push(window.HHPhase1.dashButton(null));
    if (window.HHPhase2) extras.push(...window.HHPhase2.dashButtons(none));
    if (window.HHPhase3) extras.push(...window.HHPhase3.dashButtons(none));
    const unseen = opts.unseen || 0;
    const myN = opts.myJobN || 0;
    return h("div", { class: "hh-more-list", id: opts.id || "more-list" },
      moreRow("more-new", t("Add a job"), "#/new"),
      moreRow("more-my-jobs", t("My Jobs") + (myN ? " (" + myN + ")" : ""), "#/my-jobs"),
      moreRow("more-map", t("Job map"), "#/map"),
      moreRow("more-near", t("Jobs near me"), "#/near"),
      moreRow("more-leads", t("Live Local Leads (Public Feed)"), "#/leads"),
      moreRow("more-money", t("Money"), "#/money"),
      can("money:all") ? moreRow("more-payments", t("Payments"), "#/payments") : null,
      moreRow("more-expense", t("Add an expense"), "#/expense"),
      moreRow("more-voice-quote", t("Voice to Quote"), "#/voice-quote"),
      can("slot:read") ? moreRow("more-open-slot", can("slot:write") ? t("Post an afternoon opening") : t("Afternoon openings"), "#/open-slot") : null,
      moreRow("more-alerts", t("Alerts") + (unseen ? " (" + unseen + ")" : ""), "#/alerts"),
      extras.map(asMoreRow),
      h("button", { type: "button", class: "hh-more-row hh-more-row-stack", id: "more-snap-spot", onclick: () => go("#/snap-spot") },
        h("span", { class: "hh-more-title" }, t("Snap and Spot")),
        h("span", { class: "hh-more-sub" }, t("Photo parts, estimates, and upgrades"))),
      h("button", { type: "button", class: "hh-more-row hh-more-row-stack", id: "more-safe-job", onclick: () => go("#/safe-job") },
        h("span", { class: "hh-more-title" }, t("Safe Job")),
        h("span", { class: "hh-more-sub" }, t("Outside lead shield, safety check-in, and evidence pack"))),
      moreRow("more-rates", t("Typical local rates"), "#/rates"),
      me.platformAdmin && window.HHOwner ? moreRow("more-owner", t("Owner Stats & Issues"), "#/owner") : null,
      me.platformAdmin ? moreRow("klc-admin-link", t("KLC admin"), "#/admin") : null,
      me.memberships.length > 1 ? moreRow("switch-ws", t("Switch workspace"), "#/ws") : null,
      h("button", { type: "button", class: "hh-more-row hh-more-quiet", id: opts.id === "more-screen-list" ? "more-signout" : "signout", onclick: () => signOut() }, t("Sign out")));
  }
  // ---------- Past-due scheduled homeowner job closeout (branch only) ----------
  // A homeowner request this workspace claimed and scheduled, whose scheduled date and time have passed, and that is
  // not completed or released yet. Reads only the signed-in crew's own list (hh_list_job_requests); the completion
  // uses the same authenticated hh_complete_job_request call as the "Mark completed" button on the request card.
  const REVIEW_PAGE = "https://handhop.klcautomation.net/post-a-job/";
  const CLOSEOUT_KEY = () => "hh-closeout-review:" + (me ? me.id : "") + ":" + (wsId || "");
  function louHM() {
    try { return new Intl.DateTimeFormat("en-GB", { timeZone: "America/Kentucky/Louisville", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date()); }
    catch (e) { const d = new Date(); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); }
  }
  function isPastDueScheduled(r) {
    if (!r || !isMine(r) || !can("request:act")) return false;
    if (r.status === "completed" || r.status === "closed" || r.status === "cancelled") return false;
    if (C.requestStage(r) !== "scheduled") return false;
    const d = String(r.scheduledDate || ""), tm = String(r.scheduledTime || "").slice(0, 5);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
    const day = today();
    if (d < day) return true;
    return d === day && !!tm && tm < louHM();
  }
  function pastDueScheduled(list) {
    return (Array.isArray(list) ? list : []).filter(isPastDueScheduled)
      .sort((a, b) => (String(a.scheduledDate) + " " + String(a.scheduledTime || "")).localeCompare(String(b.scheduledDate) + " " + String(b.scheduledTime || "")));
  }
  function readCloseoutReview() {
    try { const v = JSON.parse(sessionStorage.getItem(CLOSEOUT_KEY()) || "null"); return v && v.id ? v : null; } catch (e) { return null; }
  }
  function saveCloseoutReview(r) {
    try {
      sessionStorage.setItem(CLOSEOUT_KEY(), JSON.stringify({ id: r.id, title: r.title || "", town: r.townOrZip || "", date: r.scheduledDate || "",
        first: firstNameOf(r.customerName), phone: e164(r.customerPhone), email: r.customerEmail || "" }));
    } catch (e) { /* private mode */ }
  }
  function clearCloseoutReview() { try { sessionStorage.removeItem(CLOSEOUT_KEY()); } catch (e) { /* private mode */ } }
  // The homeowner's private status link holds the review form, and its token is only ever given to the homeowner.
  // So the crew shares the HandHop request status page and asks the homeowner to open the status link HandHop sent them.
  function reviewMessage(v) {
    const es = (window.HH_I18N && HH_I18N.getLang && HH_I18N.getLang()) === "es";
    const hi = v.first ? (es ? "Hola, " + v.first + ":" : "Hi " + v.first + ",") : (es ? "Hola:" : "Hi,");
    return es
      ? hi + " gracias por elegir una cuadrilla local en HandHop. ¿Cómo lo hicimos? Abra el enlace de estado de su solicitud que le envió HandHop (" + REVIEW_PAGE + ") y deje su reseña verificada de la cuadrilla. Su reseña se queda en HandHop. ¡Gracias!"
      : hi + " thank you for choosing a local crew on HandHop. How did we do? Open the status link for your request that HandHop sent you (" + REVIEW_PAGE + ") and leave your Verified Crew Review. Your review stays on HandHop. Thank you!";
  }
  async function copyTextSafe(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* fall back */ }
    try {
      const ta = h("textarea", { readonly: true, "aria-hidden": "true", style: "position:fixed;left:-9999px;top:0" });
      ta.value = text; document.body.appendChild(ta); ta.select();
      const ok = document.execCommand("copy"); ta.remove(); return ok;
    } catch (e) { return false; }
  }
  async function markPastDueCompleted(r, btn, errEl) {
    busy(btn, true, t("Saving…"));
    const mid = window.HHSync.rid("m_");
    const res = await client.write("completeJobRequest", [wsId, r.id], { mid, label: t("Mark this job completed") });
    const st = settle(res, mid, errEl);
    if (st !== "ok") { busy(btn, false, t("Mark this job completed")); if (st === "queued" && errEl) errEl.textContent = t("Saved on this phone. The review step opens once it syncs."); return; }
    saveCloseoutReview(r);
    toast(t("Marked completed"));
    route();
  }
  function closeoutWhen(v) {
    return [v.title || t("Job"), v.town, v.date ? fmtDay(v.date) : ""].filter(Boolean).join(" · ");
  }
  function pastDueCloseoutCard(r, n) {
    const err = inlineErr("closeout-err");
    const v = { title: r.title, town: r.townOrZip, date: r.scheduledDate };
    return h("section", { class: "hh-next hh-closeout", id: "next-step", "data-closeout": "past-due", "data-request": r.id },
      h("p", { class: "hh-next-kicker" }, t("Next step")),
      h("h2", { class: "hh-next-title", id: "next-title" }, t("Your scheduled job has passed. Is it finished?")),
      h("p", { class: "hh-closeout-job wrap-any", id: "closeout-job" }, closeoutWhen(v)),
      h("p", { class: "hh-next-body" }, t("Mark it completed, then send the homeowner a How Did We Do? note to collect a Verified Crew Review on HandHop.")),
      n > 1 ? h("p", { class: "small muted", id: "closeout-more" }, t("{n} scheduled jobs are past their date. This is the oldest one.", { n })) : null,
      err,
      h("div", { class: "hh-next-actions" },
        h("button", { type: "button", class: "primary hh-next-cta", id: "closeout-complete", onclick: (e) => markPastDueCompleted(r, e.currentTarget, err) }, t("Mark this job completed")),
        h("button", { type: "button", class: "link hh-next-alt", id: "closeout-open", onclick: () => go("#/my-jobs") }, t("Open My Jobs"))));
  }
  function reviewFollowUpCard(v, opts) {
    opts = opts || {};
    const msg = reviewMessage(v);
    const status = h("p", { class: "small hh-review-status", id: opts.inline ? null : "review-followup-status", role: "status", "aria-live": "polite" });
    const copyBtn = (label, text, id) => h("button", { type: "button", class: id === "review-copy-msg" ? "primary hh-next-cta" : "btn", id: opts.inline ? null : id, "data-review-copy": id, onclick: async () => {
      status.textContent = (await copyTextSafe(text)) ? t("Copied. Paste it into a text or email to the homeowner.") : t("Could not copy. Select the message and copy it.");
    } }, label);
    const es = (window.HH_I18N && HH_I18N.getLang && HH_I18N.getLang()) === "es";
    const kids = [
      h("p", { class: "hh-next-kicker" }, t("Marked completed")),
      h("h2", { class: "hh-next-title", id: opts.inline ? null : "next-title" }, t("How Did We Do?")),
      h("p", { class: "hh-closeout-job wrap-any" }, closeoutWhen(v)),
      h("p", { class: "hh-next-body" }, t("Send the homeowner this note so they can leave a Verified Crew Review. Reviews stay here on HandHop.")),
      h("div", { class: "hh-next-actions" },
        copyBtn(t("Copy review message"), msg, "review-copy-msg"),
        copyBtn(t("Copy review link"), REVIEW_PAGE, "review-copy-link"),
        v.phone ? h("a", { class: "btn", "data-review-sms": "1", href: "sms:" + v.phone + "?&body=" + encodeURIComponent(msg) }, t("Text homeowner")) : null,
        v.email ? h("a", { class: "btn", "data-review-mail": "1", href: "mailto:" + v.email + "?subject=" + encodeURIComponent(es ? "¿Cómo lo hicimos?" : "How Did We Do?") + "&body=" + encodeURIComponent(msg) }, t("Email homeowner")) : null),
      h("p", { class: "small hh-review-page" }, t("Review page") + ": ", h("a", { href: REVIEW_PAGE, target: "_blank", rel: "noopener noreferrer", "data-review-link": "1" }, "handhop.klcautomation.net/post-a-job/")),
      h("p", { class: "hh-review-msg wrap-any", "data-review-msg": "1" }, msg),
      status,
      h("div", { class: "hh-next-actions" }, h("button", { type: "button", class: "link hh-next-alt", "data-review-done": "1", id: opts.inline ? null : "review-followup-done", onclick: () => { clearCloseoutReview(); route(); } }, t("Done"))),
    ];
    return h("section", { class: "hh-next hh-closeout hh-review-followup" + (opts.inline ? " hh-review-inline" : ""), id: opts.inline ? null : "next-step", "data-closeout": "review", "data-request": v.id }, kids);
  }

  function nextStepCard(s) {
    let title, body, cta, hash, alt = null;
    if (s.closeoutReview) return reviewFollowUpCard(s.closeoutReview);
    if (s.pastDue) return pastDueCloseoutCard(s.pastDue, s.pastDueN || 1);
    if (s.newN > 0) {
      title = s.newN === 1 ? t("You have 1 new lead nearby. Tap to see it.") : t("You have {n} new leads nearby. Tap to see them.", { n: s.newN });
      body = t("Neighbors posted these nearby. Each number goes to one crew only.");
      cta = t("See the leads"); hash = s.newHash;
    } else if (s.toScheduleN > 0) {
      title = s.toScheduleN === 1 ? t("You have 1 lead to schedule. Open it.") : t("You have {n} leads to schedule. Open them.", { n: s.toScheduleN });
      body = t("Call or text them, then pick a date and time.");
      cta = t("Schedule it"); hash = "#/my-jobs";
    } else if (s.nextJob) {
      const j = s.nextJob, town = townOf(j.address), when = j.start ? fmtTime(j.start) : "";
      title = when && town ? t("Your next job is at {time} in {town}. Open it.", { time: when, town })
        : when ? t("Your next job is at {time}. Open it.", { time: when })
          : t("You have a job today: {service}. Open it.", { service: j.service || t("Job") });
      body = [j.service, j.assignedTo ? t("{name} is on this one.", { name: short(nameOf(j.assignedTo)) }) : t("No one is on this one yet.")].filter(Boolean).join(" · ");
      cta = t("Open"); hash = "#/job/" + encodeURIComponent(j.id);
    } else if (s.followN > 0) {
      title = s.followN === 1 ? t("You have 1 lead to follow up.") : t("You have {n} leads to follow up.", { n: s.followN });
      body = t("Call or text them, then pick a date and time to turn each one into a job.");
      cta = t("See the leads"); hash = "#/leads";
    } else if (s.owed) {
      title = t("{name} still owes {amount}. Record it.", { name: s.owed.customerName, amount: C.fmtMoney(s.owed.money.owed) });
      body = t("Tap to open the job and record the payment.");
      cta = t("Record payment"); hash = "#/job/" + encodeURIComponent(s.owed.id);
    } else {
      title = t("No leads waiting. Post an afternoon opening, or add a job.");
      body = t("Neighbors see your opening on HandHop and can book you for that time.");
      if (can("slot:write")) { cta = t("Post an afternoon opening"); hash = "#/open-slot"; alt = h("button", { type: "button", class: "link hh-next-alt", id: "next-alt", onclick: () => go("#/new") }, t("Add a job")); }
      else { cta = t("Add a job"); hash = "#/new"; }
    }
    return h("section", { class: "hh-next", id: "next-step" },
      h("p", { class: "hh-next-kicker" }, t("Next step")),
      h("h2", { class: "hh-next-title", id: "next-title" }, title),
      body ? h("p", { class: "hh-next-body" }, body) : null,
      h("div", { class: "hh-next-actions" },
        h("button", { type: "button", class: "primary hh-next-cta", id: "next-cta", onclick: () => go(hash) }, cta), alt));
  }
  function homeTile(id, title, sub, hash, primary) {
    return h("button", { type: "button", class: "hh-tile" + (primary ? " is-primary" : ""), id, onclick: () => go(hash) },
      h("strong", {}, title), h("span", {}, sub));
  }
  function homeJobCard(j) {
    const open = h("button", { class: "primary hh-open", onclick: () => { markItemRead("job", j.id); go("#/job/" + encodeURIComponent(j.id)); } }, t("Open"));
    const town = townOf(j.address);
    return withReadState(h("article", { class: "card job hh-home-job", "data-job": j.id },
      h("div", { class: "when" }, [j.start ? fmtTime(j.start) : t("Any time"), j.service, town].filter(Boolean).join(" · ")),
      titleRow(j.customerName, "cust"),
      h("div", { class: "meta" }, j.assignedTo ? t("{name} is on this one.", { name: short(nameOf(j.assignedTo)) }) : t("No one is on this one yet.")),
      h("div", { class: "actions hh-one-action" }, open)), "job", j.id);
  }
  async function viewDashboard() {
    const day = today();
    const res = await guard(() => Promise.all([client.call("listJobs", wsId), client.call("getStatus", wsId),
      client.call("notifications").catch(() => [])]));
    if (!res) return viewOffline();
    const [jobs, status, notes] = res;
    let incoming = [];
    if (can("request:read")) {
      try {
        const listed = await client.call("listJobRequests", wsId);
        incoming = Array.isArray(listed) ? listed : [];
      } catch (e) { incoming = []; }
    }
    const pendingRequests = incoming.filter((r) => r.status === "pending_review").length;
    const sorted = jobs.slice().sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
    const live = sorted.filter((j) => j.status !== "cancelled" && !C.isLead(j));
    const todays = live.filter((j) => j.date === day);
    const leads = can("lead:decide") ? jobs.filter((j) => j.status === "new") : [];
    const myStatus = status[me.id] || { available: false };
    const unseen = notes.filter((n) => !n.seen).length;
    const newJobs = client.outbox.filter((o) => o.method === "createJob" && o.args[0] === wsId);
    // Jobs = scheduled work only. Claimed-but-unscheduled requests are leads to schedule, counted separately.
    const toScheduleN = incoming.filter((r) => isMine(r) && C.requestStage(r) === "claimed").length;
    const myJobN = C.filterMyJobs(live, me.id, "active").length + incoming.filter((r) => isMine(r) && C.requestStage(r) === "scheduled").length;
    // Two different things, counted separately (p16):
    //  poolN   = real open requests in the neighbor pool (hh_job_requests, unclaimed). "New leads nearby" + the neighbor line.
    //  followN = the owner's own imported leads (jobs with status "new"). "Leads to follow up", linked to #/leads. Nothing here was posted by a neighbor.
    const poolN = can("request:read") ? incoming.filter((r) => isUnclaimedIncoming(r) && !isMine(r)).length : 0;
    const followN = leads.length;
    const newN = poolN;
    const newHash = "#/requests";
    const nowHM = new Intl.DateTimeFormat("en-GB", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
    const nextJob = todays.find((j) => j.status !== "done" && (!j.start || j.start >= nowHM)) || todays.find((j) => j.status !== "done") || null;
    const owed = can("money:all") ? live.find((j) => j.money && j.money.owed > 0 && j.date <= day) || null : null;

    const firstName = String(me.name || "").trim().split(/\s+/)[0] || "";
    const header = h("header", { class: "hh-home-top" },
      h("div", { class: "hh-brand" },
        h("img", { src: "icons/icon-192.png", width: "44", height: "44", alt: "", class: "hh-brand-mark" }),
        h("div", { class: "hh-brand-text" },
          h("h1", { class: "hh-hello wrap-any", id: "me-name" }, greeting() + (firstName ? ", " + firstName : "")),
          h("p", { class: "hh-where wrap-any", id: "ws-name" }, short(ws.name)),
          ws.billing && ws.billing.founder ? h("span", { class: "pill founder", id: "founder-pill" }, t("Founder · no subscription fee")) : null)),
      h("div", { class: "top-actions" }, window.HHPhase2 ? window.HHPhase2.bellButton() : null));

    const members = ws.members || [];
    const availN = members.filter((m) => (status[m.id] || {}).available).length;
    const tiles = h("nav", { class: "hh-tiles", id: "home-tiles", "aria-label": t("Main") },
      newN > 0 ? homeTile("tile-new", t("New leads"), t("{n} waiting nearby", { n: newN }), newHash, true)
        : followN > 0 ? homeTile("tile-new", t("Leads to follow up"), t("{n} waiting", { n: followN }), "#/leads", true)
          : homeTile("tile-new", t("New leads"), t("Nothing waiting right now"), newHash, false),
      homeTile("tile-crews", t("Crews"), members.length > 1 ? t("{a} of {n} available", { a: availN, n: members.length }) : (myStatus.available ? t("You're available") : t("You're off")), "#/crews"),
      homeTile("tile-reviews", t("Reviews"), t("Verified Crew Reviews"), "#/reviews"),
      homeTile("tile-settings", t("Settings"), t("Alerts, login, more"), "#/settings"));

    const trust = h("ul", { class: "hh-trust", id: "home-trust" },
      h("li", {}, t("No fees per job for crews")),
      h("li", {}, t("A homeowner's number goes to one crew only")),
      h("li", {}, t("Verified Crew Reviews stay here on HandHop")));

    const more = h("details", { class: "hh-more", id: "home-more" },
      h("summary", { id: "home-more-toggle" }, t("More")),
      moreItems({ unseen, myJobN, id: "more-list" }));

    const avail = h("div", { class: "hh-avail " + (myStatus.available ? "on" : "off"), id: "avail-row" },
      h("p", { id: "avail-text" }, myStatus.available ? t("You're available for jobs") : t("You're off right now")),
      h("button", { type: "button", id: "avail", "aria-pressed": String(!!myStatus.available),
        onclick: async (e) => { busy(e.currentTarget, true, "…"); const mid = window.HHSync.rid("m_"); const r = await client.write("setAvailable", [!myStatus.available], { mid, label: "Availability" }); settle(r, mid); route(); } },
        myStatus.available ? t("I'm off") : t("I'm available")),
      h("p", { class: "tiny muted", id: "avail-map-note" }, t("While you're available, homeowners see your crew on the HandHop map for today, by town only.")));

    const pendingNew = newJobs.map((o) => h("article", { class: "card job pending", "data-pending": o.id },
      h("div", { class: "when" }, fmtDay(o.args[1].date) + (o.args[1].start ? " · " + fmtTime(o.args[1].start) : "")),
      h("div", { class: "cust wrap-any" }, C.cleanText(o.args[1].customerName, 80)), h("span", { class: "tag pending" }, t("Pending sync"))));
    const todayUnread = unreadCount("job", todays);
    const todayBox = h("section", { id: "today", class: "hh-today" },
      h("h2", {}, t("Today") + " · " + fmtDay(day), todayUnread ? h("span", { class: "badge", id: "today-unread" }, String(todayUnread)) : null),
      pendingNew, todays.slice(0, 6).map(homeJobCard),
      !todays.length && !pendingNew.length ? h("p", { class: "empty" }, t("No jobs today.")) : null,
      h("button", { type: "button", class: "link", id: "see-all-jobs", onclick: () => go(can("lead:decide") ? "#/list" : "#/my-jobs") }, t("See all jobs")));

    show(header, window.HHOwner ? window.HHOwner.switcher() : null, B && B.bannerShort ? h("p", { class: "test-banner" }, B.bannerShort) : null, syncBar(),
      (() => { const pd = pastDueScheduled(incoming); return nextStepCard({ newN, newHash, nextJob, owed, toScheduleN, followN, closeoutReview: readCloseoutReview(), pastDue: pd[0] || null, pastDueN: pd.length }); })(), window.HHOwner && window.HHOwner.bookingPromptCard ? window.HHOwner.bookingPromptCard() : null, tiles, window.HHOwner && window.HHOwner.peopleCard ? window.HHOwner.peopleCard() : null, window.HHOwner && window.HHOwner.visitorsCard ? window.HHOwner.visitorsCard() : null, trust, more, avail, todayBox, bottomBar());
  }
  // ---------- More (#/more), Crews (#/crews), Reviews (#/reviews), typical rates (#/rates) ----------
  async function viewMore() {
    const notes = await client.call("notifications").catch(() => []);
    const unseen = (notes || []).filter((n) => !n.seen).length;
    show(back(), h("h1", { id: "more-title" }, t("More")), moreItems({ unseen, id: "more-screen-list" }), bottomBar());
  }
  async function viewCrews() {
    const day = today();
    const res = await guard(() => Promise.all([client.call("listJobs", wsId), client.call("getStatus", wsId)]));
    if (!res) return viewOffline();
    const [jobs, status] = res;
    const live = jobs.filter((j) => j.status !== "cancelled" && !C.isLead(j));
    const rows = (ws.members || []).map((m) => {
      const n = live.filter((j) => j.assignedTo === m.id && j.date === day && j.status !== "done").length;
      const on = (status[m.id] || {}).available;
      return h("li", { class: "hh-crew-row", "data-member": m.id },
        h("div", {}, h("strong", { class: "wrap-any" }, m.name), h("span", { class: "muted" }, t("{n} open today", { n }))),
        h("span", { class: on ? "hh-pill-on" : "hh-pill-off" }, on ? t("Available") : t("Off")));
    });
    show(back(), syncBar(), h("h1", { id: "crews-title" }, t("Crews")),
      h("p", { class: "muted" }, t("Who is working today and how many jobs each person still has open.")),
      h("section", { class: "card", id: "assignments" }, h("ul", { class: "hh-crew-list" }, rows)),
      h("div", { class: "hh-link-row" },
        h("button", { type: "button", class: "link", id: "crews-my-jobs", onclick: () => go("#/my-jobs") }, t("My Jobs")),
        window.HHPhase2 && can("money:all") ? h("button", { type: "button", class: "link", id: "crews-payouts", onclick: () => go("#/payouts") }, t("Crew Payouts")) : null),
      bottomBar());
  }
  function viewRates() {
    const src = document.querySelector("#hh-rates-ticker .hh-rates-ticker-list:not([aria-hidden])");
    const items = src ? Array.from(src.querySelectorAll("li:not(.hh-rates-note)")).map((li) => {
      const job = li.querySelector(".hh-rates-job"), range = li.querySelector(".hh-rates-range");
      return h("li", {}, h("span", {}, t(job ? job.getAttribute("data-i18n") || job.textContent : "")), h("b", {}, range ? range.textContent : ""));
    }) : [];
    show(back(), h("h1", { id: "rates-title" }, t("Typical local rates")),
      h("p", { class: "muted" }, t("Typical Kentuckiana ranges · Actual quotes vary by job")),
      h("section", { class: "card" }, h("ul", { class: "hh-rates-list", id: "rates-list" }, items)), bottomBar());
  }
  function payRow(j) {
    const pp = pendingPay(j.id);
    const st = pp ? "pending" : j.money.status;
    const who = (j.money.collectors || []).map((id) => short(nameOf(id))).join(", ");
    return h("li", { "data-job": j.id }, h("span", { class: "wrap-any" }, j.customerName),
      h("span", {}, h("span", { class: "tag " + st.replace(" ", "-") }, pp ? t("Pending sync") : tagLabel(st)), who ? " by " + who : ""));
  }
  function moneyCard(m, title, p, note) {
    const cell = (label, v, id) => h("div", {}, h("span", {}, label), h("b", { id: p + "-" + id }, C.fmtMoney(v)));
    return h("section", { id: p === "m" ? "earnings" : "money-range" }, h("h2", {}, title),
      h("p", { class: "small muted" }, t("Only you can see this.")),
      h("div", { class: "money" },
        cell(t("Earned"), m.earned, "earned"), cell(t("Still owed"), m.owed, "owed"),
        cell(t("Expenses"), m.expenses, "expenses"), cell(t("Helper wages"), m.helperWages, "helper"),
        cell(t("Refunds"), m.refunds, "refunds"),
        h("div", { class: "net" }, h("span", {}, t("Net")), h("b", { id: p + "-net" }, C.fmtMoney(m.net)))),
      h("p", { class: "small muted", id: "money-rule" }, note || t("Net = Earned minus refunds, helper wages, and expenses.")),
      p === "m" ? h("button", { class: "link", id: "money-more", onclick: () => go("#/money") }, t("Other days and this week")) : null);
  }
  function jobCard(j, tripBox) {
    const pend = pendingOps(j.id).length;
    const pp = pendingPay(j.id);
    const tags = [h("span", { class: "tag " + (j.status === "done" ? "done" : "") }, statusLabel(j.status))];
    if (pend) tags.push(h("span", { class: "tag pending" }, t("Pending sync")));
    if (j.money) tags.push(pp ? null : h("span", { class: "tag " + j.money.status.replace(" ", "-") }, tagLabel(j.money.status)));
    const open = h("button", { class: "primary", onclick: () => { markItemRead("job", j.id); go("#/job/" + encodeURIComponent(j.id)); } }, t("Open"));
    const dir = j.address || j.lat != null ? onUseMarkRead("job", j.id, h("a", { class: "btn", href: C.navUrl(j), target: "_blank", rel: "noopener" }, "Directions")) : null;
    const call = onUseMarkRead("job", j.id, callBtn(j.customerPhone));
    return withReadState(h("article", { class: "card job", "data-job": j.id },
      h("div", { class: "when" }, (j.start ? fmtTime(j.start) : t("Any time")) + " · " + j.service),
      titleRow(j.customerName, "cust"),
      h("div", { class: "meta wrap-any" }, j.address || t("No address")),
      tripBox || null,
      phoneLine(j.customerPhone),
      h("div", { class: "meta" }, "Assigned: " + short(nameOf(j.assignedTo))), tags,
      h("div", { class: "actions" }, open, dir, call)), "job", j.id);
  }
  function leadCard(j) {
    const open = h("button", { class: "primary", onclick: () => { markItemRead("job", j.id); go("#/job/" + encodeURIComponent(j.id)); } }, t("Open lead"));
    const call = onUseMarkRead("job", j.id, callBtn(j.customerPhone));
    return withReadState(h("article", { class: "card job lead", "data-lead": j.id },
      h("div", { class: "when" }, t("New lead") + " · " + fmtDay(j.date)),
      titleRow(j.customerName, "cust"),
      h("div", { class: "meta wrap-any" }, (j.service || t("No job description")) + (j.address ? " · " + j.address : "")),
      phoneLine(j.customerPhone),
      h("span", { class: "tag lead" }, statusLabel(j.status)),
      h("div", { class: "actions" }, open, call)), "job", j.id);
  }
  function relPublicTime(iso) {
    const ms = Date.parse(iso);
    if (!ms) return "";
    const s = Math.round((Date.now() - ms) / 1000);
    if (s < 60) return t("Just now");
    if (s < 3600) return t("{n} min ago", { n: Math.max(1, Math.floor(s / 60)) });
    if (s < 86400) return t("{n} hr ago", { n: Math.max(1, Math.floor(s / 3600)) });
    const d = Math.floor(s / 86400);
    return d === 1 ? t("Yesterday") : t("{n} days ago", { n: d });
  }
  function isWeatherLead(row) { return row && (row.source === "weather" || row.trade === "Weather Alert"); }
  function publicLeadCard(row) {
    const weather = isWeatherLead(row);
    const pid = row && row.id;
    const cta = weather
      ? onUseMarkRead("pub", pid, h("button", { class: "primary block pub-cta", type: "button", onclick: () => go("#/open-slot") }, t("Post an Open Slot")))
      : onUseMarkRead("pub", pid, h("a", { class: "btn primary block pub-cta", href: row.source_url, target: "_blank", rel: "noopener noreferrer" }, t("Open & Reply")));
    const card = h("article", { class: "card pub-card", "data-source": row.source || "", "data-pub": pid || "" },
      h("div", { class: "pub-card-top" },
        h("span", { class: "source-badge" }, row.source_label || t("Public Feed")),
        row.trade ? h("span", { class: "tag" }, row.trade) : null),
      titleRow(row.title, "pub-title", "h3"),
      row.summary ? h("p", { class: "small wrap-any" }, row.summary) : null,
      h("p", { class: "meta small muted" },
        [row.location, row.pay_text, relPublicTime(row.posted_at || row.fetched_at)].filter(Boolean).join(" · ")),
      h("p", { class: "tiny muted pub-attr" }, t("This came from a public listing, it was not sent to HandHop directly.")),
      cta,
      pid ? readToggleBtn("pub", pid) : null);
    if (pid) {
      card.addEventListener("click", (e) => { if (e.target.closest("a, button")) return; markItemRead("pub", pid); });
    }
    return withReadState(card, "pub", pid);
  }
  function publicLeadsPanel(rows) {
    const trades = ["all", "Gutter & Exterior", "Cleaning", "Lawn & Yard", "Moving & Hauling", "Handyman & Labor", "Mechanics / Mobile Mechanics", "Roofing", "Concrete", "Fence Building", "Weather Alert", "Estate Sale / Turnover", "Property Maintenance", "Commercial / Bid"];
    const labels = { all: t("All") };
    const filter = publicLeadFilter || "all";
    const list = (rows || []).filter((r) => (filter === "all" || r.trade === filter) && (!unreadOnlyLeads || !isItemRead("pub", r && r.id)));
    const unreadN = unreadCount("pub", rows, (r) => r && r.id);
    const chips = h("div", { class: "chips", id: "pub-lead-filters" },
      trades.map((tr) => h("button", {
        type: "button",
        class: "chip" + (filter === tr ? " on" : ""),
        "aria-pressed": String(filter === tr),
        onclick: () => { publicLeadFilter = tr; route(); }
      }, labels[tr] || tr)),
      h("button", {
        type: "button",
        class: "chip unread-filter" + (unreadOnlyLeads ? " on" : ""),
        "aria-pressed": String(!!unreadOnlyLeads),
        id: "pub-unread-filter",
        onclick: () => { unreadOnlyLeads = !unreadOnlyLeads; route(); }
      }, t("Unread") + (unreadN ? " (" + unreadN + ")" : "")));
    const how = h("div", { class: "how-box", id: "pub-leads-how", hidden: !publicHowOpen },
      h("ol", {},
        h("li", {}, t("Pick your trade or view all.")),
        h("li", {}, t('Tap "Open & Reply" on any lead to jump straight to the customer\'s post.')),
        h("li", {}, t("Watch Weather Alerts to post an Open Slot when demand spikes."))));
    const head = h("div", { class: "pub-leads-head" },
      h("h2", { id: "pub-leads-title" }, t("Leads posted around town")),
      h("button", {
        type: "button", class: "how-btn", id: "pub-leads-how-btn",
        "aria-expanded": String(!!publicHowOpen), "aria-controls": "pub-leads-how",
        onclick: () => { publicHowOpen = !publicHowOpen; route(); }
      }, publicHowOpen ? t("Hide how this works") : t("How this works")));
    const help = h("p", { class: "help-box", id: "pub-leads-help" },
      t("Leads neighbors posted around Louisville & Southern Indiana, checked every 30 minutes. Tap any card to see the post and reply, or post an afternoon opening when weather brings more work."));
    const refresh = h("button", { type: "button", class: "block", id: "pub-leads-refresh",
      onclick: async (e) => { busy(e.currentTarget, true, t("Refreshing…")); await viewLeads(); } }, t("Refresh leads"));
    const body = list.length ? list.map(publicLeadCard) : h("p", { class: "empty", id: "pub-leads-empty" }, t("No leads in this trade right now. Tap Refresh leads or check back in a bit."));
    return h("section", { class: "pub-leads", id: "pub-leads" }, head, help, how, chips, refresh, body);
  }
  async function viewLeads() {
    const jobs = can("lead:decide") ? await guard(() => client.call("listJobs", wsId)) : [];
    if (can("lead:decide") && !jobs) return viewOffline();
    const open = can("lead:decide") && jobs ? jobs.filter((j) => j.status === "new").sort((a, b) => b.updatedAt - a.updatedAt) : [];
    const declined = can("lead:decide") && jobs ? jobs.filter((j) => j.status === "declined").sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 10) : [];
    let publicRows = [];
    try { publicRows = await client.call("listPublicLeads") || []; }
    catch (e) { if (e && e.code === "unauthenticated") throw e; publicRows = []; }
    const openShown = unreadOnlyLeads ? open.filter((j) => !isItemRead("job", j.id)) : open;
    const declinedShown = unreadOnlyLeads ? declined.filter((j) => !isItemRead("job", j.id)) : declined;
    const boardUnread = unreadCount("job", open);
    const board = can("lead:decide") ? [
      h("section", { id: "leads-open" },
        h("h2", {}, t("Leads to follow up"), boardUnread ? h("span", { class: "badge", id: "leads-unread-badge" }, String(boardUnread)) : null),
        openShown.length ? openShown.map(leadCard) : h("p", { class: "empty" }, unreadOnlyLeads ? t("No unread leads.") : t("No new leads right now."))),
      declinedShown.length ? h("section", { id: "leads-declined" }, h("h2", {}, t("Recently declined")), declinedShown.map(leadCard)) : null
    ] : [];
    show(back(), syncBar(), h("h1", { id: "leads-title" }, t("Leads")),
      publicLeadsPanel(publicRows), ...board, bottomBar());
  }
  function leadSection(j, err) {
    const d = h("input", { id: "lead-date", type: "date", value: today(), required: true });
    const tm = h("input", { id: "lead-time", type: "time", value: "" });
    // default: the person accepting takes it (Jacob 11/30: accept = assign). Crew can be picked too: the assign runs after the accept.
    const who = h("select", { id: "lead-assign" }, h("option", { value: "" }, t("Unassigned")),
      ws.members.map((m) => h("option", { value: m.id, selected: m.id === me.id }, m.name + (m.id === me.id ? " (me)" : ""))));
    const accept = h("button", { class: "primary block", id: "lead-accept", onclick: async (e) => {
      err.textContent = "";
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d.value)) { err.textContent = t("Pick a date."); return; }
      busy(e.currentTarget, true);
      const mid = window.HHSync.rid("m_");
      const r = await client.write("updateJob", [j.id, { status: "scheduled", date: d.value, start: tm.value || "", expectedVersion: expectedVersion(j) }], { mid, label: "Accept lead · " + j.customerName, jobId: j.id });
      if (r.error && r.error.code === "conflict") return showConflict(r, mid, err, { status: "scheduled" });
      if (settle(r, mid, err) === "error") return busy(e.currentTarget, false);
      if (who.value) { const m2 = window.HHSync.rid("m_"); settle(await client.write("assignJob", [j.id, who.value], { mid: m2, label: "Assign " + j.customerName, jobId: j.id }), m2, err); }
      toast(t("Lead accepted · on the schedule")); go("#/");
    } }, t("Book job → put on schedule"));
    const decline = h("button", { class: "block", id: "lead-decline", onclick: async (e) => {
      err.textContent = ""; busy(e.currentTarget, true);
      const mid = window.HHSync.rid("m_");
      const r = await client.write("updateJob", [j.id, { status: "declined", expectedVersion: expectedVersion(j) }], { mid, label: "Pass on lead · " + j.customerName, jobId: j.id });
      if (r.error && r.error.code === "conflict") return showConflict(r, mid, err, { status: "declined" });
      if (settle(r, mid, err) === "error") return busy(e.currentTarget, false);
      toast(t("Passed on this lead")); go("#/");
    } }, t("Pass on this lead"));
    const kids = [h("h2", {}, j.status === "new" ? t("New lead") : t("Passed on")),
      h("p", { class: "small muted" }, j.status === "new" ? t("Pick a day (and time) to put this lead on the schedule, or pass on it. Crew can't see it until you do.") : t("You passed on this lead. You can still accept it.")),
      h("label", { for: "lead-date" }, "Day"), d, h("label", { for: "lead-time" }, t("Time (optional)")), tm,
      h("label", { for: "lead-assign" }, t("Assign to")), who, h("div", { class: "gap" }), accept];
    if (j.status === "new") kids.push(decline);
    return h("section", { class: "card", id: "lead-box" }, kids);
  }
  function bottomBar() {
    // Phone only (hidden at 900px+ in CSS): Jobs / Crews / Reviews / More. No duplicate of the home tiles' "+ Job" or "Today".
    const here = (location.hash.replace(/^#\/?/, "") || "").split("/")[0];
    const JOBS = ["list", "my-jobs", "near", "map", "job", "leads", "requests", "new", "calendar", "bookings"];
    const btn = (id, hash, label, on) => h("button", {
      type: "button",
      id: "bar-" + id,
      class: on ? "on" : "",
      "aria-current": on ? "page" : null,
      onclick: () => go(hash)
    }, label);
    return h("nav", { class: "bar", "aria-label": t("Main") },
      btn("jobs", can("lead:decide") ? "#/list" : "#/my-jobs", t("Jobs"), JOBS.includes(here)),
      btn("crews", "#/crews", t("Crews"), here === "crews" || here === "payouts"),
      btn("reviews", "#/reviews", t("Reviews"), here === "reviews"),
      btn("more", "#/more", t("More"), here === "more" || here === "settings" || here === "rates" || here === "booking-setup" || here === "snap-spot" || here === "voice-quote" || here === "safe-job"));
  }
  // ---------- Back steps back one screen; Home jumps to the dashboard (Dec 16, 2026) ----------
  // Every in-app screen change is a hash change, which pushes a browser history entry. Each entry this app renders gets a
  // small marker in history.state (d = how many in-app steps sit before it in this tab). "< Back" and the phone's back
  // button then both walk the real history, so Money goes back to More and a job goes back to the list it was opened from.
  // When nothing of ours is behind (a deep link opened straight on a sub-screen, or the app opened from another page),
  // Back swaps in the parent screen instead, so it never leaves the app and never loops.
  const NAV = "hhNav";
  let navDepthMem = 0; // fallback copy of d for the current entry, in case something clears history.state
  const navMarked = () => { const s = history.state; return !!(s && s[NAV] && typeof s[NAV].d === "number"); };
  const navDepth = () => (navMarked() ? history.state[NAV].d : navDepthMem);
  function navStamp(d) {
    navDepthMem = d;
    const s = history.state && typeof history.state === "object" ? history.state : {};
    try { history.replaceState(Object.assign({}, s, { [NAV]: { d } }), ""); } catch (e) {}
  }
  function navHere() { // after a screen renders: an entry without our marker is a new step pushed on top of the last one
    if (navMarked()) { navDepthMem = history.state[NAV].d; return; }
    navStamp(navDepthMem + 1);
  }
  function navParent() {
    let parts;
    try { parts = (location.hash.replace(/^#\/?/, "") || "").split("/").map((p) => decodeURIComponent(p)); } catch (e) { return "#/"; }
    const [r, a, b] = parts;
    if (r === "job" && a && b === "accept") return "#/job/" + encodeURIComponent(a);
    if (r === "job") return can("lead:decide") ? "#/list" : "#/my-jobs";
    if (r === "booking-setup") return "#/settings";
    if (!r || ["more", "crews", "reviews", "settings", "list", "ws", "login"].includes(r)) return "#/";
    return "#/more"; // Money, Payments, Add an expense, My Jobs, Job map and the other More screens
  }
  function goBack() {
    if (navDepth() > 0) { history.back(); return; }
    const parent = navParent();
    try { history.replaceState(null, "", location.pathname + location.search + parent); navStamp(0); route(); }
    catch (e) { go(parent); }
  }
  function goHome() { if (!/^#\/?$/.test(location.hash || "#/")) location.hash = "#/"; else route(); }
  function back() {
    return h("div", { class: "hh-subnav", id: "subnav" },
      h("button", { type: "button", class: "link back", id: "back", onclick: () => goBack() }, t("‹ Back")),
      h("button", { type: "button", class: "link hh-home-btn", id: "home-btn", onclick: () => goHome() }, svgIcon("home"), h("span", {}, t("Home"))));
  }
  function viewOffline() {
    show(syncBar(), h("h1", {}, t("No saved copy yet")), h("p", {}, "This phone has no saved copy of your jobs. Connect once and they'll be here with no signal."),
      h("button", { class: "primary block", onclick: () => route() }, t("Try again")));
  }

  async function signOut(force) {
    const r = await client.logout({ force });
    if (r.blocked) {
      const box = h("section", { class: "card warn", id: "signout-confirm" },
        h("p", {}, r.blocked + (r.blocked === 1 ? " change hasn't" : " changes haven't") + " been sent yet."),
        h("p", { class: "small" }, "If you sign out now they stay saved on this phone for you only, and send the next time you sign in."),
        h("div", { class: "row" }, h("button", { id: "signout-cancel", onclick: () => box.remove() }, t("Stay signed in")),
          h("button", { class: "primary", id: "signout-force", onclick: () => signOut(true) }, t("Sign out anyway"))));
      $app.prepend(box); window.scrollTo(0, 0); return;
    }
    stopIncomingAlerts();
    me = null; ws = null; wsId = null; location.hash = "#/"; route();
  }

  // ---------- job address map: embedded Google Map + one-tap Open in Google Maps ($0, no API key; crew app only) ----------
  function jobMapCard(j) {
    const loc = window.HHMap ? window.HHMap.locString(j) : (j.address || "");
    if (!loc || !window.HHMap) return h("div", { id: "job-address-box" }, h("p", { class: "wrap-any", id: "job-address" }, t("No address")),
      h("p", { class: "muted small", id: "job-map-empty" }, t("Add a job address to see it on the map.")));
    const frame = navigator.onLine === false
      ? h("p", { class: "map-note", id: "job-map-offline" }, t("The map needs an internet connection."))
      : h("iframe", { id: "job-map-frame", class: "map-frame", loading: "lazy", referrerpolicy: "no-referrer-when-downgrade", title: t("Map of {address}", { address: loc }),
        sandbox: "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox", src: window.HHMap.embedSrc(loc) });
    const dirHref = (window.HHMap.dirUrl ? window.HHMap.dirUrl(loc) : ("https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(loc)));
    return h("section", { class: "card job-map-card", id: "job-map-card" },
      h("div", { class: "map-head" },
        h("div", { class: "map-head-text" },
          h("p", { class: "map-addr wrap-any", id: "job-address" }, j.address || (t("Saved location") + ": " + loc)),
          h("p", { class: "map-dist", id: "job-map-dist", hidden: true })),
        h("div", { class: "map-head-actions" },
          h("a", { class: "map-pill", id: "open-gmaps", href: window.HHMap.mapsUrl(loc), target: "_blank", rel: "noopener noreferrer" }, svgIcon("pin"), t("Open in Google Maps")),
          h("a", { class: "map-pill map-pill-quiet", id: "open-gmaps-dir", href: dirHref, target: "_blank", rel: "noopener noreferrer" }, svgIcon("arrow"), t("Directions")))),
      h("div", { class: "map-embed" }, frame),
      jobTripSlot(j));
  }
  // quiet distance + fuel/avg. insurance lines under the address on a job (filled in as soon as the address is located; nothing shows when no distance applies)
  function jobTripSlot(j) {
    const slot = h("div", { class: "trip-slot", id: "job-trip" });
    const T = window.HHTrip; if (!T) return slot;
    (async () => {
      let all = []; try { all = (await client.call("listJobs", wsId)) || []; } catch (e) { all = []; }
      const day = today(), todayJobs = all.filter((o) => o.date === day && !["done", "cancelled"].includes(o.status) && !C.isLead(o));
      const paint = () => {
        const opts = { here, settings: T.load(), todayJobs };
        const box = T.lines(j, opts);
        slot.replaceChildren(...(box ? [box] : []));
        const distEl = document.getElementById("job-map-dist");
        if (distEl && T.compute && T.distanceText) {
          const c = T.compute(j, opts);
          const txt = c ? T.distanceText(c) : "";
          distEl.textContent = txt;
          distEl.hidden = !txt;
        }
      };
      paint();
      if (!here && await T.geoGranted()) { await new Promise((r) => locate(r, r)); paint(); }
      await T.locateJobs([j, ...todayJobs], paint); paint();
    })().catch(() => {});
    return slot;
  }
  // ---------- one job ----------
  async function viewJob(id, focusLead) {
    const j = await guard(() => client.call("getJob", id));
    if (!j) return client.online ? viewNotFound() : viewOffline();
    markItemRead("job", j.id);
    const err = inlineErr("job-err");
    const owner = can("job:money", j);
    const pend = pendingOps(j.id);
    const parts = [back(), syncBar(),
      h("h1", { class: "wrap-any" }, j.customerName),
      readToggleBtn("job", j.id),
      h("p", { class: "muted wrap-any" }, j.service + " · " + fmtDay(j.date) + (j.start ? " · " + fmtTime(j.start) : "")),
      pend.length ? h("p", { class: "tag pending", id: "job-pending" }, pend.length + " change" + (pend.length > 1 ? "s" : "") + " · Pending sync") : null,
      jobMapCard(j),
      displayPhone(j.customerPhone) ? h("p", { class: "wrap-any phone-line", id: "cust-phone", "data-contact": "phone" }, t("Phone") + ": " + displayPhone(j.customerPhone)) : null,
      h("div", { class: "row contact-bar" },
        j.address || j.lat != null ? onUseMarkRead("job", j.id, h("a", { class: "btn", id: "nav-link", href: C.navUrl(j), target: "_blank", rel: "noopener" }, svgIcon("arrow"), "Directions")) : null,
        onUseMarkRead("job", j.id, callBtn(j.customerPhone))),
      j.customerEmail ? h("p", { class: "small wrap-any", id: "cust-email" }, "Email: " + j.customerEmail) : null,
      h("p", { class: "small muted" }, t("Source") + ": " + srcLabel(j.source) + (j.externalRef ? " · " + t("Ref") + " " + j.externalRef : "") + " · Assigned: " + nameOf(j.assignedTo)),
      err];
    if (C.isLead(j)) {
      if (can("lead:decide")) parts.push(leadSection(j, err));
      if (j.notes) parts.push(h("h2", {}, t("Lead details")), h("p", { class: "wrap-any", id: "lead-notes" }, j.notes));
      show(parts);
      if (focusLead) { const box = document.getElementById("lead-box"); if (box) box.scrollIntoView({ block: "start" }); }
      return;
    }

    // status (crew: own jobs only)
    if (can("job:status", j)) {
      parts.push(h("h2", {}, t("Status")), h("div", { class: "status-row", id: "status-row" }, ["on_the_way", "in_progress", "done", "cancelled"].map((s) =>
        h("button", { class: j.status === s ? "primary" : "", "data-status": s, onclick: (e) => saveJob(j, { status: s }, e.currentTarget, err) }, statusLabel(s)))));
    } else parts.push(h("p", {}, h("span", { class: "tag" }, statusLabel(j.status))));
    if (can("job:notes", j)) {
      const ta = h("textarea", { id: "notes", maxlength: 500, rows: 3 }); ta.value = j.notes || "";
      parts.push(h("label", { for: "notes" }, window.HHPhase2 ? t("Customer Note") : t("Notes")), ta, h("button", { id: "save-notes", onclick: (e) => saveJob(j, { notes: ta.value }, e.currentTarget, err) }, t("Save notes")));
    } else if (j.notes) parts.push(h("h2", {}, t("Notes")), h("p", { class: "wrap-any" }, j.notes));

    if (can("job:assign")) {
      const sel = h("select", { id: "assign" }, h("option", { value: "" }, t("Unassigned")), ws.members.map((m) => h("option", { value: m.id, selected: m.id === j.assignedTo }, m.name)));
      sel.addEventListener("change", async () => { const mid = window.HHSync.rid("m_"); const r = await client.write("assignJob", [j.id, sel.value || null], { mid, label: "Assign " + j.customerName, jobId: j.id }); if (settle(r, mid, err) !== "error") route(); });
      parts.push(h("label", { for: "assign" }, t("Assigned to")), sel);
    }
    if (j.money) parts.push(moneySection(j, owner, err));
    if (window.HHPhase2) { /* Phase 2: Before / After / Other media buckets live in the job tools panel below */ }
    else if (can("job:photo", j)) parts.push(photoSection(j, err));
    else if (j.photos.length) parts.push(h("h2", {}, t("Photos")), h("p", { class: "small muted" }, j.photos.length + " photo(s)"));
    if (window.HHPhase2) { try { parts.push(window.HHPhase2.jobPanel(j)); } catch (e) {} } // Phase 2: field clock, job details, checklist, media, email activity
    if (window.HHPhase1 && can("lead:decide")) { try { parts.push(window.HHPhase1.jobPanel(j)); } catch (e) {} } // Phase 1: portal link + closeout (owner/admin)
    show(parts);
    loadThumbs(j);
  }
  async function saveJob(j, patch, btn, err) {
    busy(btn, true); err.textContent = "";
    const mid = window.HHSync.rid("m_");
    const r = await client.write("updateJob", [j.id, { ...patch, expectedVersion: expectedVersion(j) }], { mid, label: (patch.status ? "Status → " + statusLabel(patch.status) : t("Notes")) + " · " + j.customerName, jobId: j.id });
    if (r.error && r.error.code === "conflict") return showConflict(r, mid, err, patch);
    if (settle(r, mid, err) === "error") return busy(btn, false);
    route();
  }
  function showConflict(r, opId, err, patch) {
    const cur = r.error.current || {};
    err.replaceChildren(h("span", { id: "conflict" }, t("Someone else changed this job. Theirs: ") + (statusLabel(cur.status) || "?") + (cur.notes ? ", notes \"" + C.cleanText(cur.notes, 60) + "\"" : "") +
      ". Yours: " + (patch.status ? statusLabel(patch.status) : "notes \"" + C.cleanText(patch.notes, 60) + "\"") + "."),
      h("span", { class: "row" }, h("button", { id: "use-mine", onclick: async () => { await client.retryFailed(opId, { force: true }); route(); } }, t("Use mine")),
        h("button", { id: "keep-theirs", onclick: () => { client.discardFailed(opId); route(); } }, t("Keep theirs"))));
  }

  function moneySection(j, owner, err) {
    const pp = pendingOps(j.id).filter((o) => o.method === "recordPayment");
    const m = j.money;
    const wrap = h("section", { id: "money-section" }, h("h2", {}, t("Payment")),
      h("p", { id: "pay-status" }, h("span", { class: "tag " + (pp.length ? "pending" : m.status.replace(" ", "-")), id: "pay-tag" }, pp.length ? t("Pending sync") : tagLabel(m.status)),
        " " + C.fmtMoney(m.net) + " of " + C.fmtMoney(j.price) + (owner && m.owed ? " · " + C.fmtMoney(m.owed) + " still owed" : "")));
    pp.forEach((o) => add(wrap, h("p", { class: "small pending-pay" }, (o.args[1].kind === "payment" ? "Collected " : o.args[1].kind === "refund" ? "Refund " : "Correction ") + (o.args[1].amount ? C.fmtMoney(C.parseCents(o.args[1].amount)) : "") + " · Pending sync")));
    if (!owner) return wrap;
    if (j.entries && j.entries.length) {
      const reversed = new Set(j.entries.filter((e) => e.kind === "reversal").map((e) => e.reverses));
      add(wrap, h("ul", { class: "team", id: "ledger" }, j.entries.map((e) => h("li", { "data-entry": e.id },
        h("span", { class: "wrap-any" }, (e.kind === "payment" ? t("Collected by ") : e.kind === "refund" ? "Refund by " : "Correction (undo) · ") + (e.collectorId ? short(nameOf(e.collectorId)) : "someone else")),
        h("span", {}, (e.kind === "payment" ? "" : "−") + C.fmtMoney(e.amount),
          e.kind !== "reversal" && !reversed.has(e.id) ? h("button", { class: "link", "data-reverse": e.id, onclick: (ev) => pay(j, { kind: "reversal", reverses: e.id }, ev.currentTarget, err) }, t("Undo")) : null,
          reversed.has(e.id) ? h("span", { class: "small muted" }, " undone") : null)))));
    }
    add(wrap, payForm(j, "payment", t("Amount collected"), t("I collected this"), err), payForm(j, "refund", t("Refund amount"), t("Record refund"), err));
    // helper wages
    const wn = h("input", { id: "wage-name", maxlength: 60, placeholder: t("Helper name") }), wa = h("input", { id: "wage-amt", inputmode: "decimal", placeholder: "0.00" });
    const werr = inlineErr("wage-err");
    add(wrap, h("h2", {}, t("Helper wages")), (j.wages || []).length ? h("ul", { class: "team" }, j.wages.map((w) => h("li", {}, h("span", { class: "wrap-any" }, w.name), h("span", {}, C.fmtMoney(w.amount))))) : null,
      h("div", { class: "row" }, wn, wa), h("button", { id: "wage-add", onclick: async (e) => {
        werr.textContent = ""; const c = C.parseCents(wa.value);
        if (!C.cleanText(wn.value, 60)) return (werr.textContent = t("Helper name is required"));
        if (c === null || Number.isNaN(c) || c <= 0) return (werr.textContent = c === null ? t("Enter an amount") : Number.isNaN(c) ? t("Amount must look like 120 or 120.50") : t("Amount must be more than $0"));
        busy(e.currentTarget, true); const mid = window.HHSync.rid("m_");
        const r = await client.write("addWage", [j.id, { name: wn.value, amount: wa.value }], { mid, label: "Helper wage · " + j.customerName, jobId: j.id });
        if (settle(r, mid, werr) === "error") return busy(e.currentTarget, false); route();
      } }, t("Add helper wage")), werr);
    return wrap;
  }
  function payForm(j, kind, label, btnText, jobErr) {
    const id = kind === "payment" ? "pay" : "refund";
    const amt = h("input", { id: id + "-amt", inputmode: "decimal", placeholder: "0.00", autocomplete: "off" });
    if (kind === "payment" && j.money.owed) amt.value = (j.money.owed / 100).toFixed(2);
    const err = inlineErr(id + "-err");
    const form = h("form", { class: "payform", id: id + "-form", "data-payment-id": window.HHSync.rid("pay_") }, h("label", { for: id + "-amt" }, label), amt,
      h("button", { class: kind === "payment" ? "primary block" : "block", type: "submit", id: id + "-btn" }, btnText), err);
    form.addEventListener("submit", (e) => { e.preventDefault(); pay(j, { kind, amount: amt.value }, form.querySelector("button"), err, form); });
    return form;
  }
  async function pay(j, p, btn, err, form, confirmed) {
    if (btn.disabled) return; // a 2nd tap while saving does nothing
    err.textContent = "";
    if (p.kind !== "reversal") {
      const c = C.parseCents(p.amount);
      if (c === null) return (err.textContent = t("Enter an amount"));
      if (Number.isNaN(c)) return (err.textContent = t("Amount must look like 120 or 120.50"));
      if (c <= 0) return (err.textContent = t("Amount must be more than $0"));
      if (p.kind === "payment" && !confirmed) {
        const pend = pendingOps(j.id).filter((o) => o.method === "recordPayment" && o.args[1].kind === "payment");
        if (pend.some((o) => C.parseCents(o.args[1].amount) === c)) return askConfirm(err, "You already have " + C.fmtMoney(c) + " waiting to send for this job. Add it again?", "confirm-repeat", () => pay(j, p, btn, err, form, true));
        if (j.money.net + pendingPay(j.id) + c > j.price) return askConfirm(err, "That's more than the " + C.fmtMoney(j.price) + " price. Record it anyway?", "confirm-over", () => pay(j, { ...p, allowOver: true }, btn, err, form, true));
      }
    }
    const paymentId = form ? form.dataset.paymentId : window.HHSync.rid("pay_");
    busy(btn, true);
    const r = await client.write("recordPayment", [j.id, { paymentId, ...p }], { mid: paymentId, label: (p.kind === "payment" ? "Payment " : p.kind === "refund" ? "Refund " : "Undo ") + (p.amount ? C.fmtMoney(C.parseCents(p.amount)) : "") + " · " + j.customerName, jobId: j.id });
    if (r.error && r.error.code === "overpay") {
      busy(btn, false);
      return askConfirm(err, r.error.message + " Record it anyway?", "confirm-over", async () => { busy(btn, true); await client.retryFailed(paymentId, { force: true }); route(); }, () => client.discardFailed(paymentId));
    }
    if (settle(r, paymentId, err) === "error") return busy(btn, false);
    if (r.result) toast(p.kind === "reversal" ? t("Undone") : t("Saved"));
    route();
  }
  function askConfirm(el, msg, id, yes, no) {
    el.replaceChildren(h("span", { id }, msg), h("span", { class: "row" },
      h("button", { type: "button", id: id + "-yes", class: "primary", onclick: () => { el.textContent = ""; yes(); } }, "Yes, record it"),
      h("button", { type: "button", id: id + "-no", onclick: () => { el.textContent = ""; if (no) no(); } }, "Cancel")));
  }

  // photos: camera on iPhone via capture; shrunk on the phone before saving
  function photoSection(j, err) {
    const mk = (kind) => {
      const inp = h("input", { type: "file", accept: "image/*", capture: "environment", id: "photo-" + kind, class: "file" });
      inp.addEventListener("change", async () => {
        const f = inp.files && inp.files[0]; if (!f) return;
        err.textContent = "";
        let dataUrl;
        try { dataUrl = await shrink(f); } catch (e) { err.textContent = t("Couldn't read that photo. Try again."); return; }
        const mid = window.HHSync.rid("m_");
        const r = await client.write("addPhoto", [j.id, { kind, dataUrl }], { mid, label: (kind === "after" ? t("After") : t("Before")) + " photo · " + j.customerName, jobId: j.id });
        if (r.error && r.error.code === "storage_full") { err.textContent = r.error.message; return; } // kept in Needs attention
        if (settle(r, mid, err) !== "error") route();
      });
      return h("label", { class: "btn file-btn", for: "photo-" + kind }, kind === "after" ? t("Add AFTER photo") : t("Add BEFORE photo"), inp);
    };
    return h("section", { id: "photos" }, h("h2", {}, "Photos (" + j.photos.length + ")"), h("div", { class: "row" }, mk("before"), mk("after")),
      h("div", { class: "thumbs", id: "thumbs" }));
  }
  function shrink(file) {
    return new Promise((res, rej) => {
      if (!/^image\//.test(file.type || "image/")) return rej(new Error("not an image"));
      const url = URL.createObjectURL(file); const img = new Image();
      img.onload = () => { const s = Math.min(1, 1280 / Math.max(img.width, img.height)); const c = document.createElement("canvas");
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); let q = 0.7, d = c.toDataURL("image/jpeg", q); while (d.length > 380000 && q > 0.3) { q -= 0.15; d = c.toDataURL("image/jpeg", q); } res(d); };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("bad image")); }; img.src = url;
    });
  }
  async function loadThumbs(j) {
    const box = document.getElementById("thumbs"); if (!box) return;
    for (const p of j.photos.slice(-6)) {
      try { const src = await client.call("getPhoto", j.id, p.id); if (src && /^(data:image\/|blob:)/.test(src)) box.append(h("img", { src, alt: p.kind + " photo", class: "thumb" })); } catch (e) {}
    }
  }

  // ---------- new job ----------
  function viewNew() {
    const err = inlineErr("new-err");
    const mid = window.HHSync.rid("m_"); // one id per form: a double tap or retry can't make two jobs
    const lat = h("input", { type: "hidden", name: "lat" }), lng = h("input", { type: "hidden", name: "lng" });
    const locMsg = h("span", { class: "small muted", id: "loc-msg" }, t("No location saved"));
    const save = h("button", { class: "primary block", type: "submit", id: "save-job" }, t("Save job"));
    const field = (label, name, attrs) => [h("label", { for: "f-" + name }, label), h("input", Object.assign({ id: "f-" + name, name }, attrs || {}))];
    const form = h("form", { id: "new-form", onsubmit: async (e) => {
      e.preventDefault(); if (save.disabled) return; err.textContent = "";
      const f = Object.fromEntries(new FormData(form));
      if (!C.cleanText(f.customerName, 80)) return (err.textContent = t("Customer name is required"));
      if (f.price && Number.isNaN(C.parseCents(f.price))) return (err.textContent = t("Price must look like 120 or 120.50"));
      const input = { customerName: f.customerName, customerPhone: f.customerPhone, address: f.address, service: f.service, source: f.source, externalRef: f.externalRef,
        date: f.date, start: f.start, price: f.price, notes: f.notes, lat: f.lat || null, lng: f.lng || null };
      if (f.assignedTo) input.assignedTo = f.assignedTo;
      busy(save, true);
      const r = await client.write("createJob", [wsId, input], { mid, label: "New job · " + C.cleanText(f.customerName, 40) });
      if (r.error && r.error.code === "possible_duplicate") { busy(save, false); return showPossibleDup(r.error.current, mid, err); }
      if (settle(r, mid, err) === "error") return busy(save, false);
      if (r.result && r.result.duplicate) {
        if (!r.result.job) { toast(t("Already on the board (same lead number). Nothing new was added.")); return go("#/"); }
        toast(t("Already on the board (same lead number). Opened it.")); return go("#/job/" + encodeURIComponent(r.result.job.id)); }
      if (r.result) toast("Job saved");
      go("#/");
    } },
      field(t("Customer name *"), "customerName", { required: true, maxlength: 80, autocomplete: "off" }),
      field(t("Phone"), "customerPhone", { type: "tel", maxlength: 25, inputmode: "tel" }),
      field(t("Address"), "address", { maxlength: 160 }),
      h("div", { class: "row" }, h("button", { type: "button", id: "use-loc", onclick: () => locate((p) => { lat.value = p.lat; lng.value = p.lng; locMsg.textContent = t("Location saved (") + p.lat.toFixed(4) + ", " + p.lng.toFixed(4) + ")"; }, (m) => (locMsg.textContent = m)) }, t("Use my location")), locMsg),
      lat, lng,
      field(t("Service"), "service", { maxlength: 60, list: "hh-trade-list", autocomplete: "off" }),
      h("datalist", { id: "hh-trade-list" }, SERVICE_TRADES.map((x) => h("option", { value: x }, t(x)))),
      h("label", { for: "f-source" }, t("Source")), h("select", { id: "f-source", name: "source" }, C.SOURCES.map((s) => h("option", { value: s }, srcLabel(s)))),
      field(t("Lead number (if any)"), "externalRef", { maxlength: 60 }),
      h("div", { class: "row" }, h("div", {}, field(t("Date *"), "date", { type: "date", required: true, value: today() })), h("div", {}, field(t("Start"), "start", { type: "time" }))),
      can("job:edit") ? field(t("Price"), "price", { inputmode: "decimal", placeholder: "0.00" }) : null,
      can("job:assign") ? [h("label", { for: "f-assign" }, t("Assign to")), h("select", { id: "f-assign", name: "assignedTo" }, h("option", { value: "" }, t("Unassigned")), ws.members.map((m) => h("option", { value: m.id }, m.name)))] : h("p", { class: "small muted" }, "New jobs start unassigned. The owner assigns them."),
      h("label", { for: "f-notes" }, t("Notes")), h("textarea", { id: "f-notes", name: "notes", maxlength: 500, rows: 3 }),
      h("div", { class: "gap" }), save, err);
    show(back(), syncBar(), h("h1", {}, t("New job")), form);
  }
  function showPossibleDup(cur, mid, err) {
    err.replaceChildren(h("span", { id: "possible-dup" }, t("This looks like a job already on the board: ") + (cur ? cur.customerName + " · " + fmtDay(cur.date) + " · " + (cur.service || "") : "") + ". Nothing was merged."),
      h("span", { class: "row" },
        cur ? h("button", { type: "button", id: "dup-open", onclick: () => { client.discardFailed(mid); go("#/job/" + encodeURIComponent(cur.id)); } }, t("Open that job")) : null,
        h("button", { type: "button", id: "dup-save", class: "primary", onclick: async () => { await client.retryFailed(mid, { force: true }); toast("Saved as a new job"); go("#/"); } }, t("Save as new anyway"))));
  }
  function locate(ok, bad) {
    if (!("geolocation" in navigator)) return bad(t("Location isn't available on this phone"));
    navigator.geolocation.getCurrentPosition((p) => { here = { lat: p.coords.latitude, lng: p.coords.longitude }; ok(here); },
      (e) => bad(e.code === 1 ? t("Location is off for this app. You can still type the address.") : t("Couldn't get a location. Type the address instead.")), { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
  }

  // ---------- near me: geocoded jobs, quiet miles (from you / from office / out of route) + quiet fuel & avg. insurance ($0, crew app only) ----------
  function fmtFuelDate(iso) {
    const [y, m, d] = String(iso).split("-").map(Number);
    try { return new Date(y, m - 1, d).toLocaleDateString(((window.HH_I18N && HH_I18N.getLang && HH_I18N.getLang()) === "es") ? "es-US" : "en-US", { month: "short", day: "numeric", year: "numeric" }); } catch (e) { return iso; }
  }
  // Free fuel-saving advice for everyone (tips from FuelEconomy.gov, U.S. DOE and EPA). The per-100-miles line uses the crew's own MPG and price.
  function fuelTips(T) {
    const per100 = h("p", { class: "trip-note", id: "trip-per100" });
    const paint = () => { const s = T.load(); per100.textContent = t("At your MPG and price, 100 miles costs about {cost} in fuel.", { cost: T.money(T.fuelCost(100, s)) }); };
    paint();
    ["trip-fuel", "trip-mpg", "trip-gas-price", "trip-diesel-price"].forEach((id) => document.addEventListener("input", (e) => { if (e.target && e.target.id === id) paint(); }));
    document.addEventListener("change", (e) => { if (e.target && e.target.id === "trip-fuel") paint(); });
    return h("details", { class: "trip-tips", id: "trip-tips" },
      h("summary", { id: "trip-tips-sum" }, t("Free fuel-saving tips")),
      per100,
      h("ul", { class: "trip-tips-list" },
        h("li", {}, t("Do jobs in the same town back to back. Fewer out-of-route miles saves the most.")),
        h("li", {}, t("Smooth driving: speeding and hard braking can cut mileage 10% to 40%.")),
        h("li", {}, t("Every 5 mph over 50 mph can cost 7% or more. Use cruise control.")),
        h("li", {}, t("Skip idling. It burns a quarter to a half gallon an hour.")),
        h("li", {}, t("Tires: about 0.2% of mileage for every 1 psi low. Check them monthly.")),
        h("li", {}, t("Carry less: 100 extra pounds costs about 1%, a roof box 2% to 17%.")),
        h("li", {}, t("Compare pump prices on both sides of the river before you fill up."))),
      h("p", { class: "trip-note" }, h("a", { href: "/fuel/", target: "_blank", rel: "noopener", id: "trip-tips-more" }, t("More free tips, local fuel rewards, and the cross-the-river calculator"))));
  }
  function tripSettingsBox(onChange) {
    const T = window.HHTrip, s0 = T.load();
    const officeIn = h("input", { id: "trip-office", type: "text", autocomplete: "off", maxlength: 200, placeholder: t("Street, city, state"), value: s0.office ? s0.office.address : "" });
    const officeMsg = h("p", { class: "trip-note", id: "trip-office-msg", "aria-live": "polite" }, s0.office ? (s0.office.approx ? t("Office saved (approximate town location).") : t("Office saved.")) : "");
    const saveOffice = h("button", { type: "button", id: "trip-office-save", onclick: async () => {
      const addr = officeIn.value.trim();
      if (!addr) { T.patch({ office: null }); officeMsg.textContent = t("Office cleared."); onChange(); return; }
      saveOffice.disabled = true; officeMsg.textContent = t("Looking up address…");
      const r = await T.geocodeAddress(addr).catch(() => null);
      saveOffice.disabled = false;
      if (!r) { officeMsg.textContent = t("Couldn't find that address. Try street, city and state."); return; }
      T.patch({ office: { address: addr, lat: r.lat, lng: r.lng, approx: !!r.approx } });
      officeMsg.textContent = r.approx ? t("Office saved (approximate town location).") : t("Office saved.");
      onChange();
    } }, t("Save office"));
    const clearOffice = h("button", { type: "button", id: "trip-office-clear", onclick: () => { officeIn.value = ""; T.patch({ office: null }); officeMsg.textContent = t("Office cleared."); onChange(); } }, t("Clear"));
    const fuel = h("select", { id: "trip-fuel", onchange: () => { T.patch({ fuel: fuel.value }); onChange(); } },
      h("option", { value: "gas" }, t("Gas")), h("option", { value: "diesel" }, t("Diesel")));
    fuel.value = s0.fuel;
    const numIn = (id, key, step, val, ph, nullable) => {
      const inp = h("input", { id, type: "number", inputmode: "decimal", step, min: "0", value: val == null ? "" : String(val), placeholder: ph || "",
        oninput: () => { const raw = inp.value.trim(); if (raw === "" && nullable) { T.patch({ [key]: null }); onChange(); return; } const n = Number(raw); if (raw !== "" && isFinite(n) && n > 0) { T.patch({ [key]: n }); onChange(); } },
        onblur: () => { const c = T.load()[key]; if (inp.value.trim() !== "" || !nullable) inp.value = c == null ? "" : String(c); } });
      return inp;
    };
    const mpg = numIn("trip-mpg", "mpg", "0.1", s0.mpg), ins = numIn("trip-ins", "ins", "0.01", s0.ins);
    const gasOv = numIn("trip-gas-price", "gasPrice", "0.001", s0.gasPrice, String(T.FUEL.gas), true);
    const dslOv = numIn("trip-diesel-price", "dieselPrice", "0.001", s0.dieselPrice, String(T.FUEL.diesel), true);
    const note = h("p", { class: "trip-note", id: "trip-fuel-note" });
    const paintNote = () => {
      const s = T.load();
      note.textContent = t("Fuel and insurance are rough estimates. Miles are estimated driving miles (straight line × 1.25). Prices in use: Regular gas ${gas}/gal · Diesel ${diesel}/gal. U.S. national average from the {source}, week of {date}; enter your own price above to override.",
        { gas: T.priceFor(s, "gas").toFixed(3), diesel: T.priceFor(s, "diesel").toFixed(3), source: t("U.S. Energy Information Administration (EIA)"), date: fmtFuelDate(T.FUEL.asOf) });
    };
    paintNote();
    const origChange = onChange; onChange = () => { paintNote(); origChange(); };
    const box = h("details", { class: "trip-settings", id: "trip-settings" },
      h("summary", { id: "trip-settings-sum" }, t("Trip settings")),
      h("label", { for: "trip-office" }, t("Home office address")),
      officeIn, h("div", { class: "row trip-row" }, saveOffice, clearOffice), officeMsg,
      h("div", { class: "row trip-row" },
        h("div", {}, h("label", { for: "trip-fuel" }, t("Fuel type")), fuel),
        h("div", {}, h("label", { for: "trip-mpg" }, t("Vehicle MPG")), mpg)),
      h("div", { class: "row trip-row" },
        h("div", {}, h("label", { for: "trip-ins" }, t("Avg. insurance ($/mi)")), ins),
        h("div", {}, h("label", { for: "trip-gas-price" }, t("Gas $/gal (optional)")), gasOv)),
      h("div", { class: "row trip-row" }, h("div", {}, h("label", { for: "trip-diesel-price" }, t("Diesel $/gal (optional)")), dslOv), h("div", {})),
      note, fuelTips(T));
    return box;
  }
  async function viewNear() {
    const jobs = await guard(() => client.call("listJobs", wsId)); if (!jobs) return viewOffline();
    const T = window.HHTrip;
    const day = today(); const open = jobs.filter((j) => j.date >= day && !["done", "cancelled"].includes(j.status) && !C.isLead(j));
    const list = h("div", { id: "near-list" });
    const status = h("p", { class: "trip-note", id: "near-status", "aria-live": "polite" });
    const gpsRow = h("div", { class: "trip-gps", id: "near-gps" });
    const gpsErr = h("div", { id: "near-gps-err" });
    const paintGps = () => {
      gpsRow.replaceChildren(here
        ? h("p", { class: "trip-note", id: "near-gps-on" }, t("Using your current location."))
        : h("button", { type: "button", class: "trip-gps-btn", id: "near-use-loc", onclick: () => { gpsErr.replaceChildren(); locate(() => { paintGps(); render(); }, (m) => gpsErr.replaceChildren(h("p", { class: "err", id: "geo-err" }, m))); } }, t("Use my location")));
    };
    const render = () => {
      const settings = T ? T.load() : null;
      const opts = { here, settings, todayJobs: open.filter((j) => j.date === day) };
      const located = T ? open.filter((j) => T.posNow(j)) : [];
      const pend = T ? T.pendingJobs(open) : [];
      const noLoc = open.filter((j) => !located.includes(j) && !pend.includes(j));
      const anchor = here || (settings && settings.office) || null;
      const dist = (j) => (anchor ? T.roadMiles(anchor, T.posNow(j)) : null);
      const when = (a, b) => (a.date + (a.start || "")).localeCompare(b.date + (b.start || ""));
      located.sort((a, b) => (anchor ? dist(a) - dist(b) : 0) || when(a, b));
      list.replaceChildren(...[
        ...located.map((j) => h("div", { class: "near-item", "data-near": j.id }, jobCard(j, T.lines(j, opts)))),
        ...pend.map((j) => h("div", { class: "near-item", "data-near": j.id, "data-pending-loc": "1" }, jobCard(j))),
        noLoc.length ? h("h2", { id: "no-loc" }, t("No location saved")) : null,
        ...noLoc.map((j) => jobCard(j))].filter(Boolean));
      if (!list.children.length) list.append(h("p", { class: "empty" }, "No open jobs."));
      status.textContent = pend.length ? (pend.length === 1 ? t("Locating 1 address…") : t("Locating {n} addresses…", { n: pend.length })) : "";
    };
    show(back(), h("h1", {}, t("Jobs near me")), T ? tripSettingsBox(render) : null, gpsRow, gpsErr, status, list);
    paintGps(); render();
    if (!T) return;
    T.locateJobs(open, () => render()).then(render, render);
    if (!here && await T.geoGranted()) locate(() => { paintGps(); render(); }, () => {});
  }

  // ---------- My Jobs (#/my-jobs): only jobs assigned to the signed-in contractor; never leads ----------
  let myJobsFilter = "active";
  async function viewMyJobs() {
    const jobs = await guard(() => client.call("listJobs", wsId)); if (!jobs) return viewOffline();
    // Requests this crew claimed (claimed -> scheduled -> completed) live here too, so a scheduled job shows its date and time.
    let claimed = [];
    if (can("request:read")) {
      try { const listed = await client.call("listJobRequests", wsId); claimed = (Array.isArray(listed) ? listed : []).filter(isMine); } catch (e) { claimed = []; }
    }
    const chips = h("div", { class: "chips", id: "my-jobs-filters", role: "group", "aria-label": t("My Jobs") });
    const count = h("p", { class: "count", id: "my-jobs-count", "aria-live": "polite" });
    const err = inlineErr("my-jobs-err");
    const results = h("div", { id: "my-jobs-results" });
    const emptyFor = (f) => f === "done" ? t("No completed jobs yet.") : f === "all" ? t("No assigned jobs.") : t("No assigned jobs right now.");
    const reqWhen = (r) => (r.scheduledDate || "9999-12-31") + " " + (r.scheduledTime || "");
    function render() {
      const f = C.MY_JOB_FILTERS.includes(myJobsFilter) ? myJobsFilter : "active";
      myJobsFilter = f;
      const rows = C.filterMyJobs(jobs, me.id, f);
      // Jobs are scheduled work. A claimed request with no date yet is still a lead, so it sits in "Leads to schedule".
      const leadsToSchedule = f === "done" ? [] : claimed.filter((r) => C.requestStage(r) === "claimed");
      const pendingReview = readCloseoutReview();
      // A job just closed out from the past-due prompt stays in Active until the crew finishes the How Did We Do? step.
      const reqJobs = claimed.filter((r) => { const st = C.requestStage(r); return f === "all" ? (st === "scheduled" || st === "completed") : f === "done" ? st === "completed" : (st === "scheduled" || (st === "completed" && !!pendingReview && pendingReview.id === r.id)); })
        .sort((a, b) => reqWhen(a).localeCompare(reqWhen(b)));
      chips.replaceChildren(
        chip(t("Active"), f === "active", { id: "my-jobs-active", onclick: () => { myJobsFilter = "active"; render(); } }),
        chip(t("Done"), f === "done", { id: "my-jobs-done", onclick: () => { myJobsFilter = "done"; render(); } }),
        chip(t("All"), f === "all", { id: "my-jobs-all", onclick: () => { myJobsFilter = "all"; render(); } })
      );
      const total = rows.length + reqJobs.length;   // scheduled work only
      count.textContent = total ? String(total) : "";
      const jobCards = reqJobs.map((r) => requestCard(r, err)).concat(rows.map(jobCard));
      const kids = [];
      if (leadsToSchedule.length) kids.push(h("section", { id: "my-leads-to-schedule" },
        h("h2", { id: "my-leads-title" }, t("Leads to schedule"), h("span", { class: "badge", id: "my-leads-count" }, String(leadsToSchedule.length))),
        leadsToSchedule.map((r) => requestCard(r, err))));
      if (jobCards.length) kids.push(h("section", { id: "my-scheduled-jobs" }, leadsToSchedule.length ? h("h2", {}, t("Scheduled jobs")) : null, jobCards));
      results.replaceChildren(...(kids.length ? kids : [h("p", { class: "empty", id: "my-jobs-empty" }, emptyFor(f))]));
    }
    render();
    show(back(), syncBar(), h("h1", { id: "my-jobs-title" }, t("My Jobs")), chips, count, err, h("div", { id: "incoming-requests-mine" }, results), bottomBar());
  }

  // ---------- Jobs & Leads (#/list): date + ZIP + status + search, filtered on the phone from the cached list ----------
  const LIST_PRESET_TXT = () => ({ today: t("Today"), this_week: t("This week"), next_week: t("Next week"), past_30: t("Past 30 days"), custom: t("Custom") });
  const LIST_STATUS_TXT = () => ({ new: t("New leads"), scheduled: t("Scheduled"), done: t("Done"), closed: t("Closed") });
  const LIST_DEFAULT = () => ({ preset: "this_week", from: "", to: "", statuses: ["new", "scheduled"], zips: [], favs: [] });
  function listPrefsKey() { return "hh-list:" + (me && me.id); }
  function loadListPrefs() {
    const d = LIST_DEFAULT();
    try {
      const v = JSON.parse(kv.get(listPrefsKey()) || "null"); if (!v || typeof v !== "object") return d;
      const zipOk = (z) => z === "none" || /^\d{5}$/.test(z), arr = (a) => Array.isArray(a) ? a.map(String) : [];
      return { preset: C.LIST_PRESETS.includes(v.preset) ? v.preset : d.preset, from: /^\d{4}-\d{2}-\d{2}$/.test(v.from || "") ? v.from : "", to: /^\d{4}-\d{2}-\d{2}$/.test(v.to || "") ? v.to : "",
        statuses: arr(v.statuses).filter((x) => x in C.LIST_STATUS), zips: arr(v.zips).filter(zipOk).slice(0, 20), favs: arr(v.favs).filter((z) => /^\d{5}$/.test(z)).slice(0, 20) };
    } catch (e) { return d; }
  }
  function saveListPrefs(p) { try { kv.set(listPrefsKey(), JSON.stringify({ preset: p.preset, from: p.from, to: p.to, statuses: p.statuses, zips: p.zips, favs: p.favs })); } catch (e) { /* private mode / full: filters just aren't remembered */ } }
  function fmtShort(d) { return new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }); }
  function chip(label, on, attrs) { return h("button", Object.assign({ type: "button", class: "chip" + (on ? " on" : ""), "aria-pressed": String(!!on) }, attrs), label); }
  async function viewList() {
    const jobs = await guard(() => client.call("listJobs", wsId)); if (!jobs) return viewOffline();
    const P = loadListPrefs(); let q = "";
    const dateRow = h("div", { class: "chips", id: "list-dates", role: "group", "aria-label": t("Dates") });
    const custom = h("div", { class: "row", id: "list-custom" });
    const zipRow = h("div", { class: "chips", id: "list-zips", role: "group", "aria-label": t("ZIP codes") });
    const statusRow = h("div", { class: "chips", id: "list-status", role: "group", "aria-label": t("Status") });
    const count = h("p", { class: "count", id: "list-count", "aria-live": "polite" });
    const results = h("div", { id: "list-results" });
    const search = h("input", { id: "list-search", type: "search", placeholder: t("Search name, phone, job, address"), autocomplete: "off", "aria-label": t("Search") });
    search.addEventListener("input", () => { q = search.value; render(); });
    const zipIn = h("input", { id: "list-zip-in", inputmode: "numeric", maxlength: 5, placeholder: "ZIP", "aria-label": t("Add a favorite ZIP") });
    const zipErr = h("p", { class: "err small", id: "list-zip-err", role: "alert" });
    const addZip = h("button", { type: "button", id: "list-zip-add", onclick: () => {
      const z = zipIn.value.trim(); zipErr.textContent = "";
      if (!/^\d{5}$/.test(z)) { zipErr.textContent = t("Type a 5-digit ZIP."); return; }
      if (!P.favs.includes(z)) P.favs.push(z); if (!P.zips.includes(z)) P.zips.push(z); zipIn.value = ""; saveListPrefs(P); render();
    } }, t("+ ZIP"));
    const from = h("input", { id: "list-from", type: "date", value: P.from, "aria-label": t("From") });
    const to = h("input", { id: "list-to", type: "date", value: P.to, "aria-label": t("To") });
    const onDate = () => { P.from = from.value; P.to = to.value; saveListPrefs(P); render(); };
    from.addEventListener("change", onDate); to.addEventListener("change", onDate);
    custom.append(h("label", { class: "inline" }, t("From"), from), h("label", { class: "inline" }, t("To"), to));
    const toggle = (arr, v) => { const i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v); };
    function render() {
      const range = C.listRange(P.preset, today(), P.from, P.to);
      const res = C.filterJobsList(jobs, { range, preset: P.preset, statuses: P.statuses, zips: P.zips, q });
      dateRow.replaceChildren(...C.LIST_PRESETS.map((k) => chip(LIST_PRESET_TXT()[k], P.preset === k, { "data-preset": k, onclick: () => { P.preset = k; saveListPrefs(P); render(); } })));
      custom.hidden = P.preset !== "custom";
      const seen = new Map(res.zipCounts.map((x) => [x.zip, x.n]));
      const zips = [...P.favs.filter((z) => !seen.has(z)).map((z) => ({ zip: z, n: 0 })), ...res.zipCounts];
      zips.sort((a, b) => (P.favs.includes(b.zip) - P.favs.includes(a.zip)) || b.n - a.n || a.zip.localeCompare(b.zip));
      zipRow.replaceChildren(...[chip(t("All"), !P.zips.length, { "data-zip": "all", onclick: () => { P.zips = []; saveListPrefs(P); render(); } }),
        ...zips.map(({ zip, n }) => chip((P.favs.includes(zip) ? "★ " : "") + zip + " (" + n + ")", P.zips.includes(zip), { "data-zip": zip, onclick: () => { toggle(P.zips, zip); saveListPrefs(P); render(); } })),
        res.noZip || P.zips.includes("none") ? chip("No ZIP (" + res.noZip + ")", P.zips.includes("none"), { "data-zip": "none", onclick: () => { toggle(P.zips, "none"); saveListPrefs(P); render(); } }) : null].filter(Boolean));
      const unreadN = unreadCount("job", res.rows);
      statusRow.replaceChildren(
        ...Object.keys(C.LIST_STATUS).map((g) => chip(LIST_STATUS_TXT()[g], P.statuses.includes(g), { "data-status": g, onclick: () => { toggle(P.statuses, g); saveListPrefs(P); render(); } })),
        chip(t("Unread") + (unreadN ? " (" + unreadN + ")" : ""), unreadOnlyList, { "data-unread": "1", id: "list-unread", onclick: () => { unreadOnlyList = !unreadOnlyList; render(); } })
      );
      const shown = unreadOnlyList ? res.rows.filter((j) => !isItemRead("job", j.id)) : res.rows;
      const zipTxt = P.zips.length ? P.zips.map((z) => z === "none" ? t("No ZIP") : z).join(", ") : t("All ZIPs");
      const dateTxt = range.from === range.to ? fmtShort(range.from) : fmtShort(range.from) + " – " + fmtShort(range.to);
      const leadsShown = shown.filter((j) => C.isLead(j)).length, jobsShown = shown.length - leadsShown;
      count.textContent = [t(jobsShown === 1 ? "{n} job" : "{n} jobs", { n: jobsShown }), leadsShown ? t(leadsShown === 1 ? "{n} lead" : "{n} leads", { n: leadsShown }) : null].filter(Boolean).join(" · ") + " · " + zipTxt + " · " + dateTxt + (unreadOnlyList ? " · " + t("Unread") : "");
      if (!jobs.length) return results.replaceChildren(h("p", { class: "empty", id: "list-empty" }, t("No jobs yet.")));
      if (!P.statuses.length) return results.replaceChildren(h("p", { class: "empty", id: "list-empty" }, "Pick at least one status above."));
      if (!shown.length) return results.replaceChildren(h("p", { class: "empty", id: "list-empty" }, unreadOnlyList ? t("No unread jobs in this filter.") : "Nothing matches. Try another date range, ZIP or status."),
        h("button", { type: "button", class: "block", id: "list-reset", onclick: () => { const d = LIST_DEFAULT(); Object.assign(P, d, { favs: P.favs }); q = ""; search.value = ""; from.value = ""; to.value = ""; unreadOnlyList = false; saveListPrefs(P); render(); } }, "Reset filters"));
      results.replaceChildren(...shown.map(listRow));
    }
    show(back(), syncBar(), h("h1", { id: "list-title" }, t("Jobs & Leads")), viewSwitch("list"),
      h("div", { class: "hh-link-row" },
        h("button", { type: "button", class: "link", id: "list-my-jobs", onclick: () => go("#/my-jobs") }, t("My Jobs")),
        h("button", { type: "button", class: "link", id: "list-new", onclick: () => go("#/new") }, t("Add a job"))),
      h("h2", { class: "sub" }, t("Dates")), dateRow, custom,
      h("h2", { class: "sub" }, "ZIP"), zipRow, h("div", { class: "zip-add" }, zipIn, addZip), zipErr,
      h("h2", { class: "sub" }, t("Status")), statusRow, search, count, results, bottomBar());
    render();
  }
  function viewSwitch(cur) {
    return h("div", { class: "view-switch" + (window.HHPhase2 ? " three" : ""), id: "view-switch", role: "group", "aria-label": t("View") },
      window.HHPhase2 ? h("button", { type: "button", id: "view-calendar", "aria-pressed": String(cur === "calendar"), class: cur === "calendar" ? "on" : "", onclick: () => go("#/calendar") }, t("Calendar")) : null,
      h("button", { type: "button", id: "view-list", "aria-pressed": String(cur === "list"), class: cur === "list" ? "on" : "", onclick: () => go("#/list") }, t("List")),
      h("button", { type: "button", id: "view-map", "aria-pressed": String(cur === "map"), class: cur === "map" ? "on" : "", onclick: () => go("#/map") }, t("Map")));
  }
  // ---------- Job map (#/map): Leaflet + OpenStreetMap, all of the crew's jobs ----------
  async function viewMap() {
    const jobs = await guard(() => client.call("listJobs", wsId)); if (!jobs) return viewOffline();
    if (!window.HHMap) return viewNotFound();
    const day = today(), wk = C.listRange("this_week", day, "", "");
    let saved = "all_open"; try { const v = kv.get("hh-map:" + (me && me.id)); if (v === "today" || v === "this_week" || v === "all_open") saved = v; } catch (e) {}
    const view = window.HHMap.createView({
      jobs, today: day, weekRange: wk, filter: saved,
      onFilter: (k) => { try { kv.set("hh-map:" + (me && me.id), k); } catch (e) {} },
      fmtDay, fmtTime, statusLabel, isLead: (j) => C.isLead(j),
      onOpen: (j) => go("#/job/" + encodeURIComponent(j.id)) });
    show(back(), syncBar(), h("h1", { id: "map-title" }, t("Job map")), viewSwitch("map"), view.el, bottomBar());
    view.start();
  }
  function leadButtons(j) {
    const err = h("p", { class: "err small", role: "alert" });
    const acc = h("button", { class: "primary", "data-act": "accept", onclick: () => { markItemRead("job", j.id); go("#/job/" + encodeURIComponent(j.id) + "/accept"); } }, t("Book job"));
    const dec = j.status === "new" ? h("button", { "data-act": "decline", onclick: async (e) => {
      markItemRead("job", j.id);
      const b = e.currentTarget; err.textContent = "";
      if (!b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Tap again to pass"; b.classList.add("attn"); return; }
      busy(b, true); const mid = window.HHSync.rid("m_");
      const r = await client.write("updateJob", [j.id, { status: "declined", expectedVersion: expectedVersion(j) }], { mid, label: "Pass on job · " + j.customerName, jobId: j.id });
      if (r.error && r.error.code === "conflict") return showConflict(r, mid, err, { status: "declined" });
      if (settle(r, mid, err) === "error") return busy(b, false);
      toast(t("Passed on this lead")); route();
    } }, t("Pass")) : null;
    return [h("div", { class: "actions lead-actions" }, acc, dec), err];
  }
  function listRow(j) {
    const card = jobCard(j);
    card.classList.add("tappable");
    card.addEventListener("click", (e) => { if (e.target.closest("a, button")) return; markItemRead("job", j.id); go("#/job/" + encodeURIComponent(j.id)); });
    const when = card.querySelector(".when"); if (when) when.textContent = fmtDay(j.date) + " · " + when.textContent;
    card.querySelectorAll(".tag").forEach((t) => { if (t.textContent && Object.values(TAG_TXT).includes(t.textContent)) t.remove(); }); // no money on this list
    if (j.address) {
      const actions = card.querySelector(".actions");
      const map = onUseMarkRead("job", j.id, h("a", { class: "btn", "data-act": "map", href: C.mapUrl(j.address), target: "_blank", rel: "noopener" }, t("Map")));
      if (actions) actions.append(map);
      else add(card, h("div", { class: "actions list-links" }, map));
    }
    if (C.isLead(j) && can("lead:decide")) add(card, leadButtons(j));
    return card;
  }

  // ---------- expense ----------
  function viewExpense() {
    const err = inlineErr("exp-err"); const mid = window.HHSync.rid("m_");
    const save = h("button", { class: "primary block", type: "submit", id: "save-exp" }, t("Save expense"));
    const form = h("form", { id: "exp-form", onsubmit: async (e) => {
      e.preventDefault(); if (save.disabled) return; err.textContent = "";
      const f = Object.fromEntries(new FormData(form)); const c = C.parseCents(f.amount);
      if (!f.date) return (err.textContent = t("Date is required"));
      if (c === null || Number.isNaN(c) || c <= 0) return (err.textContent = c === null ? t("Enter an amount") : Number.isNaN(c) ? t("Amount must look like 120 or 120.50") : t("Amount must be more than $0"));
      busy(save, true);
      const r = await client.write("addExpense", [wsId, f], { mid, label: "Expense " + C.fmtMoney(c) });
      if (settle(r, mid, err) === "error") return busy(save, false);
      if (r.result) toast("Expense saved"); go("#/");
    } },
      h("label", { for: "e-date" }, t("Date *")), h("input", { id: "e-date", name: "date", type: "date", required: true, value: today() }),
      h("label", { for: "e-amount" }, t("Amount *")), h("input", { id: "e-amount", name: "amount", inputmode: "decimal", placeholder: "0.00" }),
      h("label", { for: "e-cat" }, t("Category")), h("select", { id: "e-cat", name: "category" }, [t("Supplies"), t("Fuel"), t("Dump fee"), t("Tools"), t("Other")].map((x) => h("option", {}, x))),
      h("label", { for: "e-note" }, t("Note")), h("input", { id: "e-note", name: "note", maxlength: 200 }), h("div", { class: "gap" }), save, err);
    show(back(), h("h1", {}, t("Add expense")), h("p", { class: "small muted" }, "Only you see your expenses."), form);
  }

  // ---------- money: day picker + week ----------
  async function viewMoney(day, week) {
    const d = /^\d{4}-\d{2}-\d{2}$/.test(day || "") ? day : today();
    const dow = (new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7; const from = week ? C.addDays(d, -dow) : d, to = week ? C.addDays(from, 6) : d;
    const m = await guard(() => client.call("getEarnings", wsId, me.id, from, to)); if (!m) return viewOffline();
    const pick = h("input", { type: "date", id: "money-day", value: d });
    pick.addEventListener("change", () => go("#/money/" + pick.value + (week ? "/week" : "")));
    show(back(), h("h1", {}, t("My money")), h("div", { class: "row" }, pick,
      h("button", { id: "money-day-btn", class: week ? "" : "primary", onclick: () => go("#/money/" + d) }, "Day"),
      h("button", { id: "money-week-btn", class: week ? "primary" : "", onclick: () => go("#/money/" + d + "/week") }, "Week")),
      moneyCard(m, week ? "Week of " + fmtDay(from) + " – " + fmtDay(to) : fmtDay(d), "r"), h("p", { class: "small muted" }, m.jobs + " of your jobs in this range."));
  }
  async function viewPayments() {
    const jobs = await guard(() => client.call("listJobs", wsId)); if (!jobs) return viewOffline();
    if (!can("money:all")) return viewNotFound();
    const rows = jobs.filter((j) => {
      if (!j.money) return false;
      const bal = j.money;
      const paid = bal.paid || 0, refunded = bal.refunded || 0, net = bal.net || 0;
      if ((j.price || 0) === 0 && paid === 0 && refunded === 0 && net === 0) return false;
      if ((j.status === "declined" || j.status === "cancelled") && paid === 0 && refunded === 0) return false;
      return true;
    }).sort((a, b) => b.date.localeCompare(a.date));
    show(back(), h("h1", {}, t("All payments")),
      rows.length
        ? h("ul", { class: "team", id: "pay-all-list" }, rows.map(payRow))
        : h("p", { class: "empty" }, t("No priced or paid jobs yet. Add a price to a job or record a payment to see it here.")));
  }

  // ---------- alerts ----------
  async function viewAlerts() {
    const ns = await guard(() => client.call("notifications")); if (!ns) return viewOffline();
    const txt = { assigned: t("New job assigned to you"), done: t("Job marked done"), new_lead: t("New lead") };
    show(back(), h("h1", {}, t("Alerts")), ns.length ? h("ul", { class: "team", id: "alerts" }, ns.slice().reverse().map((n) => h("li", { class: n.seen ? "" : "unseen" },
      h("button", { class: "link", onclick: () => go("#/job/" + encodeURIComponent(n.jobId)) }, txt[n.event] || n.event), h("span", { class: "small muted" }, n.seen ? "" : "New")))) : h("p", { class: "empty" }, "No alerts."),
      h("p", { class: "small muted" }, "Phone push alerts come in a later step."));
    const unseen = ns.filter((n) => !n.seen).map((n) => n.id); if (unseen.length && client.online) client.call("markSeen", unseen).catch(() => {});
  }

  // ---------- needs attention ----------
  function viewAttention() {
    const f = client.failed;
    const card = (op) => {
      const c = op.error.code;
      const btns = [];
      if (c === "conflict") btns.push(h("button", { "data-act": "mine", onclick: async () => { await client.retryFailed(op.id, { force: true }); route(); } }, t("Use mine")), h("button", { "data-act": "theirs", onclick: () => { client.discardFailed(op.id); route(); } }, t("Keep theirs")));
      else if (c === "possible_duplicate") btns.push(h("button", { "data-act": "saveanyway", onclick: async () => { await client.retryFailed(op.id, { force: true }); route(); } }, t("Save as new anyway")));
      else if (c === "overpay") btns.push(h("button", { "data-act": "over", onclick: async () => { await client.retryFailed(op.id, { force: true }); route(); } }, t("Record anyway")));
      else if (c !== "wrong_user") btns.push(h("button", { "data-act": "retry", class: "primary", onclick: async () => { await client.retryFailed(op.id); route(); } }, t("Try again")));
      const disc = h("button", { "data-act": "discard", onclick: () => { if (disc.dataset.sure) { client.discardFailed(op.id); route(); } else { disc.dataset.sure = "1"; disc.textContent = "Tap again to throw it away"; } } }, "Discard");
      btns.push(disc);
      const cur = op.error.current;
      const detail = c === "conflict" && cur ? "Now on the board: " + (statusLabel(cur.status)) + (cur.notes ? " · notes \"" + C.cleanText(cur.notes, 60) + "\"" : "")
        : c === "possible_duplicate" && cur && cur.customerName ? "Looks like: " + cur.customerName + " · " + fmtDay(cur.date) : null;
      return h("article", { class: "card", "data-op": op.id }, h("b", { class: "wrap-any" }, op.label), h("p", { class: "err" }, op.error.message),
        detail ? h("p", { class: "small wrap-any" }, detail) : null, h("div", { class: "row" }, btns));
    };
    show(back(), h("h1", {}, t("Needs your attention")), h("p", { class: "small muted" }, "These changes didn't go through. Nothing is thrown away unless you discard it."),
      f.length ? h("div", { id: "attention-list" }, f.map(card)) : h("p", { class: "empty" }, "All clear."));
  }

  // ---------- KLC admin (step-up) ----------
  async function viewAdmin() {
    if (!me.platformAdmin) return viewNotFound();
    try {
      const rows = await client.call("klcAdminOverview");
      show(back(), h("h1", {}, t("KLC admin")), h("ul", { class: "team", id: "admin-list" }, rows.map((r) => h("li", {}, h("span", { class: "wrap-any" }, r.name), h("span", {}, (r.founder ? t("Founder") : r.plan) + " · " + r.members + " people · " + r.jobs + " jobs")))));
    } catch (e) {
      if (e.code !== "step_up") { toast(e.message); return go("#/"); }
      const err = inlineErr("admin-err"); const pw = h("input", { type: "password", id: "admin-pw", autocomplete: "current-password" });
      const btn = h("button", { class: "primary block", type: "submit", id: "admin-unlock" }, t("Unlock"));
      show(back(), h("h1", {}, t("KLC admin")), h("p", {}, "Enter your password again to open KLC admin."),
        h("form", { id: "admin-form", onsubmit: async (ev) => { ev.preventDefault(); busy(btn, true); try { await client.unlockAdmin(pw.value); route(); } catch (x) { err.textContent = x.message; busy(btn, false); } } },
          h("label", { for: "admin-pw" }, t("Password")), pwField(pw), h("div", { class: "gap" }), btn, err));
    }
  }
  function viewWorkspaces() {
    show(back(), h("h1", {}, t("Choose a workspace")), h("div", { id: "ws-list" }, me.memberships.map((m) =>
      h("button", { class: "block" + (m.workspaceId === wsId ? " primary" : ""), "data-ws": m.workspaceId, onclick: () => { kv.set("hh-ws:" + me.id, m.workspaceId); ws = null; go("#/"); } },
        (m.workspaceName || m.workspaceId) + " · " + m.role))));
  }
  function viewNotFound() { show(back(), h("h1", { id: "not-found" }, t("Job not found")), h("p", {}, "That link doesn't match anything you can see."), h("button", { class: "primary block", onclick: () => go("#/") }, "Go to today")); }


  function workspaceAccessAllowed(w, membership) {
    if (membership && membership.accessAllowed === true) return true;
    if (membership && membership.accessAllowed === false && !(w && (w.accessAllowed || (w.billing && w.billing.exempt)))) return false;
    if (!w) return membership ? membership.accessAllowed !== false : false;
    if (w.accessAllowed === true) return true;
    const b = w.billing || {};
    if (b.exempt || b.founder) return true;
    const st = b.status || membership && membership.billingStatus;
    return st === "trialing" || st === "active";
  }
  // One plan for now: /checkout/contractor/ opens the working HandHop $99 payment link with this workspace id and the signed-in
  // email filled in. The email rides in the #fragment so it never reaches server logs or the visit counter.
  function checkoutUrl(plan, wsId) {
    let em = "";
    try { em = String((client && client.email && client.email()) || "").trim(); } catch (e) { em = ""; }
    return "https://handhop.klcautomation.net/checkout/contractor/?ws=" + encodeURIComponent(wsId || "") + (em ? "#email=" + encodeURIComponent(em) : "");
  }
  // Card step. Sign-up and the job board are free with no card. A card is asked for only when a crew books its first
  // homeowner request (that is what unlocks the homeowner's contact details), or when a crew's access period ends.
  // Trial rule: a crew still inside its free trial saves a card that is charged only when the trial ends. The pay-today
  // payment link charges $99 right away, and no existing link can match the trial days left, so while the trial is running
  // the card prompt is hidden until in-app checkout ships. Trial running = status trialing and trial end not passed.
  function trialRunning(w) {
    const b = (w && w.billing) || {};
    if (b.exempt || b.founder) return false;
    if (b.status !== "trialing") return false;
    if (!b.trialEndsAt) return true;
    const end = Date.parse(b.trialEndsAt);
    return !isFinite(end) || end > Date.now();
  }
  function trialNote(w) {
    const b = (w && w.billing) || {};
    let d = "";
    try { if (b.trialEndsAt) d = new Date(b.trialEndsAt).toLocaleDateString(loc(), { month: "long", day: "numeric", year: "numeric" }); } catch (e) { d = ""; }
    return d ? t("You're on your free trial until {date}. No card needed yet.", { date: d }) : t("You're on your free trial. No card needed yet.");
  }
  function showCardPrompt(errEl) {
    if (!errEl) return;
    if (trialRunning(ws)) {
      errEl.textContent = trialNote(ws);
      errEl.hidden = false;
      if (errEl.scrollIntoView) errEl.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    const id = wsId;
    errEl.textContent = "";
    errEl.hidden = false;
    errEl.appendChild(document.createTextNode(t("Add a card to book your first job. You can cancel anytime.") + " "));
    const a1 = h("a", { id: "card-prompt-standard", href: checkoutUrl("contractor", id) }, t("Add a card ($99/mo)"));
    errEl.appendChild(a1);
    if (errEl.scrollIntoView) errEl.scrollIntoView({ block: "center", behavior: "smooth" });
  }
  function viewPaywall(w) {
    const id = (w && w.id) || wsId;
    show(
      h("h1", { id: "paywall-title" }, t("Your access has ended")),
      h("p", {}, "Pick a plan to keep using HandHop. Your jobs and customers are safe and will be here when you come back."),
      h("p", {}, h("a", { class: "primary block", id: "paywall-trial", href: checkoutUrl("contractor", id) }, "Keep going, $99/mo")),
      h("p", { class: "muted" }, "By continuing to checkout you agree to our Terms of Service and Privacy Policy, and confirm you are an independent business solely responsible for your own licenses, permits, and insurance. Cancel anytime."),
      me.memberships && me.memberships.length > 1 ? h("p", {}, h("button", { class: "link", onclick: () => go("#/ws") }, "Switch workspace")) : null,
      h("p", {}, h("button", { class: "link", onclick: () => signOut() }, t("Sign out")))
    );
  }

  // ---------- open slots (homepage t("Crews in your area")) ----------
  const FRONT_DESK = "(812) 940-3556";
  function slotAreaLine(s) {
    const area = s && s.area ? s.area : "";
    const route = C.cleanText((s && s.routeLabel) || "", 80);
    return route ? (area + " (or on the way back toward " + route + ")") : area;
  }
  function slotTapLine(s) {
    const c = Number(s.callTaps || 0), x = Number(s.textTaps || 0);
    const calls = c + (c === 1 ? " call" : " calls");
    const texts = x + (x === 1 ? " text" : " texts");
    return calls + " · " + texts;
  }
  function verifiedBadge(count) {
    const n = Math.max(0, parseInt(count, 10) || 0);
    if (n >= 1) return t(n === 1 ? "Verified local crew · {n} completed job" : "Verified local crew · {n} completed jobs", { n: n });
    return t("Local crew · Verified");
  }
  function ratingLine(s) {
    const countRaw = s && (s.reviewCount != null ? s.reviewCount : s.review_count);
    const avgRaw = s && (s.reviewAvg != null ? s.reviewAvg : s.review_avg);
    const count = parseInt(countRaw, 10);
    const avg = avgRaw == null || avgRaw === "" ? NaN : parseFloat(avgRaw);
    if (!(count >= 1) || !Number.isFinite(avg)) return "";
    const key = count === 1 ? "★ {avg} · {n} HandHop Verified review" : "★ {avg} · {n} HandHop Verified reviews";
    return t(key, { avg: avg.toFixed(1), n: count });
  }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(() => true).catch(() => copyFallback(text));
    }
    return Promise.resolve(copyFallback(text));
  }
  function copyFallback(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }
  function shareOpenSlotBlurb(s) {
    const when = (s && s.date) ? fmtDay(s.date) : "";
    const windowLabel = (s && s.window) || "";
    const area = (s && s.area) || "";
    const line = [when, windowLabel, area].filter(Boolean).join(" · ");
    const note = C.cleanText((s && s.note) || "", 280);
    const code = String((s && (s.slotCode || s.slot_code)) || "").trim();
    const id = String((s && s.id) || "");
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
    const link = uuid
      ? "https://handhop.klcautomation.net/post-a-job/?slot=" + id
      : "https://handhop.klcautomation.net";
    const parts = [t("Already nearby · no trip charge"), "", line];
    if (note) parts.push("", note);
    if (/^HH-\d{4}$/.test(code)) parts.push("", t("Code: {code}", { code: code }));
    parts.push("", link);
    return parts.join("\n");
  }
  async function viewOpenSlots() {
    if (!can("slot:read")) return viewNotFound();
    const res = await guard(() => client.call("listOpenSlots", wsId));
    if (!res) return viewOffline();
    const slots = Array.isArray(res) ? res : [];
    const canWrite = can("slot:write");
    const err = inlineErr("open-slot-err");
    const mid = window.HHSync.rid("m_");
    const field = (label, name, attrs) => [h("label", { for: "os-" + name }, label), h("input", Object.assign({ id: "os-" + name, name }, attrs || {}))];
    const tomorrow = C.addDays(today(), 1);
    const callBox = h("input", { type: "checkbox", id: "os-allow-call", name: "allowCall" });
    const textBox = h("input", { type: "checkbox", id: "os-allow-text", name: "allowText" });
    const phone = h("input", { id: "os-phone", name: "contactPhone", type: "tel", maxlength: 24, inputmode: "tel", autocomplete: "tel", placeholder: "(812) 940-3556" });
    const phoneWrap = h("div", { id: "os-phone-wrap", hidden: true },
      h("label", { for: "os-phone" }, t("Public contact phone")),
      h("p", { class: "small muted", id: "os-phone-hint" }, "Shown only if you allow Call now or Text now. Use the KLC desk if you don't want your personal cell on the site."),
      phone,
      h("button", { type: "button", id: "os-front-desk", class: "block", onclick: () => { phone.value = FRONT_DESK; } }, t("Use Amelia, KLC's front desk ") + FRONT_DESK));
    const syncPhone = () => { const on = callBox.checked || textBox.checked; phoneWrap.hidden = !on; phone.required = on; };
    callBox.addEventListener("change", syncPhone);
    textBox.addEventListener("change", syncPhone);
    const save = h("button", { class: "primary block", type: "submit", id: "os-save" }, t("Post an afternoon opening"));
    const form = canWrite ? h("form", { id: "open-slot-form", onsubmit: async (e) => {
      e.preventDefault(); if (save.disabled) return; err.textContent = "";
      const f = Object.fromEntries(new FormData(form));
      const area = C.cleanText(f.area, 80);
      const windowLabel = C.cleanText(f.window, 80);
      const trade = C.cleanText(f.trade, 80);
      const note = C.cleanText(f.note, 280);
      const route = C.cleanText(f.routeLabel, 80);
      if (!f.date) return (err.textContent = t("Date is required"));
      if (area.length < 2) return (err.textContent = t("Neighborhood or ZIP is required"));
      if (windowLabel.length < 2) return (err.textContent = t("Open time window is required"));
      const allowCall = !!callBox.checked, allowText = !!textBox.checked;
      const contactPhone = C.cleanText(f.contactPhone, 24);
      if ((allowCall || allowText) && contactPhone.length < 7) return (err.textContent = t("Add a public contact phone, or use Amelia, KLC's front desk."));
      const input = { date: f.date, area, window: windowLabel, note, routeLabel: route, allowCall, allowText };
      if (trade) input.trade = trade;
      if (allowCall || allowText) input.contactPhone = contactPhone;
      busy(save, true);
      const r = await client.write("postOpenSlot", [wsId, input], { mid, label: "Open slot · " + area });
      if (settle(r, mid, err) === "error") return busy(save, false);
      toast("Open slot posted");
      go("#/open-slot");
    } },
      h("div", { class: "row" }, h("div", {}, field(t("Date *"), "date", { type: "date", required: true, value: tomorrow, min: today() }))),
      field(t("Neighborhood / ZIP *"), "area", { maxlength: 80, autocomplete: "off", placeholder: "Lyndon / Louisville 40222" }),
      h("p", { class: "hint", id: "os-area-hint" }, "Area only, no customer name or address"),
      h("label", { for: "os-trade" }, t("Trade")),
      h("select", { id: "os-trade", name: "trade" },
        h("option", { value: "" }, t("Any / general")),
        SERVICE_TRADES.filter((x) => x !== "Other").map((x) => h("option", { value: x }, t(x)))
      ),
      field(t("Open time window *"), "window", { maxlength: 80, placeholder: "Open after 2:00 PM" }),
      h("label", { for: "os-note" }, t("Short note")),
      h("textarea", { id: "os-note", name: "note", maxlength: 280, rows: 3, placeholder: t("Already in the neighborhood. Ask about a neighbor rate.") }),
      field(t("On the way back toward (optional)"), "routeLabel", { maxlength: 80, autocomplete: "off", placeholder: t("e.g., Jeffersonville / Charlestown or along I-265") }),
      h("div", { class: "toggle-row" },
        h("label", { class: "toggle", for: "os-allow-call" }, callBox, h("span", {}, 'Allow t("Call now")')),
        h("label", { class: "toggle", for: "os-allow-text" }, textBox, h("span", {}, 'Allow t("Text now")'))),
      phoneWrap,
      h("div", { class: "gap" }), save, err) : null;

    const cards = slots.map((s) => {
      const hideBtn = canWrite ? h("button", { type: "button", id: "os-hide-" + s.id, onclick: (e) => {
        const btn = e.currentTarget;
        if (!btn.dataset.sure) { btn.dataset.sure = "1"; btn.textContent = "Tap again to hide"; return; }
        const hid = window.HHSync.rid("m_");
        busy(btn, true, t("Hiding…"));
        client.write("hideOpenSlot", [wsId, s.id], { mid: hid, label: t("Hide open slot") }).then((r) => {
          if (settle(r, hid, err) === "error") return busy(btn, false, t("Hide"));
          toast("Open slot hidden"); route();
        });
      } }, t("Hide")) : null;
      const fillBtn = canWrite ? h("button", { type: "button", class: "primary", id: "os-fill-" + s.id, onclick: (e) => {
        const btn = e.currentTarget;
        const hid = window.HHSync.rid("m_");
        busy(btn, true, t("Saving…"));
        client.write("fillOpenSlot", [wsId, s.id], { mid: hid, label: t("Mark filled") }).then((r) => {
          if (settle(r, hid, err) === "error") return busy(btn, false, t("Mark filled"));
          toast("Marked filled"); route();
        });
      } }, t("Mark filled")) : null;
      const badges = [];
      if (s.allowCall) badges.push(h("span", { class: "tag slot-badge" }, t("Call")));
      if (s.allowText) badges.push(h("span", { class: "tag slot-badge" }, t("Text")));
      const slotCode = String(s.slotCode || s.slot_code || "").trim();
      const refLine = /^HH-\d{4}$/.test(slotCode) ? h("p", { class: "meta slot-ref" }, t("Ref: {code}", { code: slotCode })) : null;
      const count = s.completedJobsCount != null ? s.completedJobsCount : s.completed_jobs_count;
      const shareBtn = h("button", { type: "button", class: "block", id: "os-share-" + s.id, onclick: async (e) => {
        const btn = e.currentTarget;
        const ok = await copyText(shareOpenSlotBlurb(s));
        const prev = btn.textContent;
        btn.textContent = ok ? t("Copied!") : t("Copy failed");
        window.setTimeout(() => { btn.textContent = prev; }, 1600);
      } }, t("Share my open slot"));
      return h("article", { class: "card", "data-slot": s.id },
        h("div", { class: "when" }, fmtDay(s.date) + " · " + (s.window || "")),
        h("div", { class: "cust wrap-any" }, slotAreaLine(s)),
        refLine,
        h("p", { class: "meta slot-verified", "data-verified": s.id }, verifiedBadge(count)),
        ratingLine(s) ? h("p", { class: "meta slot-rating", "data-rating": s.id }, ratingLine(s)) : null,
        s.note ? h("p", { class: "meta wrap-any" }, s.note) : null,
        h("p", { class: "meta slot-taps", "data-taps": s.id }, slotTapLine(s)),
        badges.length ? h("div", {}, badges) : null,
        h("div", { class: "actions" }, shareBtn, fillBtn, hideBtn));
    });

    const weatherRescue = canWrite ? h("div", { id: "os-weather-rescue", hidden: true }) : null;
    show(back(), syncBar(), h("h1", { id: "open-slots-heading" }, canWrite ? t("Post an afternoon opening") : t("Afternoon openings")),
      canWrite ? h("p", { class: "muted" }, t("This posts to the HandHop homepage under “Crews in your area.” Neighborhood and ZIP only, never a customer name or street address.")) : null,
      weatherRescue,
      form,
      h("section", { id: "my-open-slots" },
        h("h2", {}, t("Active open slots")),
        slots.length ? cards : h("p", { class: "empty", id: "os-empty" }, t("No active open slots.")),
        canWrite ? null : h("p", { class: "small muted" }, t("The owner or an admin can post, hide, or mark a slot filled."))));
    if (canWrite && window.HandHopWeather && typeof window.HandHopWeather.load === "function") {
      window.HandHopWeather.load().then(function (wx) {
        const box = document.getElementById("os-weather-rescue");
        if (!box || !document.getElementById("open-slot-form")) return;
        const preset = wx && wx.ok ? wx.preset : null;
        if (!preset) return;
        const btn = h("button", { type: "button", class: "block", id: "os-weather-preset", onclick: function () {
          const note = document.getElementById("os-note");
          const win = document.getElementById("os-window");
          const area = document.getElementById("os-area");
          const date = document.getElementById("os-date");
          const keepArea = area ? area.value : "";
          const keepDate = date ? date.value : "";
          if (win && preset.window) win.value = preset.window;
          if (note && preset.note) note.value = preset.note;
          if (area) area.value = keepArea;
          if (date) date.value = keepDate;
        } }, t(preset.button));
        box.replaceChildren(btn);
        box.hidden = false;
      }).catch(function () {});
    }
  }

  function fmtStamp(ts) {
    const day = String(ts || "").slice(0, 10);
    return day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? fmtDay(day) : "";
  }
  function requestStatusLabel(r) {
    const stage = C.requestStage(r);
    return ({ pending_review: t("Needs review"), approved: t("On the board"), claimed: t("Claimed"), scheduled: t("Scheduled"), completed: t("Completed"), closed: t("Passed") })[stage] || stage;
  }
  // Homeowner booked text is ON (C.FEATURES.homeownerConfirm === true). Kill switch: localStorage hh_flag_homeowner_confirm = "0".
  function confirmFlagOn() {
    if (C.FEATURES.homeownerConfirm !== true) return false;
    try { return localStorage.getItem("hh_flag_homeowner_confirm") !== "0"; } catch (e) { return true; }
  }
  function whenLine(r) {
    return fmtDay(r.scheduledDate) + " · " + fmtTime(r.scheduledTime);
  }
  // Inline "Schedule it" step on the claimed card. Also used (hidden until tapped) to reschedule.
  function scheduleForm(r, err, isResched) {
    const id = r.id;
    const dateIn = h("input", { type: "date", id: "sch-date-" + id, min: today(), value: r.scheduledDate || "", "aria-label": t("Date") });
    const timeIn = h("input", { type: "time", id: "sch-time-" + id, value: r.scheduledTime ? String(r.scheduledTime).slice(0, 5) : "", "aria-label": t("Time") });
    const quoteIn = h("input", { type: "text", id: "sch-quote-" + id, maxlength: "120", autocomplete: "off", value: r.crewQuote || "", placeholder: t("Example: $180, or $60 an hour"), "aria-label": t("Your quote or estimate (optional)") });
    const noteIn = h("textarea", { id: "sch-note-" + id, maxlength: "500", rows: "2", "aria-label": t("Note (optional)") });
    noteIn.value = r.crewNote || "";
    const ferr = h("p", { class: "err", id: "sch-err-" + id, role: "alert" });
    const msgFor = { date_missing: t("Pick a date."), date_past: t("Pick today or a later date."), time_missing: t("Pick a time."), quote_long: t("Keep the quote under 120 characters."), note_long: t("Keep the note under 500 characters.") };
    const save = h("button", { type: "button", class: "primary", id: "sch-save-" + id, onclick: async (e) => {
      ferr.textContent = ""; err.textContent = "";
      const chk = C.checkSchedule({ date: dateIn.value, time: timeIn.value, quote: quoteIn.value, note: noteIn.value }, today());
      if (!chk.ok) { ferr.textContent = msgFor[chk.code] || t("Check the date and time."); (chk.field === "date" ? dateIn : chk.field === "time" ? timeIn : chk.field === "quote" ? quoteIn : noteIn).focus(); return; }
      markItemRead("request", id);
      const btn = e.currentTarget; busy(btn, true, t("Saving…"));
      const mid = window.HHSync.rid("m_");
      const res = await client.write("scheduleJobRequest", [wsId, id, chk.value], { mid, label: t("Schedule it") });
      if (settle(res, mid, ferr) === "error") return busy(btn, false, isResched ? t("Save new time") : t("Save schedule"));
      if (res.queued) { busy(btn, false, isResched ? t("Save new time") : t("Save schedule")); return; }
      toast(isResched ? t("Rescheduled") : t("Scheduled")); route();
    } }, isResched ? t("Save new time") : t("Save schedule"));
    const kids = [
      h("h3", { class: "sched-title" }, isResched ? t("Reschedule") : t("Schedule it")),
      h("div", { class: "sched-row" },
        h("div", {}, h("label", { for: "sch-date-" + id }, t("Date")), dateIn),
        h("div", {}, h("label", { for: "sch-time-" + id }, t("Time")), timeIn)),
      h("label", { for: "sch-quote-" + id }, t("Your quote or estimate (optional)")), quoteIn,
      h("label", { for: "sch-note-" + id }, t("Note (optional)")), noteIn,
      ferr,
      h("div", { class: "actions sched-actions" }, save)
    ];
    const form = h("div", { class: "sched-form", id: "sch-form-" + id, "data-sched": isResched ? "resched" : "new", hidden: isResched ? true : null }, kids);
    return form;
  }
  // Booked text for the homeowner. The app sends nothing: these are plain sms:/mailto: links that open the crew member's
  // own text or email app with the message filled in. They press Send themselves. Language follows the app language.
  function confirmLinks(r) {
    if (!confirmFlagOn() || C.requestStage(r) !== "scheduled") return null;
    const lang = (window.HH_I18N && HH_I18N.getLang && HH_I18N.getLang()) === "es" ? "es" : "en";
    const msg = C.confirmationMessage(lang, { homeownerFirst: firstNameOf(r.customerName), crewFirst: firstNameOf(me && me.name) || "", date: r.scheduledDate, time: r.scheduledTime, quote: r.crewQuote });
    const tel = e164(r.customerPhone), mail = r.customerEmail;
    const kids = [];
    if (tel) kids.push(h("a", { class: "btn", id: "sch-confirm-sms-" + r.id, href: "sms:" + tel + "?&body=" + encodeURIComponent(msg), "data-confirm": "sms" }, t("Text booking confirmation")));
    if (mail) kids.push(h("a", { class: "btn", id: "sch-confirm-mail-" + r.id, href: "mailto:" + mail + "?subject=" + encodeURIComponent(lang === "es" ? "Tu cita con HandHop" : "Your booking with HandHop") + "&body=" + encodeURIComponent(msg), "data-confirm": "mail" }, t("Email booking confirmation")));
    return kids.length ? h("div", { class: "row sched-confirm", id: "sch-confirm-" + r.id }, kids) : null;
  }
  function telHref(phone) {
    const d = String(phone || "").replace(/\D/g, "");
    if (d.length === 11 && d.charAt(0) === "1") return "tel:+1" + d.slice(1);
    if (d.length === 10) return "tel:+1" + d;
    return phone ? "tel:" + String(phone).replace(/[^0-9+]/g, "") : "";
  }
  function e164(phone) {
    const d = String(phone || "").replace(/\D/g, "");
    if (d.length === 11 && d.charAt(0) === "1") return "+1" + d.slice(1);
    if (d.length === 10) return "+1" + d;
    return "";
  }
  function firstNameOf(name) {
    return String(name || "").trim().split(/\s+/)[0] || "";
  }
  function textHomeownerHref(r) {
    const tel = e164(r && r.customerPhone);
    if (!tel) return "";
    const first = firstNameOf(r.customerName);
    const greet = first ? ("Hi " + first + ",") : "Hi,";
    const title = (r && r.title) || "a job";
    const town = (r && r.townOrZip) || "your area";
    const body = greet + " saw your HandHop request for " + title + " in " + town + ", I can help with this. What time works best?";
    return "sms:" + tel + "?&body=" + encodeURIComponent(body);
  }
  // Homeowner photos of the problem. Paths only ever arrive for a request this workspace claimed
  // (hh_list_job_requests returns photoPath/photoPaths only then); this also refuses to draw them otherwise.
  function requestPhotoPaths(r) {
    if (!r || !isMine(r)) return [];
    const list = Array.isArray(r.photoPaths) && r.photoPaths.length ? r.photoPaths : (r.photoPath ? [r.photoPath] : []);
    return list.filter((p) => typeof p === "string" && /^incoming\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$/i.test(p)).slice(0, 5);
  }
  function requestPhotoCount(r) {
    if (!r) return 0;
    const n = Number(r.photoCount);
    if (Number.isFinite(n) && n > 0) return Math.min(5, Math.floor(n));
    return r.hasPhoto ? 1 : 0;
  }
  function requestPhotos(r) {
    const paths = requestPhotoPaths(r);
    if (!paths.length) return null;
    const imgs = paths.map((path, i) => {
      const img = h("img", { class: "request-photo", alt: paths.length > 1 ? t("Job photo {n}", { n: i + 1 }) : t("Job photo"), "data-photo": path, loading: "lazy" });
      client.call("signJobRequestPhoto", path).then((url) => {
        if (url && img.isConnected) img.src = url;
      }).catch(() => {});
      return h("a", { class: "request-photo-link", href: "#", target: "_blank", rel: "noopener noreferrer", onclick: (e) => { if (!img.src) e.preventDefault(); else e.currentTarget.href = img.src; } }, img);
    });
    return h("div", { class: "request-photos", "data-request-photos": String(paths.length) },
      h("p", { class: "meta request-photos-title" }, paths.length > 1 ? t("Homeowner photos ({n})", { n: paths.length }) : t("Homeowner photo")),
      h("div", { class: "request-photos-grid" }, imgs));
  }
  function isMine(r) {
    return !!(r && r.claimedByWorkspaceId && r.claimedByWorkspaceId === wsId);
  }
  function requestCard(r, err) {
    const canAct = can("request:act");
    const mine = isMine(r);
    const stage = C.requestStage(r);
    const unclaimed = !r.claimedByWorkspaceId && (r.status === "pending_review" || r.status === "approved");
    const book = canAct && unclaimed ? h("button", { class: "primary", type: "button", id: "req-book-" + r.id, onclick: async (e) => {
      markItemRead("request", r.id);
      const btn = e.currentTarget; busy(btn, true, t("Claiming…"));
      const mid = window.HHSync.rid("m_");
      const res = await client.write("claimJobRequest", [wsId, r.id], { mid, label: t("Claim lead") });
      if (settle(res, mid, err) === "error") {
        if (res.error && res.error.code === "card_required") showCardPrompt(err);
        return busy(btn, false, t("Claim lead"));
      }
      toast(t("Lead claimed")); route();
    } }, t("Claim lead")) : null;
    const approve = canAct && unclaimed && r.status === "pending_review" ? h("button", { type: "button", id: "req-approve-" + r.id, onclick: async (e) => {
      markItemRead("request", r.id);
      const btn = e.currentTarget; busy(btn, true, t("Approving…"));
      const mid = window.HHSync.rid("m_");
      const res = await client.write("approveJobRequest", [wsId, r.id], { mid, label: t("Approve to board") });
      if (settle(res, mid, err) === "error") return busy(btn, false, t("Approve to board"));
      toast("Approved to the board"); route();
    } }, t("Approve to board")) : null;
    const pass = canAct && unclaimed ? h("button", { type: "button", id: "req-pass-" + r.id, onclick: async (e) => {
      markItemRead("request", r.id);
      const btn = e.currentTarget; busy(btn, true, t("Saving…"));
      const mid = window.HHSync.rid("m_");
      const res = await client.write("dismissJobRequest", [wsId, r.id], { mid, label: t("Pass on request") });
      if (settle(res, mid, err) === "error") return busy(btn, false, t("Pass"));
      toast("Passed"); route();
    } }, t("Pass")) : null;
    const release = can("request:release") && mine && (stage === "claimed" || stage === "scheduled") ? h("button", { type: "button", id: "req-release-" + r.id, onclick: async (e) => {
      const btn = e.currentTarget; busy(btn, true, t("Releasing…"));
      const mid = window.HHSync.rid("m_");
      const res = await client.write("releaseJobRequest", [wsId, r.id], { mid, label: t("Release back to pool") });
      if (settle(res, mid, err) === "error") return busy(btn, false, t("Release back to the pool"));
      toast("Released back to the pool"); route();
    } }, t("Release back to pool")) : null;
    const pastDue = isPastDueScheduled(r);
    const complete = canAct && mine && stage === "scheduled" ? h("button", { class: "primary", type: "button", id: "req-complete-" + r.id, onclick: async (e) => {
      if (pastDue) return markPastDueCompleted(r, e.currentTarget, err);
      const btn = e.currentTarget; busy(btn, true, t("Saving…"));
      const mid = window.HHSync.rid("m_");
      const res = await client.write("completeJobRequest", [wsId, r.id], { mid, label: t("Mark completed") });
      if (settle(res, mid, err) === "error") return busy(btn, false, t("Mark completed"));
      toast("Marked completed"); route();
    } }, pastDue ? t("Mark this job completed") : t("Mark completed")) : null;
    const slot = r.sourceSlot;
    const slotLine = slot ? [fmtStamp(slot.date), slot.area, slot.window].filter(Boolean).join(" · ") : "";
    const lines = [
      h("div", { class: "when" }, (fmtStamp(r.createdAt) || "New request") + (r.category ? " · " + r.category : "")),
      titleRow(r.title || t("Lead"), "cust"),
      h("p", { class: "meta wrap-any" }, [r.townOrZip, r.timing, r.budgetNote].filter(Boolean).join(" · ")),
      r.description ? h("p", { class: "meta wrap-any", "data-desc": "1" }, r.description) : null,
      slotLine ? h("span", { class: "tag slot-badge" }, "Open slot · " + slotLine) : null,
      h("span", { class: "tag" + (stage === "completed" ? " completed" : "") + (stage === "scheduled" ? " scheduled" : ""), "data-stage": stage }, requestStatusLabel(r)),
    ];
    if (mine) {
      if (r.customerName) lines.push(h("p", { class: "meta wrap-any", "data-contact": "name" }, r.customerName));
      if (r.customerEmail) lines.push(h("p", { class: "meta wrap-any" }, h("a", { href: "mailto:" + r.customerEmail }, r.customerEmail)));
      const shownPhone = displayPhone(r.customerPhone);
      if (shownPhone) lines.push(h("p", { class: "meta wrap-any phone-line", "data-contact": "phone" }, telHref(r.customerPhone) ? h("a", { href: telHref(r.customerPhone) }, shownPhone) : shownPhone));
      if (r.streetAddress) lines.push(h("p", { class: "meta wrap-any", "data-contact": "street" }, r.streetAddress));
      lines.push(requestPhotos(r));
      if (telHref(r.customerPhone) || textHomeownerHref(r)) {
        const callLabel = shownPhone ? t("Call") + " " + shownPhone : t("Call");
        lines.push(h("div", { class: "row request-contact-actions" },
          telHref(r.customerPhone) ? onUseMarkRead("request", r.id, h("a", { class: "btn btn-call", id: "req-call-" + r.id, href: telHref(r.customerPhone), "aria-label": callLabel }, callLabel)) : null,
          textHomeownerHref(r) ? onUseMarkRead("request", r.id, h("a", { class: "btn", id: "req-text-" + r.id, href: textHomeownerHref(r) }, t("Text homeowner"))) : null
        ));
      }
      const reschedBtn = canAct && stage === "scheduled" ? h("button", { type: "button", id: "req-resched-" + r.id, onclick: () => {
        const f = document.getElementById("sch-form-" + r.id); if (f) { f.hidden = !f.hidden; if (!f.hidden) { const d = f.querySelector("input"); if (d) d.focus(); } }
      } }, t("Reschedule")) : null;
      if (stage === "scheduled") {
        lines.splice(lines.findIndex((x) => x && x.className && String(x.className).indexOf("tag") === 0 && x.getAttribute("data-stage")) + 1, 0,
          h("p", { class: "sched-when", id: "req-when-" + r.id, "data-scheduled": "1" }, whenLine(r)),
          r.crewQuote ? h("p", { class: "meta wrap-any", "data-quote": "1" }, t("Your quote") + ": " + r.crewQuote) : null,
          r.crewNote ? h("p", { class: "meta wrap-any", "data-note": "1" }, r.crewNote) : null);
      }
      if (stage === "claimed" && canAct) {
        lines.push(h("p", { class: "small muted sched-next", id: "req-next-" + r.id }, t("Next: call or text them, then schedule it.")));
        lines.push(scheduleForm(r, err, false));
      }
      if (stage === "scheduled" && canAct) {
        lines.push(scheduleForm(r, err, true));
        lines.push(confirmLinks(r));
      }
      lines.push(h("div", { class: "actions request-actions" }, complete, reschedBtn, release));
    } else {
      const photoN = requestPhotoCount(r);
      if (photoN > 0) {
        // Count only. No paths or images reach a crew until it claims the request.
        lines.push(h("p", { class: "meta", "data-photo-note": String(photoN) }, photoN > 1
          ? t("Photos attached ({n}), unlock when you claim it", { n: photoN })
          : t("Photo attached, unlocks when you claim it")));
      }
      lines.push(h("div", { class: "actions request-actions" }, book, approve, pass));
    }
    if (mine) {
      const rv = readCloseoutReview();
      if (rv && rv.id === r.id && r.status === "completed") lines.push(reviewFollowUpCard(rv, { inline: true }));
      else if (pastDue) lines.push(h("p", { class: "small muted closeout-hint", "data-closeout": "past-due" }, t("This scheduled job is past its date. Mark it completed when it is finished.")));
    }
    lines.push(readToggleBtn("request", r.id));
    const card = h("article", { class: "card request-card", "data-request": r.id, "data-status": r.status, "data-claimed": mine ? "mine" : "open" }, lines);
    card.addEventListener("click", (e) => { if (e.target.closest("a, button")) return; markItemRead("request", r.id); });
    return withReadState(card, "request", r.id);
  }
  async function viewIncomingRequests() {
    if (!can("request:read")) return viewNotFound();
    const res = await guard(() => client.call("listJobRequests", wsId));
    if (!res) return viewOffline();
    const list = Array.isArray(res) ? res : [];
    const pending = list.filter((r) => r.status === "pending_review" && !isMine(r));
    const open = list.filter((r) => r.status !== "pending_review" && !isMine(r));
    const mine = list.filter((r) => isMine(r));
    const err = inlineErr("requests-err");
    const headingKids = [t("New leads")];
    const reqUnread = unreadCount("request", pending.concat(open));
    if (reqUnread) headingKids.push(h("span", { class: "badge", id: "requests-unread-badge" }, String(reqUnread)));
    else if (pending.length) headingKids.push(h("span", { class: "badge", id: "requests-badge" }, String(pending.length)));
    const ordered = pending.concat(open, mine);

    show(back(), syncBar(),
      h("h1", { id: "requests-heading" }, ...headingKids),
      err,
      h("section", { id: "incoming-requests" },
        ordered.length ? ordered.map((r) => requestCard(r, err))
          : h("p", { class: "empty", id: "requests-empty" }, t("No new leads right now."))),
      h("p", { class: "hh-moved-note small muted", id: "requests-settings-moved" }, t("Alert settings are in Settings. Review settings are in Reviews.")),
      h("div", { class: "hh-link-row" },
        window.HHOwner ? h("button", { type: "button", class: "link", id: "requests-to-settings", onclick: () => go("#/settings") }, t("Alert settings")) : null,
        h("button", { type: "button", class: "link", id: "requests-to-reviews", onclick: () => go("#/reviews") }, t("Review settings"))),
      bottomBar());
    if (incomingFocusId) {
      const card = document.querySelector('[data-request="' + incomingFocusId + '"]');
      incomingFocusId = null;
      if (card && card.scrollIntoView) card.scrollIntoView({ block: "start", behavior: "smooth" });
    }
  }


  // New-job alert email + chime settings (shown in Settings; same getCrewAlertPrefs / saveCrewAlertPrefs APIs as before).
  function alertSettingsCard() {
    const alertErr = inlineErr("alert-err");
    const enabled = h("input", { type: "checkbox", id: "alert-email-enabled", name: "emailAlerts" });
    const emailInput = h("input", { id: "alert-email", name: "alertEmail", type: "email", maxlength: 120, autocomplete: "email", placeholder: client.email() || "you@example.com" });
    const savedNote = h("p", { class: "small muted", id: "alert-saved", hidden: true }, t("Saved. Alerts include a lead summary only until you claim it. Text (SMS) alerts will unlock once carrier approval completes."));
    const saveAlerts = h("button", { type: "button", class: "primary", id: "alert-save" }, t("Save alerts"));
    const alertsCard = h("article", { class: "card", id: "crew-alerts" },
      h("h2", { id: "crew-alerts-title" }, t("New lead alerts")),
      h("label", { class: "toggle", for: "alert-email-enabled" }, enabled, h("span", {}, t("Email me when a new lead comes in"))),
      h("label", { for: "alert-email" }, t("Alert email")),
      emailInput,
      h("div", { class: "actions alert-actions" }, saveAlerts),
      h("div", { class: "chime-row", id: "alert-chime-row" },
        h("button", { type: "button", id: "alert-chime-toggle", "aria-pressed": isChimeOn() ? "true" : "false", onclick: onChimeToggle }, chimeToggleLabel()),
        h("button", { type: "button", id: "alert-chime-test", onclick: () => playAlertChime(true) }, t("Test chime"))),
      savedNote,
      alertErr);
    const loadPrefs = () => client.call("getCrewAlertPrefs", wsId).then((prefs) => {
      const p = prefs || {};
      enabled.checked = !!p.emailAlertsEnabled;
      const em = (p.alertEmail || "").trim();
      emailInput.value = em || client.email() || "";
    }).catch((e) => { alertErr.textContent = (e && e.message) || t("Couldn’t load alert settings."); });
    saveAlerts.addEventListener("click", async () => {
      alertErr.textContent = "";
      savedNote.hidden = true;
      if (saveAlerts.disabled) return;
      const em = (emailInput.value || "").trim() || client.email() || "";
      if (enabled.checked && !em) { alertErr.textContent = t("Add an email address to turn on alerts."); return; }
      busy(saveAlerts, true, t("Saving…"));
      try {
        const saved = await client.call("saveCrewAlertPrefs", wsId, !!enabled.checked, em, []);
        if (saved && saved.alertEmail) emailInput.value = saved.alertEmail;
        enabled.checked = !!(saved && saved.emailAlertsEnabled);
        savedNote.hidden = false;
      } catch (e) {
        alertErr.textContent = (e && e.message) || t("Couldn’t save alert settings.");
      }
      busy(saveAlerts, false, t("Save alerts"));
    });
    loadPrefs();
    return alertsCard;
  }
  // Verified Crew Reviews screen (#/reviews): HandHop rating + website embed. Reviews stay on HandHop (Dec 6 2026).
  function reviewSettingsCard() {
    const reviewsErr = inlineErr("review-settings-err");
    const embedSnippet = h("textarea", { id: "website-embed-snippet", readonly: true, rows: 3, "aria-label": t("Website embed snippet") });
    const embedCopy = h("button", { type: "button", id: "website-embed-copy" }, t("Copy embed"));
    const embedCopied = h("p", { class: "small muted", id: "website-embed-copied", hidden: true }, "Copied.");
    function websiteEmbedLine(count, avg) {
      const n = parseInt(count, 10) || 0;
      const a = Number(avg);
      const label = (n >= 1 && isFinite(a))
        ? t(n === 1 ? "Rated {avg} out of 5 on HandHop by KLC ({n} review)" : "Rated {avg} out of 5 on HandHop by KLC ({n} reviews)", { avg: (Math.round(a * 10) / 10), n: n })
        : t("Verified local crew on HandHop by KLC");
      return '<a href="https://handhop.klcautomation.net">' + label + "</a>";
    }
    function paintReviewSettings(row) {
      const p = row || {};
      embedSnippet.value = websiteEmbedLine(p.reviewCount != null ? p.reviewCount : p.review_count, p.reviewAvg != null ? p.reviewAvg : p.review_avg);
    }
    function copyText(text) {
      const value = String(text || "");
      if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(value);
      return new Promise((resolve, reject) => {
        try {
          const ta = document.createElement("textarea");
          ta.value = value; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.left = "-9999px";
          document.body.appendChild(ta); ta.select();
          const ok = document.execCommand("copy"); ta.remove();
          if (ok) resolve(); else reject(new Error("copy failed"));
        } catch (err) { reject(err); }
      });
    }
    paintReviewSettings({ reviewCount: 0, reviewAvg: null });
    const reviewsCard = h("article", { class: "card", id: "crew-reviews" },
      h("h2", { id: "crew-reviews-title" }, t("Verified Crew Reviews")),
      h("p", { class: "muted" }, t("Homeowners review you here on HandHop after a finished job. Those reviews stay on HandHop.")),
      reviewsErr,
      h("h3", { id: "website-embed-title" }, t("Website embed")),
      h("p", { class: "muted" }, t("Add this line to your website. It links to HandHop and shows your live HandHop rating once you have at least one review.")),
      embedSnippet,
      h("div", { class: "actions" }, embedCopy),
      embedCopied);
    const loadReviewSettings = () => client.call("getCrewReviewSettings", wsId).then((row) => {
      paintReviewSettings(row);
    }).catch((e) => { reviewsErr.textContent = (e && e.message) || t("Couldn’t load review settings."); });
    embedCopy.addEventListener("click", () => {
      embedCopied.hidden = true;
      copyText(embedSnippet.value || "").then(() => { embedCopied.hidden = false; embedCopied.textContent = "Copied."; })
        .catch(() => { embedCopied.hidden = false; embedCopied.textContent = t("Copy wasn’t available. Select the snippet and copy it yourself."); });
    });
    loadReviewSettings();
    return reviewsCard;
  }
  async function viewReviews() {
    const ok = can("request:read");
    show(back(), syncBar(), h("h1", { id: "reviews-title" }, t("Reviews")),
      h("p", { class: "muted", id: "reviews-intro" }, t("Verified Crew Reviews come only from finished HandHop jobs, and they stay here on HandHop.")),
      ok ? reviewSettingsCard() : h("p", { class: "empty" }, t("Ask your workspace owner to set up reviews.")),
      bottomBar());
  }
  // ---------- in-app incoming job-request alerts (free, no email/SMS key) ----------
  const CHIME_KEY = "hh-alert-chime";
  let incomingPollTimer = 0;
  let incomingPollBusy = false;
  let incomingSeen = new Set();
  let incomingSeenWs = null;
  let incomingFocusId = null;
  let incomingAudio = null;

  function isUnclaimedIncoming(r) {
    return !!(r && !r.claimedByWorkspaceId && (r.status === "pending_review" || r.status === "approved"));
  }
  function seenStorageKey(id) { return "hh-seen-requests:" + (id || ""); }
  function seenReadyKey(id) { return "hh-seen-requests-ready:" + (id || ""); }
  function loadIncomingSeen(id) {
    incomingSeen = new Set();
    incomingSeenWs = id || null;
    try {
      const raw = sessionStorage.getItem(seenStorageKey(id));
      if (raw) JSON.parse(raw).forEach((x) => incomingSeen.add(String(x)));
    } catch (e) { incomingSeen = new Set(); }
  }
  function saveIncomingSeen() {
    if (!incomingSeenWs) return;
    try { sessionStorage.setItem(seenStorageKey(incomingSeenWs), JSON.stringify([...incomingSeen])); } catch (e) {}
  }
  function markSeenReady() {
    if (!incomingSeenWs) return;
    try { sessionStorage.setItem(seenReadyKey(incomingSeenWs), "1"); } catch (e) {}
  }
  function isSeenReady() {
    try { return sessionStorage.getItem(seenReadyKey(incomingSeenWs)) === "1"; } catch (e) { return false; }
  }
  function isChimeOn() {
    try { return localStorage.getItem(CHIME_KEY) !== "off"; } catch (e) { return true; }
  }
  function setChimeOn(on) {
    try { localStorage.setItem(CHIME_KEY, on ? "on" : "off"); } catch (e) {}
  }
  function chimeToggleLabel() { return isChimeOn() ? t("Alert chime: On") : t("Alert chime: Off"); }
  function onChimeToggle() {
    setChimeOn(!isChimeOn());
    const btn = document.getElementById("alert-chime-toggle");
    if (btn) {
      btn.textContent = chimeToggleLabel();
      btn.setAttribute("aria-pressed", isChimeOn() ? "true" : "false");
    }
    const bannerBtn = document.getElementById("incoming-alert-chime");
    if (bannerBtn) bannerBtn.textContent = chimeToggleLabel();
  }
  function playAlertChime(force) {
    if (!force && !isChimeOn()) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!incomingAudio) incomingAudio = new Ctx();
      const ctx = incomingAudio;
      if (ctx.state === "suspended") ctx.resume();
      const tone = (freq, start, dur) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "sine";
        o.frequency.setValueAtTime(freq, start);
        g.gain.setValueAtTime(0.0001, start);
        g.gain.exponentialRampToValueAtTime(0.07, start + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        o.connect(g);
        g.connect(ctx.destination);
        o.start(start);
        o.stop(start + dur + 0.02);
      };
      const now = ctx.currentTime;
      tone(660, now, 0.16);
      tone(880, now + 0.14, 0.2);
    } catch (e) { /* autoplay or Web Audio unavailable */ }
  }
  function ensureIncomingBanner() {
    let el = document.getElementById("incoming-alert");
    if (el) return el;
    el = h("div", { id: "incoming-alert", class: "incoming-alert", hidden: true, role: "status", "aria-live": "polite" },
      h("p", { class: "incoming-alert-text", id: "incoming-alert-text" }),
      h("div", { class: "incoming-alert-actions" },
        h("button", { type: "button", class: "primary", id: "incoming-alert-view" }, t("View & claim")),
        h("button", { type: "button", id: "incoming-alert-chime", onclick: onChimeToggle }, chimeToggleLabel()),
        h("button", { type: "button", class: "incoming-alert-dismiss", id: "incoming-alert-dismiss", "aria-label": t("Dismiss") }, "×")));
    document.body.appendChild(el);
    el.querySelector("#incoming-alert-view").addEventListener("click", () => {
      const id = el.dataset.requestId || "";
      hideIncomingBanner();
      if (id) incomingFocusId = id;
      go("#/requests");
    });
    el.querySelector("#incoming-alert-dismiss").addEventListener("click", hideIncomingBanner);
    return el;
  }
  function hideIncomingBanner() {
    const el = document.getElementById("incoming-alert");
    if (el) { el.hidden = true; el.removeAttribute("data-request-id"); }
  }
  function showIncomingBanner(r) {
    const el = ensureIncomingBanner();
    const title = (r && (r.title || r.category)) || t("Job request");
    const place = (r && r.townOrZip) || "";
    const line = t("New lead nearby: {title}{place}. First crew to claim it gets it.", { title: title, place: place ? " · " + place : "" });
    const text = document.getElementById("incoming-alert-text");
    if (text) text.textContent = line;
    const chimeBtn = document.getElementById("incoming-alert-chime");
    if (chimeBtn) {
      chimeBtn.textContent = chimeToggleLabel();
      chimeBtn.setAttribute("aria-pressed", isChimeOn() ? "true" : "false");
    }
    el.dataset.requestId = r && r.id ? String(r.id) : "";
    el.hidden = false;
  }
  async function pollIncomingRequests() {
    if (incomingPollBusy) return;
    if (!me || !wsId || !client.token || !client.online) return;
    if (!can("request:read")) return;
    if (document.visibilityState && document.visibilityState !== "visible") return;
    incomingPollBusy = true;
    try {
      if (incomingSeenWs !== wsId) loadIncomingSeen(wsId);
      const res = await client.call("listJobRequests", wsId);
      const list = Array.isArray(res) ? res : [];
      const open = list.filter(isUnclaimedIncoming);
      const ready = isSeenReady();
      const fresh = [];
      open.forEach((r) => {
        const id = String(r.id || "");
        if (!id) return;
        if (!incomingSeen.has(id)) {
          if (ready) fresh.push(r);
          incomingSeen.add(id);
        }
      });
      markSeenReady();
      saveIncomingSeen();
      if (fresh.length) {
        const newest = fresh.slice().sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))[0];
        showIncomingBanner(newest);
        playAlertChime(false);
      }
    } catch (e) {
      /* stay quiet, never interrupt the crew app */
    } finally {
      incomingPollBusy = false;
    }
  }
  function stopIncomingAlerts() {
    if (incomingPollTimer) { clearInterval(incomingPollTimer); incomingPollTimer = 0; }
    incomingPollBusy = false;
    hideIncomingBanner();
  }
  function startIncomingAlerts() {
    if (!me || !wsId || !can("request:read")) { stopIncomingAlerts(); return; }
    if (incomingSeenWs !== wsId) loadIncomingSeen(wsId);
    ensureIncomingBanner();
    if (!incomingPollTimer) incomingPollTimer = setInterval(pollIncomingRequests, 25000);
    pollIncomingRequests();
  }

  // Phase 1 add-on surface (js/phase1.js). Same client, session, helpers and rules as the screens above.
  window.HHAppAPI = { server, client, h, go, route: () => route(), toast, show, back, busy, inlineErr, shrink, settle, expectedVersion, t,
    statusLabel, wsId: () => wsId, ws: () => ws, me: () => me, can: (a, j) => can(a, j),
    // Phase 2 add-on surface (js/phase2.js)
    syncBar, bottomBar, viewSwitch, nameOf, fmtTime, guard, viewOffline, chip, svgIcon,
    // p13: Settings screen (js/owner.js) shows the new-job alert card that used to sit inside #/requests.
    alertSettingsCard: () => alertSettingsCard(), signOut: () => signOut(),
    // Mode switcher (js/owner.js): only workspaces this login is a member of; the server re-checks membership on every call.
    switchWs: (id) => { if (!me || !me.memberships.some((m) => m.workspaceId === id)) return; kv.set("hh-ws:" + me.id, id); ws = null; go("#/"); } };


  const PENDING_SIGNUP_KEY = "hh-pending-signup";
  const TERMS_VERSION_FALLBACK = "2026-12-01";
  function readPendingSignup() {
    try { return JSON.parse(kv.get(PENDING_SIGNUP_KEY) || "null"); } catch (e) { return null; }
  }
  function clearPendingSignup() { try { kv.set(PENDING_SIGNUP_KEY, ""); } catch (e) {} }
  function asList(v) { return Array.isArray(v) ? v : []; }
  async function viewCreateWorkspace() {
    show(h("h1", { id: "create-ws-title" }, t("Create your workspace")), h("p", {}, "One moment\u2026"));
    let services = [], towns = [], termsVersion = TERMS_VERSION_FALLBACK, meta = {}, pending = readPendingSignup();
    try {
      const opts = await client.call("signupOptions");
      services = asList(opts && opts.services);
      towns = asList(opts && opts.towns);
      const tv = await client.call("currentTermsVersion");
      if (tv) termsVersion = String(tv);
      meta = await client.call("authUser") || {};
    } catch (e) {}
    const um = (meta && (meta.user_metadata || meta.raw_user_meta_data)) || {};
    const crew0 = String((pending && pending.crew) || um.crew || "").slice(0, 80);
    const svc0 = asList((pending && pending.services) || um.services);
    const town0 = asList((pending && pending.towns) || um.towns);
    const agreed = !!(pending && pending.terms) || um.terms === true;
    const err = h("p", { class: "error", id: "create-ws-err", hidden: true });
    const btn = h("button", { class: "primary block", type: "submit", id: "create-ws-save" }, t("Save and continue"));
    function boxes(name, items, picked) {
      return h("div", { class: "checks", id: "create-ws-" + name }, items.map((item) =>
        h("label", {}, h("input", { type: "checkbox", name: name, value: item, checked: picked.indexOf(item) >= 0 }), " " + item)));
    }
    const form = h("form", { id: "create-ws-form" },
      h("label", { for: "create-ws-crew" }, t("Crew or business name")),
      h("input", { id: "create-ws-crew", name: "crew", type: "text", required: true, maxlength: "80", value: crew0, autocomplete: "organization" }),
      h("p", {}, t("Services you offer")),
      boxes("service", services, svc0),
      h("p", {}, t("Towns you serve")),
      boxes("town", towns, town0),
      h("label", { class: "consent-card", for: "create-ws-terms" },
        h("input", { id: "create-ws-terms", name: "terms", type: "checkbox", required: true, checked: agreed }),
        h("span", {}, "I agree to the ",
          h("a", { href: "https://handhop.klcautomation.net/terms/", target: "_blank", rel: "noopener" }, "Terms of Service"),
          " and ",
          h("a", { href: "https://handhop.klcautomation.net/privacy/", target: "_blank", rel: "noopener" }, "Privacy Policy"),
          ". I am 18 or older and an independent business, not an employee of KLC Automation LLC.")),
      err,
      btn
    );
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      err.hidden = true; err.textContent = "";
      const crew = (form.crew.value || "").trim();
      const pickedSvc = Array.prototype.map.call(form.querySelectorAll('input[name="service"]:checked'), (el) => el.value);
      const pickedTown = Array.prototype.map.call(form.querySelectorAll('input[name="town"]:checked'), (el) => el.value);
      if (!crew) { err.hidden = false; err.textContent = "Enter a crew or business name."; return; }
      if (!pickedSvc.length) { err.hidden = false; err.textContent = "Pick at least one service."; return; }
      if (!pickedTown.length) { err.hidden = false; err.textContent = "Pick at least one town."; return; }
      if (!form.terms.checked) { err.hidden = false; err.textContent = "Please check the box to agree to the Terms of Service and Privacy Policy."; return; }
      btn.disabled = true; btn.textContent = "Saving\u2026";
      try {
        await client.call("registerContractor", crew, pickedSvc, pickedTown, true, termsVersion);
        clearPendingSignup();
        me = await client.me();
        ws = null; wsId = null;
        return route();
      } catch (ex) {
        btn.disabled = false; btn.textContent = t("Save and continue");
        if (ex && ex.code === "exists") {
          me = await client.me().catch(() => me);
          ws = null;
          if (me && me.memberships && me.memberships.length) return route();
        }
        err.hidden = false;
        err.textContent = (ex && ex.message) || "Couldn't set up your workspace. Try again.";
      }
    });
    show(
      h("h1", { id: "create-ws-title" }, t("Create your workspace")),
      h("p", {}, "If a crew owner is adding you to their workspace, you can wait and sign out. If this is your crew, fill this in to continue."),
      form,
      h("p", {}, h("button", { class: "link", type: "button", onclick: () => signOut() }, t("Sign out")))
    );
  }

  // ---------- router ----------
  async function route() {
    try {
      if (window.HHMap) window.HHMap.destroy();
      document.body.classList.remove("hh-wide");
      lastRouteDay = today();
      const link = bootLink || takeLink(); bootLink = null; if (link) return await handleLink(link);
      if (!me) me = await client.me().catch((e) => { if (e && e.code === "network") return null; throw e; });
      if (!me) { stopIncomingAlerts(); return viewLogin(client.needsSignIn ? t("Please sign in again.") : ""); }
      if (me.mustSetPassword) return viewSetPassword("required");
      if (!me.memberships.length) return await viewCreateWorkspace();
      const saved = kv.get("hh-ws:" + me.id);
      const pick = me.memberships.find((m) => m.workspaceId === saved) || me.memberships[0];
      if (!ws || ws.id !== pick.workspaceId) { wsId = pick.workspaceId; ws = await client.call("workspace", wsId); }
      ensureReads();
      let parts;
      try { parts = (location.hash.replace(/^#\/?/, "") || "").split("/").map((p) => decodeURIComponent(p)); }
      catch (e) { return viewNotFound(); } // bad %-encoding in a link
      const [r, a, b] = parts;
      if (r === "login") { try { history.replaceState(null, "", location.pathname + location.search + "#/"); } catch (e) {} return await viewDashboard(); }
      if (r === "ws") return viewWorkspaces();
      if (!workspaceAccessAllowed(ws, pick)) return viewPaywall(ws);
      startIncomingAlerts();
      if (!r) return await viewDashboard();
      if (r === "job" && a) return await viewJob(a, b === "accept");
      if (r === "new") return viewNew();
      if (r === "near") return await viewNear();
      if (r === "list") return await viewList();
      if (r === "my-jobs") return await viewMyJobs();
      if (r === "map") return await viewMap();
      if (r === "expense") return viewExpense();
      if (r === "money") return await viewMoney(a, b === "week");
      if (r === "payments") return await viewPayments();
      if (r === "alerts") return await viewAlerts();
      if (r === "attention") return viewAttention();
      if (r === "leads") return await viewLeads();
      if (r === "admin") return await viewAdmin();
      if (r === "open-slot") return await viewOpenSlots();
      if (r === "requests") return await viewIncomingRequests();
      if (r === "reviews") return await viewReviews();
      if (r === "crews") return await viewCrews();
      if (r === "more") return await viewMore();
      if (r === "rates") return viewRates();
      if (r === "snap-spot" && window.HHSnapSpot) return await window.HHSnapSpot.view();
      if (r === "safe-job" && window.HHSafeJob) return await window.HHSafeJob.view();
      if (r === "bookings" && window.HHPhase1 && can("lead:decide")) return await window.HHPhase1.viewBookings();
      if (window.HHPhase2) {
        if (r === "calendar") return await window.HHPhase2.viewCalendar();
        if (r === "contacts") return await window.HHPhase2.viewContacts();
        if (r === "payouts" && can("money:all")) return await window.HHPhase2.viewPayouts();
        if (r === "messages" && can("lead:decide")) return await window.HHPhase2.viewMessages();
      }
      if (window.HHPhase3 && can("lead:decide")) {
        if (r === "sell") return await window.HHPhase3.viewSell(a);
        if (r === "referrals") return await window.HHPhase3.viewReferrals();
      }
      if (window.HHOwner) {
        if (r === "settings") return await window.HHOwner.viewSettings();
        if (r === "booking-setup" && window.HHBookingSetup) return await window.HHBookingSetup.view();
        if (r === "voice-quote" && window.HHVoiceQuote) return window.HHVoiceQuote.view();
        if (r === "owner") return await window.HHOwner.viewOwner();
      }
      return viewNotFound();
    } catch (e) {
      if (e && e.code === "unauthenticated") { me = null; return viewLogin(t("Please sign in again.")); }
      if (e && e.code === "network") return viewOffline();
      if (e && e.code === "payment_required") return viewPaywall(ws);
      if (e && e.code === "forbidden") return viewNotFound();
      show(h("h1", { id: "error-screen" }, t("Something went wrong")), h("p", {}, "Your saved changes are safe on this phone."), h("button", { class: "primary block", onclick: () => go("#/") }, "Go to today"));
    }
  }

  // sync + freshness: flush on start / back online / back to the app / every 30 s; re-route at local midnight (P8)
  async function syncNow() { client.online = navigator.onLine; if (client.online && client.token) { const before = client.outbox.length + client.failed.length; await client.flush().catch(() => {}); return before !== client.outbox.length + client.failed.length; } return false; }
  window.addEventListener("online", async () => { client.online = true; await syncNow(); route(); });
  window.addEventListener("offline", () => { client.online = false; route(); });
  window.addEventListener("hashchange", async () => { await route(); navHere(); });
  document.addEventListener("visibilitychange", async () => { if (document.visibilityState === "visible") { await syncNow(); pollIncomingRequests(); route(); } });
  window.addEventListener("focus", () => { pollIncomingRequests(); });
  setInterval(async () => { const changed = await syncNow(); if (changed || today() !== lastRouteDay) { if (!/^#\/map/.test(location.hash) && (!document.activeElement || !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))) route(); } }, 30000);
  // Self-applying updates (p17). A home-screen app can stay open in memory for days, so it must check for a new version by itself:
  // register with updateViaCache "none", ask for an update on open and every time the app comes back to the front, and reload
  // exactly once when a new service worker takes over (never on the very first install, and never twice within 30 seconds).
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    let settledOnWorker = !!navigator.serviceWorker.controller;   // false on a first install: its first controllerchange is just the new worker claiming this page
    let reloading = false, swReg = null;
    const RELOAD_KEY = "hh-sw-reload-at";
    const editing = () => { const a = document.activeElement; return !!(a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && (a.value || "").length > 0); };
    const reloadOnce = () => {
      if (reloading) return;
      let last = 0; try { last = Number(sessionStorage.getItem(RELOAD_KEY)) || 0; } catch (e) {}
      if (Date.now() - last < 30000) return;   // loop guard
      reloading = true;
      try { sessionStorage.setItem(RELOAD_KEY, String(Date.now())); } catch (e) {}
      location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!settledOnWorker) { settledOnWorker = true; return; }   // first install: the page is already current
      if (editing()) { const wait = () => { if (document.visibilityState === "hidden") { document.removeEventListener("visibilitychange", wait); reloadOnce(); } }; document.addEventListener("visibilitychange", wait); return; }   // do not wipe a half-typed form
      reloadOnce();
    });
    const checkForUpdate = () => { try { if (swReg) swReg.update().catch(() => {}); } catch (e) {} };
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((reg) => { swReg = reg; checkForUpdate(); }).catch(() => {});
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") checkForUpdate(); });
  }
  (async () => { if (B && B.ready) await B.ready; await syncNow(); await route(); if (!navMarked()) navStamp(0); else navDepthMem = navDepth(); })(); // the entry the app opened on is step 0

  if (window.HH_I18N && typeof window.HH_I18N.onChange === "function") {
    window.HH_I18N.onChange(function () { route(); });
  }
})();