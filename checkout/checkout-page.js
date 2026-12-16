/* On-site checkout page (/checkout/contractor/ and /checkout/founding/). Same card form as the crew app:
   Stripe Embedded Checkout mounted on this page. Uses the crew app's saved sign-in on this same site (hh-session),
   keeps it fresh exactly like the app does, and never sends anyone to a stripe.com page. */
(function () {
  "use strict";
  var CFG = window.HH_CONFIG || {};
  var holder = document.getElementById("checkout-holder");
  var toggle = document.getElementById("checkout-lang");
  var qs = new URLSearchParams(location.search);
  var sid = qs.get("session_id") || "";
  var wsParam = qs.get("ws") || "";
  var C = window.HHCheckout;
  if (!holder || !C) return;
  var L = C.L;
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (k) { e.appendChild(typeof k === "string" ? document.createTextNode(k) : k); });
    return e;
  }
  function getLang() { try { return localStorage.getItem("hh_lang") === "es" ? "es" : "en"; } catch (e) { return "en"; } }
  function paintStatic() {
    var es = getLang() === "es";
    document.documentElement.lang = es ? "es" : "en";
    var h = document.getElementById("page-title"); if (h) h.textContent = L("Choose your HandHop plan");
    var skip = document.querySelector("#app-link a"); if (skip) skip.textContent = L("Skip for now and open the crew app");
    if (toggle) Array.prototype.forEach.call(toggle.querySelectorAll("[data-hh-lang]"), function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-hh-lang") === (es ? "es" : "en") ? "true" : "false"); });
  }
  function signedOut() {
    holder.replaceChildren(
      el("p", { class: "lead", id: "checkout-signed-out" }, [L("Sign in to the crew app, then pick your plan here. No card is needed to sign up.")]),
      el("p", { class: "actions" }, [
        el("a", { class: "btn btn-primary", id: "checkout-signin", href: "/app/#/plan" }, [L("Sign in to pay")]),
        " ",
        el("a", { class: "btn btn-quiet", id: "checkout-join", href: "/join/?next=contractor" }, [L("Create your login")])
      ]));
  }
  var server = null, token = null, me = null;
  function render() {
    paintStatic();
    var raw = null; try { raw = localStorage.getItem("hh-session"); } catch (e) {}
    if (!raw || !window.HHSupabase || !CFG.supabaseUrl || !CFG.supabaseAnonKey) return signedOut();
    if (!server) {
      server = new window.HHSupabase.SupabaseServer({ url: CFG.supabaseUrl, anonKey: CFG.supabaseAnonKey });
      token = raw;
      // Same rule as the crew app: keep the newest session so the app stays signed in after a refresh here.
      server.onTokenChange = function (old, nt) { if (old === token) { token = nt; try { localStorage.setItem("hh-session", nt); } catch (e) {} } };
    }
    var ready = me ? Promise.resolve(me) : server.me(token).then(function (m) { me = m; return m; });
    ready.then(function (m) {
      var list = (m && m.memberships) || [];
      if (!list.length) return signedOut();
      var saved = null; try { saved = localStorage.getItem("hh-ws:" + m.id); } catch (e) {}
      var pick = list.find(function (x) { return x.workspaceId === wsParam; }) || list.find(function (x) { return x.workspaceId === saved; }) || list[0];
      C.mount(holder, {
        apiBase: CFG.supabaseUrl, anonKey: CFG.supabaseAnonKey,
        accessToken: function () { return server._session(token).then(function (s) { return s.a; }); },
        workspaceId: pick.workspaceId, workspaceName: pick.workspaceName, returnTo: "site", showTitle: false,
        sessionId: sid || null,
        onHome: function () { location.href = "/app/"; }, homeLabel: L("Open the crew app")
      });
      if (sid) try { history.replaceState(null, "", location.pathname); } catch (e) {}
      sid = "";
    }).catch(function () { signedOut(); });
  }
  if (toggle) toggle.addEventListener("click", function (e) {
    var b = e.target && e.target.closest && e.target.closest("[data-hh-lang]");
    if (!b) return;
    try { localStorage.setItem("hh_lang", b.getAttribute("data-hh-lang")); } catch (x) {}
    render();
  });
  render();
})();
