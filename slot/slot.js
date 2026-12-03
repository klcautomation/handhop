/* HandHop neighborhood opening (/slot/?t=token).
 * Shows only what the crew chose to share: business name, city / ZIP, day and window, the work, and a minimum price.
 * Never shows a past customer's name, address, notes or photos. First valid claim wins (locked on the server).
 * Reads the public Supabase URL and publishable key from /app/config.js (read only).
 */
(function () {
  "use strict";
  var HC = window.HH_CONFIG || {};
  var SB_URL = /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(String(HC.supabaseUrl || "").replace(/\/+$/, "")) ? String(HC.supabaseUrl).replace(/\/+$/, "") : "";
  var SB_KEY = String(HC.supabaseAnonKey || "");
  var TERMS_VERSION = "2026-12-02";
  var TZ = "America/Kentucky/Louisville";
  var $ = function (id) { return document.getElementById(id); };
  var state = { token: "", data: null };

  function tokenFromUrl() {
    var t = new URLSearchParams(location.search).get("t") || "";
    return /^[A-Za-z0-9_-]{32,64}$/.test(t) ? t : "";
  }
  function money(c) { return "$" + (c / 100).toLocaleString("en-US", { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 }); }
  function rpc(name, body) {
    return fetch(SB_URL + "/rest/v1/rpc/" + name, {
      method: "POST", referrerPolicy: "no-referrer", credentials: "omit", cache: "no-store",
      headers: { "Content-Type": "application/json", apikey: SB_KEY, Authorization: "Bearer " + SB_KEY },
      body: JSON.stringify(body)
    }).then(function (r) { return r.ok ? r.json() : null; });
  }
  function show(which) {
    ["loadingCard", "invalidCard", "takenCard"].forEach(function (id) { $(id).hidden = id !== which; });
    $("slotView").hidden = which !== "slotView";
  }
  function dayText(d) {
    try { return new Date(d.date + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }); } catch (e) { return d.date || ""; }
  }
  function otherTime(d) {
    var a = $("otherTimeBtn");
    if (d && d.bookSlug && /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(d.bookSlug)) { a.href = "/book/?c=" + encodeURIComponent(d.bookSlug); a.hidden = false; }
    else a.hidden = true;
  }
  function render() {
    var d = state.data; if (!d) return;
    var crew = d.crew || "Your local crew";
    $("crewName").textContent = crew;
    document.title = "Open time with " + crew;
    $("footerLine").textContent = "Services provided by " + crew + ". Booking software by HandHop, a product of KLC Automation LLC.";
    $("consentText").textContent = "I agree to the Terms and Privacy Policy. I understand " + crew + " provides the service and HandHop is booking software only.";
    if (d.status !== "open") {
      $("takenTitle").textContent = d.status === "claimed" ? "This opening has been claimed" : "This opening has ended";
      $("takenBody").textContent = d.status === "claimed" ? "A neighbor booked it first. You can still ask " + crew + " for another time." : "The time has passed or the crew closed it. You can still ask " + crew + " for another time.";
      otherTime(d); show("takenCard"); return;
    }
    var where = [d.city, d.zip].filter(Boolean).join(" ");
    $("whereLine").textContent = "We're already in " + where;
    $("whenLine").textContent = dayText(d) + ", " + (d.window || "");
    $("crewLine").textContent = "Crew: " + crew;
    $("scopeLine").textContent = "Work that fits: " + (d.scope || "");
    $("priceLine").hidden = !d.minPriceCents;
    $("priceLine").textContent = d.minPriceCents ? "Minimum price: " + money(d.minPriceCents) : "";
    var exp = "";
    try { exp = new Date(d.expiresAt).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: TZ }); } catch (e) { exp = ""; }
    $("expiresLine").textContent = "First accepted booking claims this slot." + (exp ? " Offer ends " + exp + "." : "");
    show("slotView");
  }
  function load() {
    state.token = tokenFromUrl();
    if (!state.token || !SB_URL || !SB_KEY) { show("invalidCard"); return; }
    rpc("hh_public_slot", { p_token: state.token }).then(function (res) {
      if (!res || res.ok !== true) { show("invalidCard"); return; }
      state.data = res; render();
    }).catch(function () { show("invalidCard"); });
  }
  function submit(e) {
    e.preventDefault();
    var err = $("formErr"); err.textContent = "";
    var first = $("firstName").value.trim(), email = $("email").value.trim(), phone = $("phone").value.trim(), addr = $("address").value.trim();
    if (!first || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !/^[0-9+().\-\s]{7,25}$/.test(phone) || addr.length < 5) {
      err.textContent = "Please add your first name, phone, email, and service address."; return;
    }
    if (!$("consent").checked) { err.textContent = "Please accept the Terms to continue."; return; }
    $("claimBtn").disabled = true;
    rpc("hh_public_claim_slot", {
      p_token: state.token, p_first_name: first.slice(0, 40), p_last_name: $("lastName").value.trim().slice(0, 40), p_email: email.slice(0, 120),
      p_phone: phone.slice(0, 25), p_address: addr.slice(0, 160), p_notes: $("notes").value.trim().slice(0, 400),
      p_consent_lang: "en", p_consent_version: TERMS_VERSION, p_consent_accepted: true, p_honeypot: $("company").value
    }).then(function (res) {
      if (!res || res.ok !== true) {
        var code = res && res.error;
        if (code === "SLOT_CLAIMED" || code === "SLOT_EXPIRED") { state.data.status = code === "SLOT_CLAIMED" ? "claimed" : "expired"; render(); return; }
        err.textContent = code === "RATE_LIMITED" ? "Too many tries. Please wait a bit and try again." : code === "INVALID_INPUT" ? "Please check the form and try again." : "Something went wrong. Please try again.";
        $("claimBtn").disabled = false; return;
      }
      var crew = (state.data && state.data.crew) || "The crew";
      $("claimForm").hidden = true; $("doneCard").hidden = false;
      $("doneBody").textContent = crew + " has you on the schedule for " + $("whenLine").textContent + ". A confirmation email is on its way.";
      $("doneRef").textContent = res.booking_ref || "";
      try {
        fetch(SB_URL + "/functions/v1/hh-send-lifecycle-email", { method: "POST", referrerPolicy: "no-referrer", credentials: "omit", keepalive: true,
          headers: { "Content-Type": "application/json", apikey: SB_KEY },
          body: JSON.stringify({ type: "booking_received", booking_ref: res.booking_ref, email: email }) }).catch(function () {});
      } catch (x) {}
    }).catch(function () { err.textContent = "Something went wrong. Please try again."; $("claimBtn").disabled = false; });
  }
  function start() { $("claimForm").addEventListener("submit", submit); show("loadingCard"); load(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
