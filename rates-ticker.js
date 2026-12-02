/* Kentuckiana typical job-rate ticker (homepage, Post a Job, Join, and Crew app). */
(function () {
  "use strict";
  var KEY = "hh-rates-ticker-dismissed";

  function dismissed() {
    try { return sessionStorage.getItem(KEY) === "1"; } catch (e) { return false; }
  }

  if (dismissed()) {
    document.documentElement.classList.add("hh-rates-ticker-dismissed");
  }

  function navBar() {
    return document.querySelector("nav.bar, .bar");
  }

  function navVisible(nav) {
    if (!nav || nav.hidden) return false;
    var cs = window.getComputedStyle(nav);
    if (cs.display === "none" || cs.visibility === "hidden") return false;
    var r = nav.getBoundingClientRect();
    return r.height > 0 && r.width > 0;
  }

  function boot() {
    var bar = document.getElementById("hh-rates-ticker");
    if (!bar) return;

    function setHeight() {
      if (!document.documentElement.classList.contains("hh-rates-ticker-on")) return;
      var h = Math.ceil(bar.getBoundingClientRect().height);
      document.documentElement.style.setProperty("--rates-ticker-h", h + "px");
      var nav = navBar();
      if (navVisible(nav)) {
        var nh = Math.ceil(nav.getBoundingClientRect().height);
        document.documentElement.style.setProperty("--app-bar-h", nh + "px");
        document.documentElement.classList.add("hh-rates-ticker-above-bar");
      } else {
        document.documentElement.style.removeProperty("--app-bar-h");
        document.documentElement.classList.remove("hh-rates-ticker-above-bar");
      }
    }

    function show() {
      document.documentElement.classList.remove("hh-rates-ticker-dismissed");
      document.documentElement.classList.add("hh-rates-ticker-on");
      setHeight();
    }

    function hide() {
      try { sessionStorage.setItem(KEY, "1"); } catch (e) {}
      document.documentElement.classList.remove("hh-rates-ticker-on");
      document.documentElement.classList.remove("hh-rates-ticker-above-bar");
      document.documentElement.classList.add("hh-rates-ticker-dismissed");
      document.documentElement.style.removeProperty("--rates-ticker-h");
      document.documentElement.style.removeProperty("--app-bar-h");
      bar.hidden = true;
    }

    if (dismissed()) {
      hide();
      return;
    }

    show();
    window.addEventListener("resize", setHeight);
    window.addEventListener("hashchange", setHeight);
    if (window.ResizeObserver) {
      try { new ResizeObserver(setHeight).observe(bar); } catch (e) {}
    }
    if (window.MutationObserver) {
      try {
        new MutationObserver(setHeight).observe(document.body, { childList: true, subtree: true });
      } catch (e) {}
    }

    var btn = bar.querySelector(".hh-rates-ticker-dismiss");
    if (btn) btn.addEventListener("click", hide);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
