/* HandHop job portal (/j/#token).
 * The token is read ONLY from location.hash, so it never travels in a request line or Referer.
 * Shows only: first name, service, arrival window (never live location), status, estimate, before/after photos
 * (10-minute signed links), a Stripe pay button, and a review button on every completed job with no rating gate.
 * Never shows address, phone, or email. Reads the public Supabase URL and publishable key from /app/config.js.
 */
(function () {
  "use strict";

  var HC = window.HH_CONFIG || {};
  var SB_URL = /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(String(HC.supabaseUrl || "").replace(/\/+$/, "")) ? String(HC.supabaseUrl).replace(/\/+$/, "") : "";
  var SB_KEY = String(HC.supabaseAnonKey || "");
  var PHOTO_FN = SB_URL ? SB_URL + "/functions/v1/hh-portal-photos" : "";

  var T = {
    en: { loading: "Loading your job…", invalidTitle: "This link is not active", invalidBody: "It may have expired or been turned off. Please contact your crew for a fresh link.",
      hello: function (n) { return n ? "Hi " + n + ", here is your job" : "Here is your job"; }, arrivalTitle: "Arrival window", arrivalNote: "The crew sends updates by status. Live location is never shared.",
      estimateTitle: "Estimate", estimateLabel: function (c) { return "Final price set by " + c + "."; }, photosTitle: "Before and after",
      photosNote: "Photo links expire after a few minutes. Refresh to view again.", photosCount: function (b, a) { return b + " before, " + a + " after"; },
      pay: "Pay securely", review: "Leave a review",
      payNote: function (c) { return "Payment goes directly to " + c + " through Stripe. HandHop never holds your money. Questions about charges or refunds go to " + c + "."; },
      tbd: "Your crew will confirm the time.", noEstimate: "Price by quote", before: "Before", after: "After",
      steps: { requested: "Requested", scheduled: "Scheduled", on_the_way: "Crew on the way", in_progress: "Work in progress", completed: "Completed", cancelled: "Cancelled" },
      footer: function (c) { return "Services provided by " + c + ". Booking software by HandHop, a product of KLC Automation LLC."; }, privacy: "Privacy", terms: "Terms", crew: "your crew" },
    es: { loading: "Cargando su trabajo…", invalidTitle: "Este enlace no está activo", invalidBody: "Puede haber vencido o estar desactivado. Pida otro enlace a su cuadrilla.",
      hello: function (n) { return n ? "Hola " + n + ", este es su trabajo" : "Este es su trabajo"; }, arrivalTitle: "Ventana de llegada", arrivalNote: "La cuadrilla envía novedades por estado. Nunca se comparte la ubicación en vivo.",
      estimateTitle: "Estimado", estimateLabel: function (c) { return "El precio final lo fija " + c + "."; }, photosTitle: "Antes y después",
      photosNote: "Los enlaces de fotos vencen en unos minutos. Actualice para verlas de nuevo.", photosCount: function (b, a) { return b + " antes, " + a + " después"; },
      pay: "Pagar de forma segura", review: "Dejar una reseña",
      payNote: function (c) { return "El pago va directamente a " + c + " por medio de Stripe. HandHop nunca guarda su dinero. Preguntas sobre cargos o reembolsos van a " + c + "."; },
      tbd: "Su cuadrilla confirmará la hora.", noEstimate: "Precio por cotización", before: "Antes", after: "Después",
      steps: { requested: "Solicitado", scheduled: "Programado", on_the_way: "Cuadrilla en camino", in_progress: "Trabajo en curso", completed: "Terminado", cancelled: "Cancelado" },
      footer: function (c) { return "Servicios prestados por " + c + ". Software de reservas por HandHop, un producto de KLC Automation LLC."; }, privacy: "Privacidad", terms: "Términos", crew: "su cuadrilla" }
  };
  // English controls if the two versions differ.

  var ORDER = ["requested", "scheduled", "on_the_way", "in_progress", "completed"];
  var STRIPE_RE = /^https:\/\/(buy|checkout|invoice)\.stripe\.com\/[A-Za-z0-9\/_#?=&.%-]+$/;
  var state = { lang: (navigator.language || "en").slice(0, 2) === "es" ? "es" : "en", data: null, token: "", photosFor: "", neighbor: "", neighborFor: "" };
  var NEIGHBOR_RE = /^https:\/\/handhop\.klcautomation\.net\/book\/\?c=[a-z0-9-]{3,40}&ref=[A-Za-z0-9_-]{24,64}$/;
  var $ = function (id) { return document.getElementById(id); };
  function t(k) { return T[state.lang][k]; }
  function money(c) { return "$" + (c / 100).toLocaleString("en-US", { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 }); }

  function tokenFromHash() {
    var h = (location.hash || "").replace(/^#/, "");
    return /^[A-Za-z0-9_-]{32,128}$/.test(h) ? h : "";
  }
  function safeHttps(u) {
    try { var x = new URL(String(u)); return x.protocol === "https:" ? x.href : ""; } catch (e) { return ""; }
  }
  function safeStripe(u) { u = String(u || ""); return u.length <= 430 && STRIPE_RE.test(u) ? u : ""; }
  function safeSigned(u) { u = String(u || ""); return SB_URL && u.indexOf(SB_URL + "/storage/v1/object/sign/") === 0 ? u : ""; }

  function fmtWindow(a) {
    var loc = state.lang === "es" ? "es-US" : "en-US", tz = "America/Kentucky/Louisville";
    try {
      if (a && a.start && a.end) {
        var s = new Date(a.start), e = new Date(a.end);
        return s.toLocaleDateString(loc, { weekday: "long", month: "long", day: "numeric", timeZone: tz }) + ", " +
          s.toLocaleTimeString(loc, { hour: "numeric", minute: "2-digit", timeZone: tz }) + " to " +
          e.toLocaleTimeString(loc, { hour: "numeric", minute: "2-digit", timeZone: tz });
      }
      if (state.data && state.data.job_date) {
        var d = new Date(state.data.job_date + "T12:00:00Z").toLocaleDateString(loc, { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
        return d + (a && a.scheduled_time ? " · " + a.scheduled_time : "");
      }
    } catch (err) {}
    return t("tbd");
  }

  function renderChrome() {
    document.documentElement.lang = state.lang;
    document.querySelectorAll("[data-lang]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.lang === state.lang)); });
    $("loadingText").textContent = t("loading");
    $("invalidTitle").textContent = t("invalidTitle"); $("invalidBody").textContent = t("invalidBody");
    $("privacyLink").textContent = t("privacy"); $("termsLink").textContent = t("terms");
  }

  function render() {
    renderChrome();
    var d = state.data;
    if (!d) return;
    var c = d.contractor_name || t("crew");
    $("contractorName").textContent = d.contractor_name || "";
    $("footerLine").textContent = t("footer")(c);
    $("hello").textContent = t("hello")(d.first_name || "");
    $("serviceLine").textContent = d.service || "";
    var tl = $("timeline"); tl.textContent = "";
    var steps = d.status === "cancelled" ? ["requested", "cancelled"] : ORDER, idx = steps.indexOf(d.status);
    steps.forEach(function (s, i) {
      var li = document.createElement("li"); li.textContent = t("steps")[s];
      if (i < idx) li.className = "done"; else if (i === idx) { li.className = d.status === "completed" ? "done current" : "current"; li.setAttribute("aria-current", "step"); }
      tl.appendChild(li);
    });
    var note = String(d.status_note || "").slice(0, 140);
    $("statusNote").hidden = !note; $("statusNote").textContent = note;
    $("arrivalTitle").textContent = t("arrivalTitle"); $("arrivalNote").textContent = t("arrivalNote");
    $("arrivalText").textContent = fmtWindow(d.arrival_window);
    $("estimateTitle").textContent = t("estimateTitle");
    var est = typeof d.estimate_cents === "number" && d.estimate_cents > 0 ? d.estimate_cents : null;
    $("estimateAmt").textContent = est != null ? money(est) : t("noEstimate");
    $("estimateLabel").textContent = t("estimateLabel")(c);

    var pc = d.photo_counts || {}, nb = +pc.before || 0, na = +pc.after || 0;
    $("photosCard").hidden = !(nb + na);
    $("photosTitle").textContent = t("photosTitle");
    $("photosNote").textContent = $("photoThumbs").childElementCount ? t("photosNote") : t("photosCount")(nb, na);
    $("photoThumbs").querySelectorAll("img").forEach(function (im) { im.alt = im.dataset.kind === "after" ? t("after") : t("before"); });

    var pay = safeStripe(d.pay_url);
    var review = d.status === "completed" ? safeHttps(d.review_url) : "";
    $("payBtn").hidden = !pay; if (pay) { $("payBtn").href = pay; $("payBtn").textContent = t("pay"); } else $("payBtn").removeAttribute("href");
    $("reviewBtn").hidden = !review; if (review) { $("reviewBtn").href = review; $("reviewBtn").textContent = t("review"); } else $("reviewBtn").removeAttribute("href");
    $("payNote").hidden = !pay; $("payNote").textContent = t("payNote")(c);
    $("actionsCard").hidden = !(pay || review);
    var nb = d.status === "completed" && NEIGHBOR_RE.test(state.neighbor) ? state.neighbor : "";
    $("neighborCard").hidden = !nb;
    $("neighborShare").hidden = !(nb && navigator.share);
  }

  // Separate neighbor referral link (never the private /j/ link, never the review link). Completed jobs only.
  function loadNeighbor() {
    if (!state.data || state.data.status !== "completed" || state.neighborFor === state.token) return;
    state.neighborFor = state.token;
    fetch(SB_URL + "/rest/v1/rpc/hh_get_job_portal_referral", {
      method: "POST", referrerPolicy: "no-referrer", credentials: "omit", cache: "no-store",
      headers: { "Content-Type": "application/json", apikey: SB_KEY },
      body: JSON.stringify({ p_token: state.token })
    }).then(function (r) { return r.ok ? r.json() : null; }).then(function (res) {
      state.neighbor = res && res.ok === true && NEIGHBOR_RE.test(String(res.url || "")) ? res.url : "";
      render();
    }).catch(function () {});
  }
  function copyNeighbor() {
    var u = state.neighbor, msg = $("neighborMsg");
    if (!u) return;
    var done = function (ok) { msg.textContent = ok ? "Link copied. Paste it in a text to your neighbor." : "Press and hold the button to share instead."; };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(u).then(function () { done(true); }, function () { done(false); });
    else done(false);
  }
  function shareNeighbor() {
    var u = state.neighbor; if (!u || !navigator.share) return;
    var c = (state.data && state.data.contractor_name) || "this crew";
    navigator.share({ title: "Book " + c, text: "I used " + c + " and they did great work. Book them here:", url: u }).catch(function () {});
  }

  function loadPhotos(force) {
    var pc = (state.data && state.data.photo_counts) || {};
    if (!PHOTO_FN || !((+pc.before || 0) + (+pc.after || 0))) return;
    var key = state.token + ":" + (pc.before || 0) + ":" + (pc.after || 0);
    if (!force && state.photosFor === key) return;
    state.photosFor = key;
    fetch(PHOTO_FN, { method: "POST", referrerPolicy: "no-referrer", credentials: "omit", cache: "no-store",
      headers: { "Content-Type": "application/json", apikey: SB_KEY },
      body: JSON.stringify({ token: state.token }) })
      .then(function (r) { return r.ok ? r.json() : { photos: [] }; })
      .then(function (res) {
        var box = $("photoThumbs"); box.textContent = "";
        (res && Array.isArray(res.photos) ? res.photos : []).forEach(function (p) {
          var u = safeSigned(p && p.url); if (!u) return;
          var im = document.createElement("img");
          im.dataset.kind = p.kind === "after" ? "after" : "before";
          im.alt = im.dataset.kind === "after" ? t("after") : t("before");
          im.loading = "lazy"; im.decoding = "async"; im.referrerPolicy = "no-referrer"; im.src = u;
          box.appendChild(im);
        });
        render();
      }).catch(function () {});
  }

  function show(which) {
    $("loadingCard").hidden = which !== "loading";
    $("invalidCard").hidden = which !== "invalid";
    $("jobView").hidden = which !== "job";
  }

  var inflight = false;
  function load(quiet) {
    var tok = tokenFromHash();
    if (tok !== state.token) { state.token = tok; state.data = null; state.photosFor = ""; $("photoThumbs").textContent = ""; quiet = false; }
    if (!state.token || !SB_URL || !SB_KEY) { state.data = null; renderChrome(); show("invalid"); return; }
    if (inflight) return; inflight = true;
    if (!quiet) show("loading");
    var ctl = typeof AbortController === "function" ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 12000);
    fetch(SB_URL + "/rest/v1/rpc/hh_get_job_portal", {
      method: "POST", referrerPolicy: "no-referrer", credentials: "omit", cache: "no-store", signal: ctl ? ctl.signal : undefined,
      headers: { "Content-Type": "application/json", apikey: SB_KEY },
      body: JSON.stringify({ p_token: state.token })
    }).then(function (r) { return r.ok ? r.json() : null; }).then(function (res) {
      if (!res || res.ok !== true) { if (!quiet || !state.data) { state.data = null; renderChrome(); show("invalid"); } return; }
      state.data = res; render(); show("job"); loadPhotos(false); loadNeighbor();
    }).catch(function () { if (!state.data) { renderChrome(); show("invalid"); } })
      .then(function () { clearTimeout(timer); inflight = false; });
  }

  function start() {
    document.querySelectorAll("[data-lang]").forEach(function (b) { b.addEventListener("click", function () { state.lang = b.dataset.lang; render(); }); });
    window.addEventListener("hashchange", function () { state.neighbor = ""; state.neighborFor = ""; load(false); });
    $("neighborCopy").addEventListener("click", copyNeighbor);
    $("neighborShare").addEventListener("click", shareNeighbor);
    renderChrome(); show("loading"); load(false);
    // Status refresh every 60s while the page is open (status only, never location).
    setInterval(function () { if (!document.hidden && state.token) load(true); }, 60000);
    // Signed photo links last 10 minutes; refresh them before they lapse.
    setInterval(function () { if (!document.hidden && state.data) loadPhotos(true); }, 540000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
