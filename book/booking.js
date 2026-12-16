/* HandHop booking page (Phase 1). Reads the public Supabase URL + anon key from /app/config.js (read only).
 * The database decides everything: if the crew has not switched online booking on, the catalog is empty
 * and the page shows "Online booking is currently closed for this crew".
 * List A: #3 footer, #4 EN/ES + English controls + consent tracking, #5 estimate label,
 * #16 server enforces booking_enabled, #17 honeypot + captcha hook + length limits, #22 EXIF/GPS strip.
 */
(function () {
  "use strict";

  var HC = window.HH_CONFIG || {};
  var CFG = {
    STAGED: false,
    SUPABASE_URL: /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(HC.supabaseUrl || "") ? HC.supabaseUrl : "",
    SUPABASE_ANON_KEY: HC.supabaseAnonKey || "",
    CAPTCHA_SITE_KEY: "",                 // Turnstile (free) site key goes here before launch
    TERMS_VERSION: "2026-12-02",
    DAYS_AHEAD: 14
  };

  var T = {
    en: {
      pageTitle: "Book a time", step1: "1. Pick a service", step2: "2. Pick a day and time", step3: "3. Your estimate",
      step4: "4. Your details", loading: "Loading…", slotNote: "Times shown are open start times. The crew confirms your arrival window.",
      reviewNote: "Jobs estimated at $600 or more, and jobs priced by quote, are reviewed by the crew before they are confirmed.",
      firstName: "First name", lastName: "Last name", email: "Email", phone: "Phone (optional)", address: "Service address",
      notes: "Anything the crew should know? (optional)", photos: "Photos of the job (optional, up to 3)",
      photosNote: "Location data is removed from photos on your device before upload. You keep ownership of your photos.",
      submit: "Request this time", yourRef: "Your booking reference", addCal: "Add to my calendar", privacy: "Privacy", terms: "Terms",
      estimateLabel: function (c) { return "Estimate. Final price set by " + c + "."; },
      quoteLabel: function (c) { return "Custom quote provided by " + c + "."; },
      quoteOnly: "Custom Quote", perHourPerson: "per hour per person", perHour: "per hour", flat: "flat", minHours: "min hours",
      consent: function (c) { return "I agree to the Terms and Privacy Policy. I understand " + c + " provides the service and HandHop is booking software only."; },
      footer: function (c) { return "Services provided by " + c + ". Booking software by HandHop, a product of KLC Automation LLC."; },
      doneTitleOk: "Request received", doneTitlePending: "Request received, pending review",
      doneBodyOk: function (c) { return c + " will email you to confirm your arrival window."; },
      doneBodyPending: function (c) { return c + " reviews this request and will email you to confirm or adjust it."; },
      errPick: "Pick a service and a time first.", errFields: "Please fill in your first name, email, and service address.",
      errConsent: "Please accept the Terms to continue.", errGeneric: "Something went wrong. Please try again.",
      errTaken: "That time was just taken. Please pick another.", errRate: "Too many tries. Please wait a bit and try again.",
      errUnavailable: "Online booking is not available for this contractor right now.",
      closedTitle: "Online booking is currently closed for this crew", closedBody: "Please contact the crew directly to schedule.",
      esNotice: "",
      errPhotoType: "Photos must be JPG, PNG, or WEBP.", errPhotoSize: "Each photo must be under 8 MB.", errPhotoCount: "Up to 3 photos.",
      noSlots: "No open times this day.", calTitle: function (s, c) { return s + " with " + c; },
      refLead: "A neighbor shared this link.", refPicked: "We picked the same service for you", refPick: "Pick a service below",
      refArea: function (z) { return " for the " + z + " area."; }, icsDesc: function (r, q, c) { return "Ref " + r + ". Requested time. " + (q ? "Custom quote provided by " + c + ". " : "") + c + " confirms the arrival window."; }, langLabel: "Language"
    },
    es: {
      pageTitle: "Reservar una hora", step1: "1. Elige un servicio", step2: "2. Elige día y hora", step3: "3. Tu estimado",
      step4: "4. Tus datos", loading: "Cargando…", slotNote: "Las horas mostradas son horas de inicio disponibles. La cuadrilla confirma su ventana de llegada.",
      reviewNote: "Los trabajos estimados en $600 o más, y los que se cotizan, los revisa la cuadrilla antes de confirmarlos.",
      firstName: "Nombre", lastName: "Apellido", email: "Correo electrónico", phone: "Teléfono (opcional)", address: "Dirección del servicio",
      notes: "¿Algo que la cuadrilla deba saber? (opcional)", photos: "Fotos del trabajo (opcional, hasta 3)",
      photosNote: "Los datos de ubicación se eliminan de las fotos en tu dispositivo antes de subirlas. Las fotos siguen siendo tuyas.",
      submit: "Solicitar esta hora", yourRef: "Tu número de reserva", addCal: "Agregar a mi calendario", privacy: "Privacidad", terms: "Términos",
      estimateLabel: function (c) { return "Estimado. El precio final lo fija " + c + "."; },
      quoteLabel: function (c) { return "Cotización personalizada proporcionada por " + c + "."; },
      quoteOnly: "Cotización personalizada", perHourPerson: "por hora por persona", perHour: "por hora", flat: "precio fijo", minHours: "horas mín.",
      consent: function (c) { return "Acepto los Términos y la Política de Privacidad. Entiendo que " + c + " presta el servicio y HandHop es solo un software de reservas."; },
      footer: function (c) { return "Servicios prestados por " + c + ". Software de reservas por HandHop, un producto de KLC Automation LLC."; },
      doneTitleOk: "Solicitud recibida", doneTitlePending: "Solicitud recibida, en revisión",
      doneBodyOk: function (c) { return c + " te enviará un correo para confirmar tu ventana de llegada."; },
      doneBodyPending: function (c) { return c + " revisará esta solicitud y te enviará un correo para confirmarla o ajustarla."; },
      errPick: "Primero elige un servicio y una hora.", errFields: "Escribe tu nombre, correo y dirección del servicio.",
      errConsent: "Acepta los Términos para continuar.", errGeneric: "Algo salió mal. Intenta de nuevo.",
      errTaken: "Esa hora se acaba de ocupar. Elige otra.", errRate: "Demasiados intentos. Espera un poco e intenta de nuevo.",
      errUnavailable: "Las reservas en línea no están disponibles para esta cuadrilla en este momento.",
      closedTitle: "La reserva en línea está cerrada por ahora para esta cuadrilla", closedBody: "Comunícate directamente con la cuadrilla para programar.",
      esNotice: "La versión en español es solo para tu comodidad. Si hay alguna diferencia, la versión en inglés de los Términos y la Política de Privacidad es la que aplica.",
      errPhotoType: "Las fotos deben ser JPG, PNG o WEBP.", errPhotoSize: "Cada foto debe pesar menos de 8 MB.", errPhotoCount: "Hasta 3 fotos.",
      noSlots: "No hay horarios disponibles este día.", calTitle: function (s, c) { return s + " con " + c; },
      refLead: "Un vecino compartió este enlace.", refPicked: "Elegimos el mismo servicio para ti", refPick: "Elige un servicio abajo",
      refArea: function (z) { return ", en la zona " + z + "."; }, icsDesc: function (r, q, c) { return "Ref. " + r + ". Hora solicitada. " + (q ? "Cotización personalizada proporcionada por " + c + ". " : "") + c + " confirma la ventana de llegada."; }, langLabel: "Idioma"
    }
  };


  var state = { lang: "en", catalog: [], contractor: "", slug: "", service: null, day: null, slot: null, lastBooking: null };
  var $ = function (id) { return document.getElementById(id); };

  function t(k) { return T[state.lang][k]; }
  function money(c) { return "$" + (c / 100).toFixed(c % 100 ? 2 : 0); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function slugFromUrl() {
    var m = location.pathname.match(/\/book\/([a-z0-9][a-z0-9-]{1,38}[a-z0-9])\/?$/);
    if (m) return m[1];
    var q = new URLSearchParams(location.search).get("c");
    return q && /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(q) ? q : "";
  }

  // Neighbor referral link (?ref=): only pre-picks the crew's service. Nothing about the first customer is ever loaded.
  function refFromUrl() {
    var r = new URLSearchParams(location.search).get("ref") || "";
    return /^[A-Za-z0-9_-]{24,64}$/.test(r) ? r : "";
  }
  function applyReferral() {
    var ref = refFromUrl(); if (!ref) return;
    rpc("hh_public_referral", { p_ref: ref }).then(function (res) {
      if (!res || res.ok !== true || res.slug !== state.slug) return;
      state.ref = ref;
      var pick = state.catalog.filter(function (s) { return s.service_id === res.serviceId; })[0];
      if (pick && !state.service) { state.service = pick; state.slot = null; renderServices(); renderDays(); renderEstimate(); validate(); }
      var n = $("refNotice");
      state.refInfo = { pick: !!pick, zip: res.zip || "" };
      paintRefNotice();
    }).catch(function () {});
  }

  function paintRefNotice() {
    var n = $("refNotice"), i = state.refInfo; if (!i) return;
    n.textContent = t("refLead") + " " + (i.pick ? t("refPicked") : t("refPick")) + (i.zip ? t("refArea")(i.zip) : ".");
    n.hidden = false;
  }

  function hasFixedPrice(s) {
    return !!(s && s.pricing_model !== "quote_only" && typeof s.rate_cents === "number" && s.rate_cents > 0);
  }
  function estimateCents(s) {
    if (!hasFixedPrice(s)) return null;
    var hours = Math.max(Number(s.min_hours || 0), s.duration_minutes / 60);
    if (s.pricing_model === "hourly_per_person") return Math.round(s.rate_cents * hours * s.crew_size);
    if (s.pricing_model === "hourly") return Math.round(s.rate_cents * hours);
    return s.rate_cents;
  }

  function applyLang() {
    document.documentElement.lang = state.lang;
    document.querySelectorAll("[data-lang]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.lang === state.lang)); });
    document.querySelectorAll("[data-i18n]").forEach(function (n) { var v = t(n.dataset.i18n); if (typeof v === "string") n.textContent = v; });
    $("esNotice").hidden = state.lang !== "es";
    $("esNotice").textContent = t("esNotice");
    $("closedTitle").textContent = t("closedTitle"); $("closedBody").textContent = t("closedBody");
    document.title = t("pageTitle");
    var c = state.contractor || "the contractor";
    $("consentText").textContent = t("consent")(c);
    $("footerLine").textContent = t("footer")(c);
    paintRefNotice();
    var lg = document.querySelector(".lang"); if (lg) lg.setAttribute("aria-label", t("langLabel"));
    renderServices(); renderDays(); renderEstimate();
  }

  function renderServices() {
    var box = $("services"); box.textContent = "";
    state.catalog.forEach(function (s) {
      var b = el("button", "svc"); b.type = "button"; b.setAttribute("aria-pressed", String(state.service === s));
      var left = el("div"); left.appendChild(el("strong", null, state.lang === "es" && s.service_name_es ? s.service_name_es : s.service_name));
      left.appendChild(el("small", null, state.lang === "es" && s.service_description_es ? s.service_description_es : s.service_description));
      var price = !hasFixedPrice(s) ? t("quoteOnly")
        : money(s.rate_cents) + " " + (s.pricing_model === "hourly_per_person" ? t("perHourPerson") : s.pricing_model === "hourly" ? t("perHour") : t("flat"))
          + (s.min_hours ? " · " + s.min_hours + " " + t("minHours") : "");
      b.appendChild(left); b.appendChild(el("small", null, price));
      b.addEventListener("click", function () { state.service = s; state.slot = null; renderServices(); renderDays(); renderEstimate(); validate(); });
      box.appendChild(b);
    });
  }

  function localParts(date, tz) {
    var f = new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false });
    var o = {}; f.formatToParts(date).forEach(function (p) { o[p.type] = p.value; }); return o;
  }

  // Build a UTC Date for a wall-clock time in tz (handles DST by one correction pass).
  function zonedDate(y, m, d, hh, mm, tz) {
    var guess = new Date(Date.UTC(y, m - 1, d, hh, mm));
    var p = localParts(guess, tz);
    var asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute);
    return new Date(guess.getTime() - (asUtc - guess.getTime()));
  }

  function daysList() {
    var s = state.service; if (!s) return [];
    var out = [], now = new Date();
    for (var i = 0; i < CFG.DAYS_AHEAD; i++) {
      var d = new Date(now.getTime() + i * 86400000);
      var tz = (s.weekly_hours[0] || {}).timezone || "America/Kentucky/Louisville";
      var p = localParts(d, tz);
      var dow = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday);
      var rules = s.weekly_hours.filter(function (r) { return r.weekday === dow; });
      if (rules.length) out.push({ y: +p.year, m: +p.month, d: +p.day, dow: dow, tz: tz, rules: rules });
    }
    return out;
  }

  function slotsFor(day) {
    var s = state.service, list = [], earliest = Date.now() + 2 * 3600000;
    day.rules.forEach(function (r) {
      var sh = r.start.split(":"), eh = r.end.split(":");
      var startMin = +sh[0] * 60 + +sh[1], endMin = +eh[0] * 60 + +eh[1];
      for (var m = startMin; m + s.duration_minutes <= endMin; m += r.slot_minutes) {
        var dt = zonedDate(day.y, day.m, day.d, Math.floor(m / 60), m % 60, day.tz);
        if (dt.getTime() >= earliest) list.push(dt);
      }
    });
    return list;
  }

  function renderDays() {
    var box = $("days"), sbox = $("slots"); box.textContent = ""; sbox.textContent = "";
    var days = daysList(), loc = state.lang === "es" ? "es-US" : "en-US";
    days.forEach(function (day) {
      var b = el("button", "day"); b.type = "button";
      var on = state.day && state.day.y === day.y && state.day.m === day.m && state.day.d === day.d;
      b.setAttribute("aria-pressed", String(!!on));
      var label = new Date(Date.UTC(day.y, day.m - 1, day.d, 12)).toLocaleDateString(loc, { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
      b.textContent = label;
      b.addEventListener("click", function () { state.day = day; state.slot = null; renderDays(); validate(); });
      box.appendChild(b);
    });
    if (state.day) {
      var slots = slotsFor(state.day);
      if (!slots.length) sbox.appendChild(el("p", "estimate-label", t("noSlots")));
      slots.forEach(function (dt) {
        var b = el("button", "slot"); b.type = "button";
        b.setAttribute("aria-pressed", String(!!state.slot && state.slot.getTime() === dt.getTime()));
        b.textContent = dt.toLocaleTimeString(loc, { hour: "numeric", minute: "2-digit", timeZone: state.day.tz });
        b.addEventListener("click", function () { state.slot = dt; renderDays(); validate(); });
        sbox.appendChild(b);
      });
    }
  }

  function renderEstimate() {
    var s = state.service, c = state.contractor || "the contractor";
    var est = estimateCents(s);
    $("estimate").textContent = !s ? "-" : est == null ? t("quoteOnly") : money(est);
    $("estimateLabel").textContent = (!s || est == null) ? t("quoteLabel")(c) : t("estimateLabel")(c);
  }

  function validate() {
    var ok = !!(state.service && state.slot && $("consent").checked);
    $("submitBtn").disabled = !ok;
    return ok;
  }

  // ---- Bot check hook (Turnstile free tier); token is verified server-side by the launch Edge Function.
  function captchaToken() {
    if (!CFG.CAPTCHA_SITE_KEY || !window.turnstile) return null;
    try { return window.turnstile.getResponse() || null; } catch (e) { return null; }
  }

  function rpc(name, body) {
    return fetch(CFG.SUPABASE_URL + "/rest/v1/rpc/" + name, {
      method: "POST", referrerPolicy: "no-referrer", credentials: "omit",
      headers: { "Content-Type": "application/json", apikey: CFG.SUPABASE_ANON_KEY, Authorization: "Bearer " + CFG.SUPABASE_ANON_KEY },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json(); });
  }

  function loadCatalog() {
    if (!CFG.SUPABASE_URL || !CFG.SUPABASE_ANON_KEY) return Promise.resolve([]);
    var u = CFG.SUPABASE_URL + "/rest/v1/public_booking_catalog?booking_slug=eq." + encodeURIComponent(state.slug) + "&order=sort_order.asc";
    return fetch(u, { headers: { apikey: CFG.SUPABASE_ANON_KEY, Authorization: "Bearer " + CFG.SUPABASE_ANON_KEY }, referrerPolicy: "no-referrer", credentials: "omit" })
      .then(function (r) { return r.ok ? r.json() : []; });
  }

  function submit(e) {
    e.preventDefault();
    var err = $("formErr"); err.textContent = "";
    if (!state.service || !state.slot) { err.textContent = t("errPick"); return; }
    var first = $("firstName").value.trim(), email = $("email").value.trim(), addr = $("address").value.trim();
    if (!first || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || addr.length < 5) { err.textContent = t("errFields"); return; }
    if (!$("consent").checked) { err.textContent = t("errConsent"); return; }
    var payload = {
      p_slug: state.slug, p_service_id: state.service.service_id, p_slot_start: state.slot.toISOString(),
      p_first_name: first.slice(0, 40), p_last_name: $("lastName").value.trim().slice(0, 40), p_email: email.slice(0, 254),
      p_phone: $("phone").value.trim().slice(0, 40), p_address: addr.slice(0, 160), p_notes: $("notes").value.trim().slice(0, 500),
      p_consent_lang: state.lang, p_consent_version: CFG.TERMS_VERSION, p_consent_accepted: true,
      p_honeypot: $("company").value, p_captcha_token: captchaToken()
    };
    $("submitBtn").disabled = true;
    var call = rpc("hh_public_book_slot", payload);
    call.then(function (res) {
      if (!res || res.ok !== true) {
        var code = res && res.error;
        err.textContent = code === "SLOT_TAKEN" ? t("errTaken") : code === "RATE_LIMITED" ? t("errRate") : code === "BOOKING_UNAVAILABLE" ? t("errUnavailable") : t("errGeneric");
        validate(); return;
      }
      state.lastBooking = { ref: res.booking_ref, start: state.slot, minutes: state.service.duration_minutes, service: state.service.service_name, quote: !hasFixedPrice(state.service) };
      var c = state.contractor || "the contractor", pending = res.status === "pending_review";
      $("bookForm").hidden = true; $("doneCard").hidden = false;
      $("doneTitle").textContent = pending ? t("doneTitlePending") : t("doneTitleOk");
      $("doneBody").textContent = pending ? t("doneBodyPending")(c) : t("doneBodyOk")(c);
      $("bookingRef").textContent = res.booking_ref;
      if (state.ref) { rpc("hh_public_attach_referral", { p_booking_ref: res.booking_ref, p_email: email, p_ref: state.ref }).catch(function () {}); }
      // Fire and forget: one confirmation email to the address just entered (server checks ref + email match).
      try {
        fetch(CFG.SUPABASE_URL + "/functions/v1/hh-send-lifecycle-email", { method: "POST", referrerPolicy: "no-referrer", credentials: "omit", keepalive: true,
          headers: { "Content-Type": "application/json", apikey: CFG.SUPABASE_ANON_KEY },
          body: JSON.stringify({ type: "booking_received", booking_ref: res.booking_ref, email: email }) }).catch(function () {});
      } catch (x) {}
    }).catch(function () { err.textContent = t("errGeneric"); validate(); });
  }

  // ---- Instant calendar file (no account, no cost)
  function icsDate(d) { return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); }
  function downloadIcs() {
    var b = state.lastBooking; if (!b) return;
    var end = new Date(b.start.getTime() + b.minutes * 60000), c = state.contractor || "Contractor";
    var esc = function (s) { return String(s).replace(/([,;\\])/g, "\\$1"); };
    var ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//HandHop//Booking//EN", "BEGIN:VEVENT",
      "UID:" + b.ref + "@handhop", "DTSTAMP:" + icsDate(new Date()), "DTSTART:" + icsDate(b.start), "DTEND:" + icsDate(end),
      "SUMMARY:" + esc(t("calTitle")(b.service, c)), "DESCRIPTION:" + esc(t("icsDesc")(b.ref, b.quote, c)),
      "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    var a = el("a"); a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" })); a.download = b.ref + ".ics";
    document.body.appendChild(a); a.click(); a.remove();
  }

  function closed() {
    $("app").hidden = true; $("closedCard").hidden = false; applyLang();
    $("footerLine").textContent = state.lang === "es" ? "Software de reservas por HandHop, un producto de KLC Automation LLC." : "Booking software by HandHop, a product of KLC Automation LLC.";
    closedMode = true;
  }

  var closedMode = false;
  function init() {
    state.slug = slugFromUrl();
    var navLang = (navigator.language || "en").slice(0, 2);
    // Spanish is on (Dec 16, 2026, Spanish text reviewed). Start in the language picked on the HandHop site (hh_lang),
    // or ?lang=es / ?lang=en in the link, or the phone language.
    var saved = null; try { saved = localStorage.getItem("hh_lang"); } catch (x) {}
    var qLang = new URLSearchParams(location.search).get("lang");
    state.lang = (qLang === "es" || qLang === "en") ? qLang : (saved === "es" || saved === "en") ? saved : (navLang === "es" ? "es" : "en");
    document.querySelectorAll("[data-lang]").forEach(function (b) { b.addEventListener("click", function () {
      state.lang = b.dataset.lang === "es" ? "es" : "en";
      try { localStorage.setItem("hh_lang", state.lang); } catch (x) {}
      if (closedMode) closed(); else applyLang();
    }); });
    $("consent").addEventListener("change", validate);
    $("bookForm").addEventListener("submit", submit);
    $("icsBtn").addEventListener("click", downloadIcs);
    if (!state.slug) return closed();
    loadCatalog().then(function (rows) {
      state.catalog = (Array.isArray(rows) ? rows : []).filter(function (r) { return r.booking_slug === state.slug; });
      if (!state.catalog.length) return closed();
      state.contractor = state.catalog[0].legal_business_name;
      $("contractorName").textContent = state.contractor;
      $("app").hidden = false; $("closedCard").hidden = true;
      applyLang();
      applyReferral();
    }).catch(closed);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
