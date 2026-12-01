/* Customer-side Kentuckiana typical job-rate ticker (homepage + Post a Job only). */
(function () {
  "use strict";
  var KEY = "hh-rates-ticker-dismissed";
  var bar = document.getElementById("hh-rates-ticker");
  if (!bar) return;

  function dismissed() {
    try { return sessionStorage.getItem(KEY) === "1"; } catch (e) { return false; }
  }

  function setHeight() {
    if (!document.documentElement.classList.contains("hh-rates-ticker-on")) return;
    var h = Math.ceil(bar.getBoundingClientRect().height);
    document.documentElement.style.setProperty("--rates-ticker-h", h + "px");
  }

  function show() {
    document.documentElement.classList.remove("hh-rates-ticker-dismissed");
    document.documentElement.classList.add("hh-rates-ticker-on");
    setHeight();
  }

  function hide() {
    try { sessionStorage.setItem(KEY, "1"); } catch (e) {}
    document.documentElement.classList.remove("hh-rates-ticker-on");
    document.documentElement.classList.add("hh-rates-ticker-dismissed");
    document.documentElement.style.removeProperty("--rates-ticker-h");
    bar.hidden = true;
  }

  if (dismissed()) {
    hide();
    return;
  }

  show();
  window.addEventListener("resize", setHeight);
  if (window.ResizeObserver) {
    try { new ResizeObserver(setHeight).observe(bar); } catch (e) {}
  }

  var btn = bar.querySelector(".hh-rates-ticker-dismiss");
  if (btn) btn.addEventListener("click", hide);
})();
