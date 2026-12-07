/* HandHop Crew, core rules (pure functions, no I/O). Shared by the app,
   the mock backend and the Node tests. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.HHCore = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const TZ = "America/Louisville";
  const SOURCES = ["G's", "Angi", "Door knocking", "Referral", "Direct call", "Other"];
  const STATUSES = ["new", "scheduled", "on_the_way", "in_progress", "done", "cancelled", "declined"];
  const LEAD_STATUSES = ["new", "declined"]; // Angi leads waiting for / turned down by the owner. Crew never see them.
  const isLead = (j) => !!j && LEAD_STATUSES.includes(j.status);

  // ---- Roles ---------------------------------------------------------------
  // Workspace role: owner | admin | crew. KLC admin is a PLATFORM role kept
  // outside workspace data (backend: platform_admins table).
  const OWNERISH = ["owner", "admin"];
  const ALL = ["owner", "admin", "crew"];
  const PERMS = {
    "job:read": ALL,
    "job:create": ALL,           // crew-created jobs start unassigned
    "job:status": ALL,           // crew: only jobs assigned to them (see can())
    "job:notes": ALL,            // crew: only jobs assigned to them
    "job:photo": ALL,            // crew: only jobs assigned to them
    "job:assign": OWNERISH,
    "lead:decide": OWNERISH,     // accept (schedule) or decline an Angi lead
    "job:edit": OWNERISH,        // price, customer details, workspace
    "job:money": OWNERISH,       // payments, refunds, reversals, helper wages
    "money:all": OWNERISH,       // see amounts + collectors on every job
    "customer:read": ALL,
    "customer:delete": OWNERISH,
    "expense:write": ALL,        // own expenses only
    "slot:read": ALL,            // list this workspace's public open slots
    "slot:write": OWNERISH,      // post, hide, or mark an open slot filled
    "request:read": ALL,         // list incoming homeowner job requests
    "request:act": ALL,          // approve, book (claim), or pass (dismiss)
    "request:release": OWNERISH, // release a booked job back to the pool
  };
  const CREW_OWN_ONLY = ["job:status", "job:notes", "job:photo"];

  function memberRole(user, workspaceId) {
    if (!user || !user.memberships) return null;
    const m = user.memberships.find((x) => x.workspaceId === workspaceId);
    return m ? m.role : null;
  }
  function can(user, action, workspaceId, job) {
    if (!user) return false;
    if (action === "klc:admin") return user.platformAdmin === true;
    const role = memberRole(user, workspaceId);
    if (!role) return false; // not a member: no access, even for KLC admin
    if (!(PERMS[action] || []).includes(role)) return false;
    if (role === "crew" && CREW_OWN_ONLY.includes(action)) return !!job && job.assignedTo === user.id;
    return true;
  }
  function canReadEarnings(viewer, subjectUserId) { return !!viewer && viewer.id === subjectUserId; }
  function requiresSubscription(workspace) { return !(workspace && workspace.billing && workspace.billing.founder === true); }

  // ---- Text + numbers --------------------------------------------------------
  const BIDI = /[\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C]/g;
  const CTRL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
  function cleanText(v, max) {
    const s = String(v == null ? "" : v).replace(CTRL, "").replace(BIDI, "").trim();
    return Array.from(s).slice(0, max || 200).join("").trim(); // code points: never splits an emoji
  }
  // Money in, integer cents out. Optional leading $, commas ONLY as thousands separators (1,200 ok; 1,0,0 no),
  // up to 2 decimals. No hex, exponent, sign. Same rule as the database (hh_cents).
  function parseCents(v) {
    if (v == null || v === "") return null;
    const t = typeof v === "number" ? String(v) : String(v).trim();
    if (t === "") return null;
    if (!/^\$?(\d{1,7}|\d{1,3}(,\d{3}){1,2})(\.\d{1,2})?$/.test(t)) return NaN;
    const s = t.replace(/^\$/, "").replace(/,/g, "");
    if (s.split(".")[0].length > 7) return NaN;
    const [w, f = ""] = s.split(".");
    return Number(w) * 100 + Number((f + "00").slice(0, 2));
  }
  function fmtMoney(c) { // c = cents
    const v = Math.round(Number(c || 0));
    const a = Math.abs(v), d = Math.floor(a / 100), r = String(a % 100).padStart(2, "0");
    return (v < 0 ? "-$" : "$") + String(d).replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "." + r;
  }

  // ---- Dates (America/Louisville) ------------------------------------------
  const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
  function louDay(ts) { return dayFmt.format(new Date(ts)); }
  function addDays(day, n) { const t = new Date(day + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }

  // ---- Dedupe ---------------------------------------------------------------
  function normPhone(p) { return String(p || "").replace(/\D/g, "").slice(-10); }
  // Pretty phone for on-screen display. 10-digit (or 1+10) numbers become
  // (812) 555-1234. Anything else with digits is shown trimmed, as entered.
  // Missing, null, or punctuation-only values return "" (never "undefined").
  function fmtDisplayPhone(p) {
    if (p == null) return "";
    const raw = String(p).trim();
    if (!raw || raw === "undefined" || raw === "null") return "";
    const d = raw.replace(/\D/g, "");
    if (!d) return "";
    let n = d;
    if (n.length === 11 && n.charAt(0) === "1") n = n.slice(1);
    if (n.length === 10) return "(" + n.slice(0, 3) + ") " + n.slice(3, 6) + "-" + n.slice(6);
    return raw;
  }
  function normText(s) {
    return String(s || "").toLowerCase().replace(/\b(street)\b/g, "st").replace(/\b(avenue)\b/g, "ave")
      .replace(/\b(road)\b/g, "rd").replace(/\b(drive)\b/g, "dr").replace(/[^a-z0-9]/g, "");
  }
  // A lead number counts only if it looks real (has 4+ digits). "N/A", "-", "#",
  // "none", "123" are ignored, so they can never merge two jobs.
  function realLeadRef(ref) {
    const s = String(ref || "").toUpperCase().replace(/[\s#\-_.:\/]/g, "").replace(/^(LEAD|ANGI|HA|NO|NUM)+/, "");
    return /^[A-Z0-9]*\d{4,}[A-Z0-9]*$/.test(s) && s.length <= 40 ? s : null;
  }
  // Only a real lead number auto-merges. Phone/address/day/service is used to
  // FLAG a possible duplicate for the person to decide; it never merges.
  function leadKey(workspaceId, job) { const r = realLeadRef(job.externalRef); return r ? workspaceId + "|lead|" + r : null; }
  function similarKey(workspaceId, job) {
    const p = normPhone(job.customerPhone), a = normText(job.address);
    if (!p && !a) return null; // walk-ins with nothing to match on: never flagged
    return [workspaceId, p, a, job.date || "", normText(job.service)].join("|");
  }
  function notificationKey(userId, jobId, event) { return [userId, jobId, event].join("|"); }

  // ---- Money model (DEFAULT, needs Jacob's written OK) -----------------------
  // Ledger entries are immutable: kind payment (+), refund (-), reversal (undoes
  // one earlier entry). "Earned" goes to the job's assignee (unassigned → the
  // workspace owner). "Cash held" goes to whoever physically collected it.
  function signed(e, byId) {
    if (e.kind === "payment") return e.amount;
    if (e.kind === "refund") return -e.amount;
    if (e.kind === "reversal") { const o = byId[e.reverses]; return o ? -signed(o, byId) : 0; }
    return 0;
  }
  function earnerOf(job, ownerId) { return job.assignedTo || ownerId; }
  function jobMoney(job, entries) {
    const mine = entries.filter((e) => e.jobId === job.id);
    const byId = Object.fromEntries(mine.map((e) => [e.id, e]));
    const reversed = new Set(mine.filter((e) => e.kind === "reversal").map((e) => e.reverses));
    let paid = 0, refunded = 0;
    for (const e of mine) {
      if (e.kind === "reversal" || reversed.has(e.id)) continue;
      if (e.kind === "payment") paid += e.amount; else if (e.kind === "refund") refunded += e.amount;
    }
    const net = paid - refunded;
    const price = job.price || 0;
    let status;
    if (paid > 0 && net <= 0) status = "refunded";
    else if (price === 0 && net === 0) status = "no charge";
    else if (net === 0) status = "unpaid";
    else if (net < price) status = "partial";
    else if (net === price) status = "paid";
    else status = "overpaid";
    return { paid, refunded, net, owed: ["cancelled", "declined", "new"].includes(job.status) ? 0 : Math.max(0, price - net), status,
      collectors: [...new Set(mine.filter((e) => e.kind === "payment" && !reversed.has(e.id)).map((e) => e.collectorId))] };
  }
  // Summary for ONE user over [from, to] (Louisville days, by when money moved).
  function summary(userId, d, from, to) {
    const inRange = (ts) => { const k = louDay(ts); return k >= from && k <= (to || from); };
    const jobById = Object.fromEntries(d.jobs.map((j) => [j.id, j]));
    const byId = Object.fromEntries(d.entries.map((e) => [e.id, e]));
    let earned = 0, cashHeld = 0, collected = 0, refunds = 0;
    for (const e of d.entries) {
      if (!inRange(e.at)) continue;
      const job = jobById[e.jobId]; if (!job) continue;
      const v = signed(e, byId);
      if (earnerOf(job, d.ownerId) === userId) {
        earned += v;
        if (e.kind === "payment") collected += e.amount;
        if (e.kind === "refund") refunds += e.amount;
        if (e.kind === "reversal") { const o = byId[e.reverses]; if (o && o.kind === "payment") collected -= o.amount; if (o && o.kind === "refund") refunds -= o.amount; }
      }
      const holder = e.kind === "reversal" ? (byId[e.reverses] || {}).collectorId : e.collectorId;
      if (holder === userId) cashHeld += v;
    }
    const helperWages = d.wages.filter((w) => w.paidBy === userId && inRange(w.at)).reduce((a, w) => a + w.amount, 0);
    const expenses = d.expenses.filter((x) => x.userId === userId && x.date >= from && x.date <= (to || from)).reduce((a, x) => a + x.amount, 0);
    const owed = d.jobs.filter((j) => !isLead(j) && earnerOf(j, d.ownerId) === userId).reduce((a, j) => a + jobMoney(j, d.entries).owed, 0);
    return { earned, cashHeld, collected, refunds, helperWages, expenses, owed, net: earned - helperWages - expenses,
      jobs: d.jobs.filter((j) => !isLead(j) && earnerOf(j, d.ownerId) === userId && j.date >= from && j.date <= (to || from)).length };
  }

  // ---- Location -------------------------------------------------------------
  function validLatLng(lat, lng) {
    const a = Number(lat), b = Number(lng);
    return lat !== "" && lat != null && lng !== "" && lng != null && Number.isFinite(a) && Number.isFinite(b) && a >= -90 && a <= 90 && b >= -180 && b <= 180;
  }
  function distanceMiles(a, b) {
    if (!a || !b || a.lat == null || b.lat == null) return null;
    const R = 3958.8, rad = (x) => (x * Math.PI) / 180;
    const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function navUrl(job) {
    const q = job.lat != null ? job.lat + "," + job.lng : job.address;
    return "https://maps.apple.com/?daddr=" + encodeURIComponent(q || "") + "&dirflg=d";
  }


  // ---------- Jobs & Leads list (#/list): pure filters, run on the phone over the cached listJobs result ----------
  const LIST_STATUS = { new: ["new"], scheduled: ["scheduled", "on_the_way", "in_progress"], done: ["done"], closed: ["cancelled", "declined"] };
  const LIST_PRESETS = ["today", "this_week", "next_week", "past_30", "custom"];
  const isDay = (d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);
  function zipOf(address) { const m = String(address || "").match(/\b\d{5}\b/g); return m ? m[m.length - 1] : ""; }
  function weekStart(day) { const dow = new Date(day + "T12:00:00Z").getUTCDay(); return addDays(day, -((dow + 6) % 7)); } // Monday
  // today = Louisville day string (louDay). Returns { from, to } inclusive.
  function listRange(preset, today, from, to) {
    if (preset === "today") return { from: today, to: today };
    if (preset === "next_week") { const m = addDays(weekStart(today), 7); return { from: m, to: addDays(m, 6) }; }
    if (preset === "past_30") return { from: addDays(today, -29), to: today };
    if (preset === "custom") {
      let a = isDay(from) ? from : "", b = isDay(to) ? to : "";
      if (!a && !b) return { from: today, to: today };
      if (!a) a = b; if (!b) b = a; if (a > b) [a, b] = [b, a];
      return { from: a, to: b };
    }
    const m = weekStart(today); return { from: m, to: addDays(m, 6) }; // this_week (default)
  }
  function listStatusOk(status, groups) { return (groups || []).some((g) => (LIST_STATUS[g] || []).includes(status)); }
  function listSearchOk(j, q) {
    q = String(q || "").trim().toLowerCase(); if (!q) return true;
    const digits = q.replace(/\D/g, "");
    const hay = [j.customerName, j.customerPhone, j.service, j.address].map((x) => String(x || "").toLowerCase()).join(" \n ");
    return hay.includes(q) || (digits.length >= 3 && String(j.customerPhone || "").replace(/\D/g, "").includes(digits));
  }
  // opts: { range:{from,to}, preset, statuses:[group], zips:[zip or "none"] (empty = all), q }
  // Default / this_week also keeps status==="new" leads whose date is missing or outside the week.
  // Explicit date presets (today, next_week, past_30, custom) still filter strictly by date.
  // Returns { rows, zipCounts: [{zip, n}] (ZIPs in the pool; n honours status + search, not the ZIP pick), noZip }
  function filterJobsList(jobs, opts) {
    const r = opts.range;
    const defaultWeek = !opts.preset || opts.preset === "this_week";
    const inDate = (jobs || []).filter((j) => {
      if (isDay(j.date) && j.date >= r.from && j.date <= r.to) return true;
      return defaultWeek && j.status === "new";
    });
    const pre = inDate.filter((j) => listStatusOk(j.status, opts.statuses) && listSearchOk(j, opts.q));
    const counts = new Map(); let noZip = 0;
    for (const j of inDate) { const z = zipOf(j.address); if (z && !counts.has(z)) counts.set(z, 0); }
    for (const j of pre) { const z = zipOf(j.address); if (z) counts.set(z, (counts.get(z) || 0) + 1); else noZip++; }
    const pick = opts.zips || [];
    const rows = pre.filter((j) => !pick.length || pick.includes(zipOf(j.address) || "none"))
      .sort((a, b) => (a.date + " " + (a.start || "")).localeCompare(b.date + " " + (b.start || "")) || String(a.customerName).localeCompare(String(b.customerName)));
    const zipCounts = [...counts.entries()].map(([zip, n]) => ({ zip, n })).sort((a, b) => b.n - a.n || a.zip.localeCompare(b.zip));
    return { rows, zipCounts, noZip };
  }
  // ---------- My Jobs (#/my-jobs): assigned to the signed-in user, never leads ----------
  const MY_JOB_FILTERS = ["active", "done", "all"];
  function isAssignedJob(j, userId) {
    return !!j && !!userId && j.assignedTo === userId && !isLead(j);
  }
  function jobWhen(j) {
    return String((j && j.date) || "") + " " + String((j && j.start) || "");
  }
  // filter: "active" (default) = not done/cancelled; "done"; "all".
  // Active/all sort soonest first; done sorts most recently completed first.
  function filterMyJobs(jobs, userId, filter) {
    const f = MY_JOB_FILTERS.includes(filter) ? filter : "active";
    const mine = (jobs || []).filter((j) => isAssignedJob(j, userId));
    let rows;
    if (f === "done") rows = mine.filter((j) => j.status === "done");
    else if (f === "all") rows = mine;
    else rows = mine.filter((j) => j.status !== "done" && j.status !== "cancelled");
    const byWhen = (a, b) => jobWhen(a).localeCompare(jobWhen(b)) || String(a.customerName || "").localeCompare(String(b.customerName || ""));
    if (f === "done") return rows.slice().sort((a, b) => byWhen(b, a));
    return rows.slice().sort(byWhen);
  }


  // ---------- Claimed request -> scheduled (p14) ----------
  // Stage order: claimed -> scheduled -> completed. "Scheduled" = the request is claimed AND a date + time were saved.
  // (No new status value is needed: hh_job_requests.status stays 'claimed' until completion; see supabase-migrations/20261206_hh_schedule_job_request.sql.)
  const FEATURES = { homeownerConfirm: false };  // OFF by default. Jacob has not approved the wording yet (Dec 6 2026).
  function requestStage(r) {
    if (!r) return "";
    if (r.status === "completed") return "completed";
    if (r.status === "claimed") return (r.scheduledDate && r.scheduledTime) ? "scheduled" : "claimed";
    return r.status || "";
  }
  // input: { date:"YYYY-MM-DD", time:"HH:MM", quote, note }; today: "YYYY-MM-DD". Returns { ok, value } or { ok:false, field, code }.
  function checkSchedule(input, today) {
    const i = input || {};
    const date = String(i.date || "").trim(), time = String(i.time || "").trim();
    const quote = String(i.quote || "").trim(), note = String(i.note || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(Date.parse(date + "T12:00:00"))) return { ok: false, field: "date", code: "date_missing" };
    if (today && date < today) return { ok: false, field: "date", code: "date_past" };
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return { ok: false, field: "time", code: "time_missing" };
    if (quote.length > 120) return { ok: false, field: "quote", code: "quote_long" };
    if (note.length > 500) return { ok: false, field: "note", code: "note_long" };
    return { ok: true, value: { date, time, quote, note } };
  }
  function clock12(time) {
    const m = /^(\d{2}):(\d{2})/.exec(String(time || "")); if (!m) return "";
    const H = +m[1];
    return ((H + 11) % 12 + 1) + ":" + m[2] + (H < 12 ? " AM" : " PM");
  }
  // Homeowner confirmation text (flag-off template). Same wording as CONFIRMATION-DRAFT.md. Never sent by the app:
  // when the flag is on it only opens the crew member's own text/email app, prefilled. KLC-domain link only.
  const CONFIRM_LINK = "https://handhop.klcautomation.net";
  function confirmationMessage(lang, o) {
    const es = lang === "es";
    const d = new Date(String(o.date) + "T12:00:00");
    const day = d.toLocaleDateString(es ? "es-US" : "en-US", { weekday: "long", month: "long", day: "numeric" });
    const when = es ? day + " a las " + clock12(o.time) : day + " at " + clock12(o.time);
    const first = String(o.homeownerFirst || "").trim();
    const crew = String(o.crewFirst || "").trim() || (es ? "tu equipo local" : "your local crew");
    const quote = String(o.quote || "").trim();
    if (es) return (first ? "Hola " + first + ", soy " : "Hola, soy ") + crew + " de HandHop. Quedamos para el " + when + "." +
      (quote ? " Mi cotización: " + quote + "." : "") + " Escríbeme por aquí si necesitas cambiar algo. Más información: " + CONFIRM_LINK;
    return (first ? "Hi " + first + ", it's " : "Hi, it's ") + crew + " with HandHop. We're set for " + when + "." +
      (quote ? " My estimate: " + quote + "." : "") + " Reply here if you need to change anything. More info: " + CONFIRM_LINK;
  }

  function mapUrl(address) { return "https://maps.google.com/?q=" + encodeURIComponent(String(address || "")); }
  return { TZ, SOURCES, STATUSES, LEAD_STATUSES, isLead, PERMS, memberRole, can, canReadEarnings, requiresSubscription, cleanText, parseCents, fmtMoney,
    louDay, addDays, normPhone, fmtDisplayPhone, realLeadRef, leadKey, similarKey, notificationKey, signed, earnerOf, jobMoney, summary,
    validLatLng, distanceMiles, navUrl,
    LIST_STATUS, LIST_PRESETS, zipOf, weekStart, listRange, listStatusOk, listSearchOk, filterJobsList, mapUrl,
    MY_JOB_FILTERS, isAssignedJob, filterMyJobs,
    FEATURES, requestStage, checkSchedule, clock12, confirmationMessage, CONFIRM_LINK };
});
