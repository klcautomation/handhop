/* HandHop Back button (public pages).
   Goes back in history when the previous page was on this same site; otherwise
   follows the link to the page's parent (set in the link's href).
   Label follows the site's EN/ES setting (window.HH_I18N / hh_lang): "Back" / "Volver". */
(function () {
  "use strict";

  function storedLang() {
    try {
      var q = new URLSearchParams(window.location.search).get("lang");
      if (q === "es" || q === "en") return q;
    } catch (e) {}
    try {
      var s = window.localStorage.getItem("hh_lang");
      if (s === "es" || s === "en") return s;
    } catch (e) {}
    return null;
  }

  function currentLang() {
    try {
      if (window.HH_I18N && typeof window.HH_I18N.getLang === "function") {
        var l = window.HH_I18N.getLang();
        if (l === "es" || l === "en") return l;
      }
    } catch (e) {}
    return storedLang() || ((document.documentElement.lang || "").toLowerCase().indexOf("es") === 0 ? "es" : "en");
  }

  function paint() {
    var es = currentLang() === "es";
    document.querySelectorAll("[data-hh-back]").forEach(function (a) {
      var en = a.querySelector("[data-hh-back-en]");
      var esEl = a.querySelector("[data-hh-back-es]");
      if (en) en.hidden = es;
      if (esEl) esEl.hidden = !es;
      a.setAttribute("aria-label", es ? "Volver" : "Back");
    });
  }

  function cameFromThisSite() {
    var ref = document.referrer;
    if (!ref) return false;
    try {
      var u = new URL(ref);
      if (u.origin !== window.location.origin) return false;
      // Same page (for example a reload or a language switch) is not a useful "back".
      if (u.pathname === window.location.pathname && u.search === window.location.search) return false;
      return true;
    } catch (e) {
      return false;
    }
  }

  function onClick(e) {
    var a = e.currentTarget;
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (a.target && a.target !== "_self") return;
    if (cameFromThisSite() && window.history.length > 1) {
      e.preventDefault();
      window.history.back();
    }
    // Otherwise the link's href (the parent page) is used.
  }

  function init() {
    document.querySelectorAll("[data-hh-back]").forEach(function (a) {
      if (a.dataset.hhBackBound) return;
      a.dataset.hhBackBound = "1";
      a.addEventListener("click", onClick);
    });
    paint();
  }

  document.addEventListener("hh:langchange", paint);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
