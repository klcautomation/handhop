/* HandHop Crew, Phase 2 add-ons:
   1) Revenue calendar (Monthly / Weekly / Daily) with filters, search, and CSV export
   2) 6-button crew field clock with live status, duration, and optional customer emails
   3) Job card depth: payment details, internal notes (crew only), checklists with templates, Before / After / Other media
   4) Contacts directory, crew payouts, email activity, "How did we do?" follow-up, notifications bell
   Every call uses the signed-in session and hh_* database functions that check workspace membership.
   All user data is placed with textContent (via h()), never innerHTML. */
(function () {
  "use strict";
  const TZ = "America/Kentucky/Louisville";
  const A = () => window.HHAppAPI;
  const C = () => window.HHCore;
  const L = (s, v) => { try { return A().t(s, v); } catch (e) { return s; } };
  const rpc = (fn, args) => A().server._rpc(A().client.token, fn, args || {});
  const rid = (p) => window.HHSync.rid(p || "m_");
  const kvGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const kvSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } };
  const ownerish = () => { const w = A().ws(); return !!w && (w.myRole === "owner" || w.myRole === "admin"); };
  const isOwner = () => { const w = A().ws(); return !!w && w.myRole === "owner"; };
  const errMsg = (e) => (e && e.message) || L("Something went wrong. Try again.");
  const pad = (n) => String(n).padStart(2, "0");

  function money(c, always) {
    if (c == null || c === "") return always ? "$0" : "";
    const n = Number(c) / 100;
    return "$" + n.toLocaleString("en-US", { minimumFractionDigits: Number(c) % 100 ? 2 : 0, maximumFractionDigits: 2 });
  }
  function centsIn(v) { // "120" | "120.50" | "" -> string for the database (hh_cents validates again)
    const s = String(v == null ? "" : v).trim().replace(/[$,]/g, "");
    if (!s) return "";
    if (!/^\d{1,7}(\.\d{1,2})?$/.test(s)) throw new Error(L("Amount must look like 120 or 120.50"));
    return s;
  }
  const dollars = (c) => (c == null ? "" : (Number(c) / 100).toFixed(2));
  function dayStr(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parseDay(s) { const [y, m, d] = String(s).split("-").map(Number); return new Date(y, (m || 1) - 1, d || 1, 12); }
  function addDaysStr(s, n) { const d = parseDay(s); d.setDate(d.getDate() + n); return dayStr(d); }
  function todayStr() { try { return C().louDay(Date.now()); } catch (e) { return dayStr(new Date()); } }
  function fmtClock(iso) {
    if (!iso) return "";
    return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: TZ });
  }
  function fmtTimeOnly(iso) { return iso ? new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: TZ }) : ""; }
  function fmtDur(min) {
    min = Math.max(0, Math.round(Number(min) || 0));
    const hh = Math.floor(min / 60), mm = min % 60;
    return hh ? hh + "h " + pad(mm) + "m" : mm + "m";
  }
  function fmtStart(t) { try { return A().fmtTime(t); } catch (e) { return t || ""; } }
  function fmtLongDay(s) { return parseDay(s).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }); }
  function cityState(addr) {
    const m = /,\s*([A-Za-z .'-]{2,40}),?\s+([A-Z]{2})\b(?:\s+\d{5})?/.exec(String(addr || ""));
    return m ? m[1].trim() + ", " + m[2] : "";
  }
  function telHref(p) { const d = String(p || "").replace(/[^\d+]/g, ""); return d.length >= 7 ? d : ""; }
  function mapLink(addr, label) {
    const { h } = A();
    if (!addr) return null;
    return h("a", { class: "hh2-map", href: C().mapUrl(addr), target: "_blank", rel: "noopener" }, label || L("Open in maps"));
  }
  function wide(on) { document.body.classList.toggle("hh-wide", !!on); }

  // ---------- status categories (calendar colors) ----------
  const CATS = [
    ["completed", "Completed"], ["upcoming", "Upcoming"], ["unassigned", "Unassigned"],
    ["progress", "In Progress"], ["cash", "Cash/Check"], ["canceled", "Canceled"]];
  const CAT_TXT = Object.fromEntries(CATS);
  function catOf(j, x) {
    x = x || {};
    if (j.status === "cancelled" || j.status === "declined") return "canceled";
    if (x.paymentMethod === "cash" || x.paymentMethod === "check") return "cash";
    if (j.status === "done" || x.fieldStatus === "job_complete") return "completed";
    if (j.status === "on_the_way" || j.status === "in_progress" || ["on_the_way", "running_late", "job_started", "on_break"].includes(x.fieldStatus)) return "progress";
    if (!j.assignedTo) return "unassigned";
    return "upcoming";
  }
  const FIELD_TXT = { scheduled: "Scheduled", on_the_way: "On the Way", running_late: "Running Late", job_started: "Job Started", on_break: "On Break", job_complete: "Job Complete" };
  const FREQ_TXT = { one_time: "One-Time", weekly: "Weekly", biweekly: "Bi-Weekly", monthly: "Monthly" };

  // ---------- overlay helpers (drawer, bell) ----------
  let overlay = null;
  function closeOverlay() { if (overlay) { overlay.remove(); overlay = null; document.removeEventListener("keydown", escClose); } }
  function escClose(e) { if (e.key === "Escape") closeOverlay(); }
  window.addEventListener("hashchange", () => { closeOverlay(); closeBell(); });
  function openOverlay(title, body, footer) {
    const { h } = A();
    closeOverlay();
    const panel = h("div", { class: "hh2-drawer", role: "dialog", "aria-modal": "true", "aria-label": title },
      h("div", { class: "hh2-drawer-head" }, h("h2", {}, title), h("button", { class: "hh2-x", type: "button", "aria-label": L("Close"), onclick: closeOverlay }, "\u00d7")),
      h("div", { class: "hh2-drawer-body" }, body), footer ? h("div", { class: "hh2-drawer-foot" }, footer) : null);
    overlay = h("div", { class: "hh2-overlay", onclick: (e) => { if (e.target === overlay) closeOverlay(); } }, panel);
    document.body.append(overlay);
    document.addEventListener("keydown", escClose);
    const x = panel.querySelector(".hh2-x"); if (x) x.focus();
    return panel;
  }

  // =====================================================================
  // 1) Revenue calendar
  // =====================================================================
  const CAL_KEY = () => "hh-cal:" + ((A().me() || {}).id || "");
  function loadCal() {
    let p = {}; try { p = JSON.parse(kvGet(CAL_KEY()) || "{}") || {}; } catch (e) { p = {}; }
    return { mode: ["month", "week", "day"].includes(p.mode) ? p.mode : "month", anchor: /^\d{4}-\d{2}-\d{2}$/.test(p.anchor || "") ? p.anchor : todayStr(),
      cats: Array.isArray(p.cats) ? p.cats.filter((c) => CAT_TXT[c]) : [], trades: Array.isArray(p.trades) ? p.trades.slice(0, 20) : [], freq: ["all", "one_time", "recurring"].includes(p.freq) ? p.freq : "all" };
  }
  function saveCal(P) { kvSet(CAL_KEY(), JSON.stringify({ mode: P.mode, anchor: P.anchor, cats: P.cats, trades: P.trades, freq: P.freq })); }
  function rangeOf(P) {
    const a = parseDay(P.anchor);
    if (P.mode === "day") return { from: P.anchor, to: P.anchor };
    if (P.mode === "week") { const s = new Date(a); s.setDate(a.getDate() - a.getDay()); const e = new Date(s); e.setDate(s.getDate() + 6); return { from: dayStr(s), to: dayStr(e) }; }
    const first = new Date(a.getFullYear(), a.getMonth(), 1, 12), last = new Date(a.getFullYear(), a.getMonth() + 1, 0, 12);
    const gs = new Date(first); gs.setDate(first.getDate() - first.getDay());
    const ge = new Date(last); ge.setDate(last.getDate() + (6 - last.getDay()));
    return { from: dayStr(first), to: dayStr(last), gridFrom: dayStr(gs), gridTo: dayStr(ge) };
  }
  function tradeOf(j, x) { return String((x && x.serviceType) || j.service || "Other").trim() || "Other"; }
  function searchHit(j, q) {
    if (!q) return true;
    const s = [j.customerName, j.customerEmail, j.customerPhone, String(j.customerPhone || "").replace(/\D/g, ""), j.address, j.notes, j.service].join(" ").toLowerCase();
    return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => s.includes(w));
  }

  async function viewCalendar() {
    const { h, show, back, inlineErr } = A();
    const jobs = await A().guard(() => A().client.call("listJobs", A().wsId()));
    if (!jobs) return A().viewOffline();
    let extras = {};
    try { extras = await rpc("hh_list_job_extras", { p_ws: A().wsId() }) || {}; } catch (e) { extras = {}; }
    const P = loadCal(); let q = "";
    const base = jobs.filter((j) => !C().isLead(j) && /^\d{4}-\d{2}-\d{2}$/.test(j.date || ""));
    const err = inlineErr("cal-err");
    const title = h("h2", { class: "hh2-cal-title", id: "cal-title", "aria-live": "polite" });
    const totals = h("p", { class: "hh2-cal-totals", id: "cal-totals" });
    const legend = h("div", { class: "hh2-legend", id: "cal-legend", role: "group", "aria-label": L("Status") });
    const modeBar = h("div", { class: "hh2-seg", id: "cal-mode", role: "group", "aria-label": L("Calendar view") });
    const tradeRow = h("div", { class: "chips hh2-chips", id: "cal-trades", role: "group", "aria-label": L("Trade") });
    const freqRow = h("div", { class: "chips hh2-chips", id: "cal-freq", role: "group", "aria-label": L("Frequency") });
    const body = h("div", { class: "hh2-cal-body", id: "cal-body" });
    const search = h("input", { id: "cal-search", type: "search", placeholder: L("Search name, email, phone, address, notes"), autocomplete: "off", "aria-label": L("Search jobs") });
    search.addEventListener("input", () => { q = search.value.trim(); render(); });
    const nav = h("div", { class: "hh2-cal-nav" },
      h("button", { type: "button", id: "cal-prev", "aria-label": L("Previous"), onclick: () => step(-1) }, "\u2039 " + L("Prev")),
      h("button", { type: "button", id: "cal-today", onclick: () => { P.anchor = todayStr(); saveCal(P); render(); } }, L("Today")),
      h("button", { type: "button", id: "cal-next", "aria-label": L("Next"), onclick: () => step(1) }, L("Next") + " \u203a"),
      h("button", { type: "button", id: "cal-csv", class: "hh2-csv", onclick: () => exportCsv() }, L("Export CSV")),
      window.HHPhase3 ? window.HHPhase3.sellButton("", "cal-sell") : null);
    function step(n) {
      const a = parseDay(P.anchor);
      if (P.mode === "month") { a.setDate(1); a.setMonth(a.getMonth() + n); }
      else a.setDate(a.getDate() + (P.mode === "week" ? 7 * n : n));
      P.anchor = dayStr(a); saveCal(P); render();
    }
    function filtered(r) {
      return base.filter((j) => {
        const x = extras[j.id] || {};
        if (r && (j.date < r.from || j.date > r.to)) return false;
        if (P.cats.length && !P.cats.includes(catOf(j, x))) return false;
        if (P.trades.length && !P.trades.includes(tradeOf(j, x))) return false;
        const f = x.frequency || "one_time";
        if (P.freq === "one_time" && f !== "one_time") return false;
        if (P.freq === "recurring" && f === "one_time") return false;
        return searchHit(j, q);
      }).sort((a, b) => (a.date + " " + (a.start || "99:99")).localeCompare(b.date + " " + (b.start || "99:99")) || String(a.customerName).localeCompare(String(b.customerName)));
    }
    const amt = (j) => (j.price != null ? Number(j.price) : 0);
    function pill(j) {
      const x = extras[j.id] || {}; const c = catOf(j, x);
      return h("button", { type: "button", class: "hh2-pill hh2-c-" + c, "data-job": j.id, title: j.customerName + " \u00b7 " + L(CAT_TXT[c]),
        onclick: (e) => { e.stopPropagation(); openJobDrawer(j, x); } }, h("span", { class: "hh2-dot" }), h("span", { class: "hh2-pill-txt" }, (j.start ? fmtStart(j.start) + " " : "") + j.customerName));
    }
    function row(j, withDate) {
      const x = extras[j.id] || {}; const c = catOf(j, x);
      return h("div", { class: "hh2-row hh2-c-" + c, role: "button", tabindex: "0", "data-job": j.id, onclick: () => openJobDrawer(j, x),
        onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openJobDrawer(j, x); } } },
        h("div", { class: "hh2-row-time" }, withDate ? parseDay(j.date).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) + " " : "", j.start ? fmtStart(j.start) : L("Any time")),
        h("div", { class: "hh2-row-main" },
          h("div", { class: "hh2-row-name wrap-any" }, j.customerName),
          h("div", { class: "hh2-row-sub wrap-any" }, [tradeOf(j, x), (x.frequency && x.frequency !== "one_time") ? FREQ_TXT[x.frequency] : "", A().nameOf(j.assignedTo)].filter(Boolean).join(" \u00b7 ")),
          j.address ? h("div", { class: "hh2-row-addr wrap-any", onclick: (e) => e.stopPropagation() }, mapLink(j.address, j.address)) : null),
        h("div", { class: "hh2-row-end" }, h("span", { class: "hh2-status hh2-c-" + c }, L(CAT_TXT[c])), j.price != null ? h("span", { class: "hh2-amt" }, money(j.price, true)) : null));
    }
    function render() {
      const r = rangeOf(P);
      modeBar.replaceChildren(...[["month", "Monthly"], ["week", "Weekly"], ["day", "Daily"]].map(([k, lab]) =>
        h("button", { type: "button", "data-mode": k, class: P.mode === k ? "on" : "", "aria-pressed": String(P.mode === k), onclick: () => { P.mode = k; saveCal(P); render(); } }, L(lab))));
      legend.replaceChildren(...CATS.map(([k, lab]) => h("button", { type: "button", class: "hh2-leg hh2-c-" + k + (P.cats.includes(k) ? " on" : ""), "data-cat": k, "aria-pressed": String(P.cats.includes(k)),
        onclick: () => { const i = P.cats.indexOf(k); if (i >= 0) P.cats.splice(i, 1); else P.cats.push(k); saveCal(P); render(); } }, h("span", { class: "hh2-dot" }), L(lab))));
      const trades = [...new Set(base.map((j) => tradeOf(j, extras[j.id])))].sort();
      tradeRow.replaceChildren(A().chip(L("All trades"), !P.trades.length, { "data-trade": "all", onclick: () => { P.trades = []; saveCal(P); render(); } }),
        ...trades.map((tr) => A().chip(tr, P.trades.includes(tr), { "data-trade": tr, onclick: () => { const i = P.trades.indexOf(tr); if (i >= 0) P.trades.splice(i, 1); else P.trades.push(tr); saveCal(P); render(); } })));
      freqRow.replaceChildren(...[["all", "All"], ["one_time", "One-Time"], ["recurring", "Recurring"]].map(([k, lab]) =>
        A().chip(L(lab), P.freq === k, { "data-freq": k, onclick: () => { P.freq = k; saveCal(P); render(); } })));
      const a = parseDay(P.anchor);
      title.textContent = P.mode === "month" ? a.toLocaleDateString("en-US", { month: "long", year: "numeric" })
        : P.mode === "week" ? parseDay(r.from).toLocaleDateString("en-US", { month: "short", day: "numeric" }) + " to " + parseDay(r.to).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
        : fmtLongDay(P.anchor);
      const list = filtered(r);
      const live = list.filter((j) => catOf(j, extras[j.id]) !== "canceled");
      totals.textContent = live.length + (live.length === 1 ? " job" : " jobs") + " \u00b7 " + money(live.reduce((s, j) => s + amt(j), 0), true) + (list.length !== live.length ? " \u00b7 " + (list.length - live.length) + " " + L("canceled") : "");
      if (P.mode === "month") body.replaceChildren(monthGrid(r));
      else if (P.mode === "week") body.replaceChildren(weekView(r));
      else body.replaceChildren(dayView(r));
    }
    function dayBadge(js) {
      const live = js.filter((j) => catOf(j, extras[j.id]) !== "canceled");
      if (!js.length) return null;
      return h("span", { class: "hh2-badge" }, h("span", { class: "hh2-badge-n" }, String(live.length)), live.some((j) => j.price != null) ? h("span", { class: "hh2-badge-amt" }, money(live.reduce((s, j) => s + amt(j), 0), true)) : null);
    }
    function monthGrid(r) {
      const all = filtered({ from: r.gridFrom, to: r.gridTo });
      const byDay = new Map(); all.forEach((j) => { if (!byDay.has(j.date)) byDay.set(j.date, []); byDay.get(j.date).push(j); });
      const grid = h("div", { class: "hh2-month", id: "cal-month", role: "grid", "aria-label": L("Monthly calendar") },
        ...["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => h("div", { class: "hh2-dow", role: "columnheader" }, L(d))));
      const month = parseDay(P.anchor).getMonth(); const tday = todayStr();
      for (let d = r.gridFrom; d <= r.gridTo; d = addDaysStr(d, 1)) {
        const js = byDay.get(d) || []; const dd = parseDay(d); const dayNum = d;
        const cell = h("div", { class: "hh2-day" + (dd.getMonth() !== month ? " out" : "") + (d === tday ? " today" : "") + (js.length ? " has" : ""), role: "gridcell", "data-day": d, tabindex: "0",
          "aria-label": fmtLongDay(d) + ", " + js.length + " jobs",
          onclick: () => { P.mode = "day"; P.anchor = dayNum; saveCal(P); render(); },
          onkeydown: (e) => { if (e.key === "Enter") { P.mode = "day"; P.anchor = dayNum; saveCal(P); render(); } } },
          h("div", { class: "hh2-day-top" }, h("span", { class: "hh2-day-n" }, String(dd.getDate())), dayBadge(js)),
          h("div", { class: "hh2-day-pills" }, js.slice(0, 3).map(pill), js.length > 3 ? h("span", { class: "hh2-more" }, "+" + (js.length - 3) + " " + L("more")) : null),
          h("div", { class: "hh2-day-dots", "aria-hidden": "true" }, js.slice(0, 6).map((j) => h("span", { class: "hh2-dot hh2-c-" + catOf(j, extras[j.id]) }))));
        grid.append(cell);
      }
      return grid;
    }
    function weekView(r) {
      const wrap = h("div", { class: "hh2-week", id: "cal-week" }); const tday = todayStr();
      for (let d = r.from; d <= r.to; d = addDaysStr(d, 1)) {
        const js = filtered({ from: d, to: d }); const dayNum = d;
        wrap.append(h("section", { class: "hh2-wcol" + (d === tday ? " today" : ""), "data-day": d },
          h("button", { type: "button", class: "hh2-wcol-head", onclick: () => { P.mode = "day"; P.anchor = dayNum; saveCal(P); render(); } },
            h("span", {}, parseDay(d).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })), dayBadge(js)),
          js.length ? js.map((j) => row(j)) : h("p", { class: "hh2-empty-s" }, L("No jobs"))));
      }
      return wrap;
    }
    function dayView(r) {
      const js = filtered(r);
      const sell = window.HHPhase3 && r.from >= todayStr() ? window.HHPhase3.sellButton(r.from, "cal-day-sell") : null;
      return h("div", { class: "hh2-dayview", id: "cal-day" }, js.length ? js.map((j) => row(j)) : h("p", { class: "empty", id: "cal-day-empty" }, L("No jobs on this day.")),
        sell ? h("div", { class: "hh3-day-sell" }, h("span", { class: "small muted" }, L("Gap in this day? Offer it to the neighbors.")), sell) : null);
    }
    function exportCsv() {
      const r = rangeOf(P); const list = filtered(r);
      const cols = ["Date", "Time", "Customer", "Service", "Status", "Field Status", "Assigned", "Frequency", "Amount", "Address", "Phone", "Email"];
      const cell = (v) => { let s = String(v == null ? "" : v); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? "\"" + s.replace(/"/g, "\"\"") + "\"" : s; };
      const lines = [cols.join(",")].concat(list.map((j) => { const x = extras[j.id] || {};
        return [j.date, j.start || "", j.customerName, tradeOf(j, x), CAT_TXT[catOf(j, x)], FIELD_TXT[x.fieldStatus] || "", A().nameOf(j.assignedTo), FREQ_TXT[x.frequency || "one_time"],
          j.price != null ? (Number(j.price) / 100).toFixed(2) : "", j.address || "", j.customerPhone || "", j.customerEmail || ""].map(cell).join(","); }));
      const blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = h("a", { href: url, download: "handhop-jobs-" + r.from + "-to-" + r.to + ".csv", class: "hh2-hidden" });
      document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
      A().toast(L("CSV downloaded") + " (" + list.length + ")");
    }
    show(back(), A().syncBar(), h("h1", { id: "cal-h1" }, L("Schedule")), A().viewSwitch("calendar"),
      h("div", { class: "hh2-cal-head" }, modeBar, nav), title, totals, legend, search,
      h("details", { class: "hh2-filters", id: "cal-filters" }, h("summary", {}, L("Trade and frequency filters")),
        h("h3", { class: "sub" }, L("Trade")), tradeRow, h("h3", { class: "sub" }, L("Frequency")), freqRow),
      err, body, A().bottomBar());
    wide(true);
    render();
  }

  // ---------- job summary drawer ----------
  function openJobDrawer(j, x) {
    const { h, go } = A(); x = x || {};
    const c = catOf(j, x);
    const lines = [
      h("p", { class: "hh2-dr-when" }, fmtLongDay(j.date) + (j.start ? " \u00b7 " + fmtStart(j.start) : "")),
      h("p", {}, h("span", { class: "hh2-status hh2-c-" + c }, L(CAT_TXT[c])), x.fieldStatus ? h("span", { class: "hh2-status hh2-fs" }, L(FIELD_TXT[x.fieldStatus] || "")) : null),
      h("dl", { class: "hh2-dl" },
        h("dt", {}, L("Service")), h("dd", { class: "wrap-any" }, tradeOf(j, x)),
        h("dt", {}, L("Assigned")), h("dd", {}, A().nameOf(j.assignedTo)),
        h("dt", {}, L("Frequency")), h("dd", {}, FREQ_TXT[x.frequency || "one_time"]),
        j.price != null ? [h("dt", {}, L("Amount")), h("dd", {}, money(j.price, true))] : null,
        x.checklistTotal ? [h("dt", {}, L("Checklist")), h("dd", {}, x.checklistDone + " of " + x.checklistTotal + " complete")] : null,
        j.address ? [h("dt", {}, L("Address")), h("dd", { class: "wrap-any" }, mapLink(j.address, j.address))] : null),
      j.notes ? h("p", { class: "small muted wrap-any" }, L("Customer Note") + ": " + j.notes) : null];
    const tel = telHref(j.customerPhone);
    const foot = [
      h("button", { type: "button", class: "primary", id: "drawer-open", onclick: () => { closeOverlay(); go("#/job/" + encodeURIComponent(j.id)); } }, L("Open full job")),
      tel ? h("a", { class: "btn", href: "tel:" + tel }, L("Call")) : null,
      tel ? h("a", { class: "btn", href: "sms:" + tel }, L("Text")) : null];
    openOverlay(j.customerName, lines, foot);
  }

  // =====================================================================
  // 2) + 3) Job detail panel: clock, payment details, notes, checklist, media, email
  // =====================================================================
  const CLOCK = [
    ["on_the_way", "On the Way", "blue"], ["running_late", "Running Late", "amber"], ["start_job", "Start Job", "green"],
    ["start_break", "Start Break", "yellow"], ["end_break", "End Break", "orange"], ["complete_job", "Complete Job", "rose"]];
  const CLOCK_TXT = Object.fromEntries(CLOCK.map((c) => [c[0], c[1]]));
  const EMAIL_FOR = { on_the_way: "on_the_way", running_late: "running_late", complete_job: "job_completed" };
  function allowed(ev, fs, started) {
    if (fs === "job_complete") return false;
    if (ev === "on_the_way" || ev === "running_late") return !started;
    if (ev === "start_job") return !started && fs !== "on_break";
    if (ev === "start_break") return fs === "job_started";
    if (ev === "end_break") return fs === "on_break";
    return true; // complete
  }
  async function sendLifecycle(type, jobId, withLink) {
    try {
      let token = null;
      if (withLink) { try { const r = await rpc("hh_issue_job_portal_token", { p_job: jobId, p_valid_days: 30 }); token = r && r.token; } catch (e) { token = null; } }
      const r = await A().server._fn(A().client.token, "hh-send-lifecycle-email", Object.assign({ type, job_id: jobId }, token ? { portal_token: token } : {}));
      if (r && r.ok && r.skipped) return L("Test address, email logged but not sent.");
      if (r && r.ok) return L("Email sent to your customer.");
      if (r && r.configured === false) return L("Automated email will fire once Resend is connected.");
      return (r && r.message) || L("The email could not be sent. Copy the job link and send it yourself.");
    } catch (e) { return L("The email could not be sent. Copy the job link and send it yourself."); }
  }

  function jobPanel(j) {
    const { h, inlineErr, toast, busy } = A();
    const root = h("div", { id: "hh-phase2", class: "hh2-panel" }, h("p", { class: "small muted", id: "hh2-loading" }, L("Loading job tools\u2026")));
    let X = null, portalLive = false, timer = null, refCard = null;
    const err = inlineErr("hh2-err");

    async function load(first) {
      try {
        X = await rpc("hh_job_extras", { p_job: j.id });
        if (first && ownerish()) { try { const pa = await rpc("hh_get_job_portal_admin", { p_job: j.id }); portalLive = !!(pa && pa.portalLive); } catch (e) { portalLive = false; } }
        paint();
      } catch (e) { root.replaceChildren(err); err.textContent = errMsg(e); }
    }
    function paint() {
      root.replaceChildren(clockCard(), detailsCard(), checklistCard(), mediaCard(), X.emails ? emailCard() : null,
        window.HHPhase3 && (j.status === "done" || X.fieldStatus === "job_complete") ? (refCard = refCard || window.HHPhase3.referralCard(j)) : null, err);
      if (timer) clearInterval(timer);
      timer = setInterval(() => { if (!document.body.contains(root)) { clearInterval(timer); return; } const el = root.querySelector("#clock-elapsed"); if (el) el.textContent = elapsedTxt(); }, 30000);
    }
    function workedMin() {
      if (!X.startedAt) return 0;
      const end = X.completedAt ? new Date(X.completedAt) : new Date();
      let brk = Number(X.breakMinutes) || 0;
      if (X.breakStartedAt && !X.completedAt) brk += Math.max(0, (Date.now() - new Date(X.breakStartedAt).getTime()) / 60000);
      return Math.max(0, (end - new Date(X.startedAt)) / 60000 - brk);
    }
    function elapsedTxt() {
      if (X.fieldStatus === "job_complete") return L("Total work") + ": " + fmtDur(X.durationMinutes != null ? X.durationMinutes : workedMin()) + (X.breakMinutes ? " \u00b7 " + L("Breaks") + ": " + fmtDur(X.breakMinutes) : "");
      if (X.startedAt) return L("Elapsed") + ": " + fmtDur(workedMin()) + (X.breakMinutes || X.breakStartedAt ? " \u00b7 " + L("breaks not counted") : "");
      return L("Not started yet");
    }

    // ----- clock -----
    function clockCard() {
      const fs = X.fieldStatus || "scheduled"; const started = !!X.startedAt;
      const notify = h("input", { type: "checkbox", id: "clock-notify" }); notify.checked = X.notifyCustomer !== false;
      notify.addEventListener("change", async () => {
        try { X = await rpc("hh_job_details_save", { p_job: j.id, p_patch: { notifyCustomer: notify.checked } }); toast(notify.checked ? L("Customer emails on") : L("Customer emails off")); }
        catch (e) { err.textContent = errMsg(e); notify.checked = !notify.checked; }
      });
      const buttons = CLOCK.map(([ev, lab, col]) => h("button", { type: "button", class: "hh2-clk hh2-clk-" + col, "data-clock": ev, disabled: !X.canWrite || !allowed(ev, fs, started),
        onclick: (e) => tap(ev, e.currentTarget, notify.checked) }, L(lab)));
      const hist = (X.clock || []).slice().reverse();
      return h("section", { class: "hh2-card hh2-clock", id: "hh-clock" },
        h("h2", {}, L("Clock In/Out")),
        h("div", { class: "hh2-status-bar hh2-fs-" + fs, id: "clock-status" },
          h("span", { class: "hh2-big-dot", "aria-hidden": "true" }),
          h("div", {}, h("div", { class: "hh2-fs-label", id: "clock-label" }, L("Current Status") + ": " + L(FIELD_TXT[fs] || fs)),
            h("div", { class: "small", id: "clock-at" }, X.fieldStatusAt ? fmtClock(X.fieldStatusAt) : L("No clock taps yet")),
            h("div", { class: "small", id: "clock-elapsed" }, elapsedTxt()))),
        X.canEmail && X.hasEmail ? h("label", { class: "toggle hh2-notify", for: "clock-notify" }, notify, L("Notify customer by email on On the Way, Running Late, and Complete")) : null,
        X.canWrite ? null : h("p", { class: "small muted" }, L("Only the assigned crew member or an owner can use the clock on this job.")),
        h("div", { class: "hh2-clk-grid", id: "clock-grid" }, buttons),
        h("details", { class: "hh2-hist", id: "clock-history" }, h("summary", {}, L("Clock History") + " (" + hist.length + ")"),
          hist.length ? h("ol", { class: "hh2-hist-list" }, hist.map((e) => h("li", {}, h("strong", {}, L(CLOCK_TXT[e.event] || e.event)), " \u00b7 " + fmtClock(e.at) + " \u00b7 " + e.byName))) : h("p", { class: "small muted" }, L("No clock taps yet"))));
    }
    async function tap(ev, btn, notify) {
      busy(btn, true, "\u2026"); err.textContent = "";
      try {
        X = await rpc("hh_job_clock_tap", { p_job: j.id, p_event: ev, p_mid: rid("c_") });
        toast(L(CLOCK_TXT[ev]) + " \u00b7 " + fmtTimeOnly(new Date().toISOString()));
        if (notify && EMAIL_FOR[ev] && X.hasEmail && X.canEmail) toast(await sendLifecycle(EMAIL_FOR[ev], j.id, portalLive && ownerish()));
        if (["on_the_way", "start_job", "complete_job"].includes(ev)) { // job status changed: refresh the whole job so versions stay in sync
          await A().route(); const c = document.getElementById("hh-clock"); if (c && c.scrollIntoView) c.scrollIntoView({ block: "start" });
          return;
        }
        paint();
      } catch (e) { err.textContent = errMsg(e); busy(btn, false); }
    }

    // ----- payment details + notes -----
    function detailsCard() {
      const f = {}; const canMoney = X.canMoney; const own = ownerish();
      const inp = (id, val) => { const i = h("input", { id, inputmode: "decimal", placeholder: "0.00", autocomplete: "off" }); i.value = val == null ? "" : val; return i; };
      if (canMoney) {
        f.paymentOwed = inp("pd-owed", dollars(X.paymentOwed)); f.paymentReceived = inp("pd-received", dollars(X.paymentReceived));
        f.bonus = inp("pd-bonus", dollars(X.bonus)); f.tip = inp("pd-tip", dollars(X.tip)); f.crewPay = inp("pd-crewpay", dollars(X.crewPay));
        f.paymentMethod = h("select", { id: "pd-method" }, [["", "Not set"], ["card", "Card"], ["cash", "Cash"], ["check", "Check"], ["other", "Other"]].map(([v, l]) => h("option", { value: v }, L(l))));
        f.paymentMethod.value = X.paymentMethod || "";
      }
      if (own) {
        f.frequency = h("select", { id: "pd-freq" }, Object.entries(FREQ_TXT).map(([v, l]) => h("option", { value: v }, L(l)))); f.frequency.value = X.frequency || "one_time";
        f.serviceType = h("input", { id: "pd-service", maxlength: 60, placeholder: j.service || L("Service type") }); f.serviceType.value = X.serviceType || "";
      }
      const members = ((A().ws() || {}).members || []).filter((m) => m.id !== j.assignedTo);
      const team = own && members.length ? h("div", { class: "checks hh2-team", id: "pd-team" }, members.map((m) => h("label", { class: "toggle" },
        h("input", { type: "checkbox", value: m.id, checked: (X.teammates || []).includes(m.id) }), m.name))) : null;
      if (X.canWrite) { f.internalNotes = h("textarea", { id: "pd-internal", maxlength: 4000, rows: 4, placeholder: L("Log internal notes about this job...") }); f.internalNotes.value = X.internalNotes || ""; }
      const snapshot = () => { const o = {}; for (const [k, el] of Object.entries(f)) o[k] = el.value; if (team) o.teammates = [...team.querySelectorAll("input:checked")].map((x) => x.value).sort().join(","); return o; };
      const start = snapshot();
      const save = h("button", { type: "button", class: "primary", id: "pd-save", disabled: true }, L("Save Changes"));
      const cancel = h("button", { type: "button", id: "pd-cancel", disabled: true }, L("Cancel"));
      const derr = inlineErr("pd-err");
      const bar = h("div", { class: "hh2-savebar", id: "pd-bar" }, cancel, save);
      const dirtyCheck = () => { const now = snapshot(); const d = Object.keys(now).some((k) => now[k] !== start[k]); save.disabled = !d; cancel.disabled = !d; bar.classList.toggle("dirty", d); };
      const card = h("section", { class: "hh2-card hh2-details", id: "hh-details" }, h("h2", {}, L("Job Details")));
      if (canMoney) card.append(h("h3", {}, L("Payment Details")),
        h("div", { class: "hh2-grid2" },
          h("label", { for: "pd-owed" }, L("Payment Owed"), f.paymentOwed), h("label", { for: "pd-received" }, L("Payment Received"), f.paymentReceived),
          h("label", { for: "pd-bonus" }, L("Bonus"), f.bonus), h("label", { for: "pd-tip" }, L("Tip"), f.tip),
          h("label", { for: "pd-crewpay" }, L("Crew Pay"), f.crewPay), h("label", { for: "pd-method" }, L("Payment Method"), f.paymentMethod)));
      if (own) {
        card.append(h("div", { class: "hh2-grid2" }, h("label", { for: "pd-freq" }, L("Frequency"), f.frequency), h("label", { for: "pd-service" }, L("Service Type"), f.serviceType)));
        if (team) card.append(h("h3", {}, L("Teammates")), team);
      }
      card.append(h("h3", {}, L("Customer Note")),
        h("p", { class: "small muted" }, L("Shown on the job summary. Edit it in Notes above.")),
        h("p", { class: "hh2-note wrap-any", id: "pd-customer-note" }, j.notes || L("No customer note.")));
      if (f.internalNotes) card.append(h("h3", {}, L("Internal Job Notes")), h("p", { class: "hh2-private small" }, "\ud83d\udd12 " + L("Crew only, never shown to customer")), f.internalNotes);
      else if (X.internalNotes) card.append(h("h3", {}, L("Internal Job Notes")), h("p", { class: "hh2-private small" }, "\ud83d\udd12 " + L("Crew only, never shown to customer")), h("p", { class: "wrap-any" }, X.internalNotes));
      if (!Object.keys(f).length && !team) return card;
      card.append(derr, bar);
      card.addEventListener("input", dirtyCheck); card.addEventListener("change", dirtyCheck);
      cancel.addEventListener("click", () => { for (const [k, el] of Object.entries(f)) el.value = start[k]; if (team) team.querySelectorAll("input").forEach((x) => { x.checked = start.teammates.split(",").includes(x.value); }); dirtyCheck(); derr.textContent = ""; });
      save.addEventListener("click", async () => {
        derr.textContent = ""; const now = snapshot(); const patch = {};
        try {
          for (const k of Object.keys(now)) if (now[k] !== start[k]) {
            if (["paymentOwed", "paymentReceived", "bonus", "tip", "crewPay"].includes(k)) patch[k] = centsIn(now[k]);
            else if (k === "teammates") patch.teammates = now.teammates ? now.teammates.split(",") : [];
            else patch[k] = now[k];
          }
        } catch (e) { derr.textContent = errMsg(e); return; }
        busy(save, true);
        try { X = await rpc("hh_job_details_save", { p_job: j.id, p_patch: patch }); toast(L("Changes saved")); paint(); }
        catch (e) { derr.textContent = errMsg(e); busy(save, false); }
      });
      return card;
    }

    // ----- checklist -----
    function checklistCard() {
      const items = X.checklist || []; const done = items.filter((i) => i.done).length;
      const cerr = inlineErr("cl-err");
      const run = async (args, btn) => { cerr.textContent = ""; if (btn) busy(btn, true, "\u2026");
        try { X.checklist = await rpc("hh_job_checklist_op", Object.assign({ p_job: j.id }, args)); paintSection("hh-checklist", checklistCard()); }
        catch (e) { cerr.textContent = errMsg(e); if (btn) busy(btn, false); } };
      const addIn = h("input", { id: "cl-add-in", maxlength: 160, placeholder: L("Add a checklist item"), autocomplete: "off", disabled: !X.canWrite });
      const addBtn = h("button", { type: "button", id: "cl-add", disabled: !X.canWrite, onclick: (e) => { const v = addIn.value.trim(); if (!v) { cerr.textContent = L("Type a checklist item"); return; } run({ p_op: "add", p_label: v }, e.currentTarget); } }, L("+ Add"));
      addIn.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addBtn.click(); } });
      const bar = h("div", { class: "hh2-progress", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(items.length || 0), "aria-valuenow": String(done) }, h("span", {}));
      bar.firstChild.style.width = (items.length ? Math.round(done * 100 / items.length) : 0) + "%";
      return h("section", { class: "hh2-card hh2-checklist", id: "hh-checklist" },
        h("h2", {}, L("Job Checklist")),
        h("p", { class: "small", id: "cl-progress" }, items.length ? done + " of " + items.length + " complete" : L("No checklist items yet.")), items.length ? bar : null,
        h("ul", { class: "hh2-cl", id: "cl-list" }, items.map((it) => {
          const cb = h("input", { type: "checkbox", id: "cl-" + it.id, checked: it.done, disabled: !X.canWrite });
          cb.addEventListener("change", () => run({ p_op: "toggle", p_item: it.id, p_done: cb.checked }));
          return h("li", { class: it.done ? "done" : "", "data-item": it.id }, h("label", { class: "toggle", for: "cl-" + it.id }, cb, h("span", { class: "wrap-any" }, it.label)),
            X.canWrite ? h("button", { type: "button", class: "hh2-del", "aria-label": L("Delete item") + " " + it.label, onclick: (e) => { if (window.confirm(L("Delete this checklist item?"))) run({ p_op: "delete", p_item: it.id }, e.currentTarget); } }, "\u00d7") : null);
        })),
        X.canWrite ? h("div", { class: "hh2-add-row" }, addIn, addBtn) : null,
        X.canWrite ? h("div", { class: "hh2-templates", id: "cl-templates" }, h("span", { class: "small muted" }, L("Starter templates") + ":"),
          [["standard", "Standard Service Checklist"], ["cleaning", "Cleaning Checklist"], ["repair", "Repair/Handyman Checklist"]].map(([k, lab]) =>
            h("button", { type: "button", class: "hh2-tpl", "data-template": k, onclick: (e) => run({ p_op: "template", p_template: k }, e.currentTarget) }, "+ " + L(lab)))) : null,
        cerr);
    }
    function paintSection(id, el) { const old = root.querySelector("#" + id); if (old) old.replaceWith(el); }

    // ----- media -----
    function mediaCard() {
      const media = X.media || []; const merr = inlineErr("media-err");
      const bucket = (kind, title, hint) => {
        const list = media.filter((m) => m.kind === kind);
        const fin = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp", id: "media-in-" + kind, class: "file", disabled: !X.canWrite });
        fin.addEventListener("change", async () => {
          const file = fin.files && fin.files[0]; fin.value = ""; if (!file) return; merr.textContent = "";
          if (!/^image\/(jpeg|png|webp)$/.test(file.type || "") || file.size > 15 * 1024 * 1024) { merr.textContent = L("JPG, PNG or WEBP under 15 MB"); return; }
          try { const dataUrl = await A().shrink(file); X = await uploadMedia(j, kind, dataUrl); toast(L("Photo added")); paintSection("hh-media", mediaCard()); }
          catch (e) { merr.textContent = errMsg(e); }
        });
        const grid = h("div", { class: "hh2-thumbs", "data-kind": kind });
        list.forEach((m) => {
          const img = h("img", { alt: title + " photo", class: "hh2-thumb", loading: "lazy" });
          loadThumb(m.path).then((src) => { if (src) img.src = src; else img.alt = L("Photo unavailable"); });
          grid.append(h("figure", { class: "hh2-fig", "data-media": m.id }, img,
            X.canWrite ? h("button", { type: "button", class: "hh2-del", "aria-label": L("Delete photo"), onclick: async (e) => {
              if (!window.confirm(L("Delete this photo?"))) return; busy(e.currentTarget, true, "\u2026");
              try { const r = await rpc("hh_job_media_delete", { p_job: j.id, p_kind: kind, p_id: m.id }); removeObject(r && r.path); X = r.extras; toast(L("Photo deleted")); paintSection("hh-media", mediaCard()); }
              catch (x) { merr.textContent = errMsg(x); busy(e.currentTarget, false); }
            } }, "\u00d7") : null));
        });
        return h("div", { class: "hh2-bucket hh2-b-" + kind, id: "media-" + kind },
          h("div", { class: "hh2-bucket-head" }, h("h3", {}, title + " (" + list.length + ")"),
            X.canWrite ? h("label", { class: "btn hh2-upload", for: "media-in-" + kind }, L("+ Upload"), fin) : null),
          h("p", { class: "small muted" }, hint),
          list.length ? grid : h("p", { class: "hh2-empty-s" }, L("No " + kind + " media uploaded for this job.")));
      };
      return h("section", { class: "hh2-card hh2-media", id: "hh-media" }, h("h2", {}, L("Job Media")),
        bucket("before", L("Before"), L("Shows on the customer job page.")),
        bucket("after", L("After"), L("Shows on the customer job page.")),
        bucket("other", L("Other"), "\ud83d\udd12 " + L("Crew only, never shown to customer.")), merr);
    }

    // ----- email activity + review request -----
    function emailCard() {
      const rows = X.emails || [];
      const rerr = inlineErr("rv-err");
      const canReview = X.hasEmail && (j.status === "done" || X.fieldStatus === "job_complete");
      return h("section", { class: "hh2-card hh2-emails", id: "hh-emails" }, h("h2", {}, L("Messages and Activity")),
        canReview ? h("button", { type: "button", class: "primary block", id: "rv-send", onclick: async (e) => {
          if (!window.confirm(L("Send the \"How did we do?\" follow-up email to this customer?"))) return;
          const b = e.currentTarget; busy(b, true, "\u2026"); rerr.textContent = "";
          toast(await sendLifecycle("review_request", j.id, portalLive)); busy(b, false); await load(false);
        } }, L("Send \"How Did We Do?\" Follow-Up")) : h("p", { class: "small muted" }, X.hasEmail ? L("The \"How did we do?\" follow-up unlocks when the job is complete.") : L("Add a customer email to send updates.")),
        rows.length ? h("ul", { class: "hh2-feed", id: "rv-feed" }, rows.map((r) => h("li", {}, h("span", { class: "hh2-mail-ico", "aria-hidden": "true" }, "\u2709"),
          h("div", {}, h("strong", {}, emailLabel(r.kind)), h("div", { class: "small muted" }, fmtClock(r.at) + " \u00b7 " + statusTxt(r.status)))))) : h("p", { class: "small muted" }, L("No emails sent for this job yet.")),
        rerr);
    }

    load(true);
    return root;
  }

  // ---------- storage helpers (same bucket and path rules as the existing photo upload) ----------
  async function uploadMedia(j, kind, dataUrl) {
    const S = A().server;
    const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ""));
    if (!m || dataUrl.length > 540000) throw new Error(L("Photo must be a JPEG/PNG under 400 KB"));
    const mid = rid("m_"); const ext = m[1] === "jpeg" ? "jpg" : m[1];
    const path = j.workspaceId + "/" + j.id + "/" + mid + "." + ext;
    const bin = atob(m[2]); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const s = await S._session(A().client.token);
    const r = await S._http("/storage/v1/object/job-photos/" + path, { method: "POST", headers: { apikey: S.key, Authorization: "Bearer " + s.a, "Content-Type": "image/" + m[1], "x-upsert": "false" }, body: bytes });
    if (!r.ok && r.status !== 409) throw new Error(r.status === 413 ? L("Photo is too big. Try again.") : L("Photo upload failed"));
    return rpc("hh_job_media_add", { p_job: j.id, p_kind: kind, p_path: path, p_mid: mid });
  }
  const thumbCache = new Map();
  async function loadThumb(path) {
    if (!path) return null;
    if (thumbCache.has(path)) return thumbCache.get(path);
    try {
      const S = A().server; const s = await S._session(A().client.token);
      const r = await S._http("/storage/v1/object/authenticated/job-photos/" + path.split("/").map(encodeURIComponent).join("/"), { headers: { apikey: S.key, Authorization: "Bearer " + s.a } });
      if (!r.ok) return null;
      const url = URL.createObjectURL(await r.blob()); thumbCache.set(path, url); return url;
    } catch (e) { return null; }
  }
  async function removeObject(path) {
    if (!path) return;
    try { const S = A().server; const s = await S._session(A().client.token);
      await S._http("/storage/v1/object/job-photos/" + path.split("/").map(encodeURIComponent).join("/"), { method: "DELETE", headers: { apikey: S.key, Authorization: "Bearer " + s.a } }); } catch (e) { /* the file is already unlinked from the job */ }
  }

  const EMAIL_TXT = { booking_received: "Your booking request was received", booking_confirmed: "Your booking is confirmed", arrival_update: "Arrival window update",
    on_the_way: "On the way", running_late: "Running late", job_completed: "Job complete", review_request: "How did we do?", crew_new_booking: "Crew booking alert" };
  const emailLabel = (k) => L(EMAIL_TXT[k] || k);
  const statusTxt = (s) => L(s === "sent" ? "Sent" : s === "skipped" ? "Logged, test address" : "Not delivered");

  // =====================================================================
  // 4a) Contacts directory
  // =====================================================================
  async function viewContacts() {
    const { h, show, back, inlineErr } = A();
    const err = inlineErr("ct-err");
    let data = { customers: [], leads: [], crew: [] };
    try { data = await rpc("hh_list_contacts", { p_ws: A().wsId() }) || data; } catch (e) { err.textContent = errMsg(e); }
    const all = [].concat(data.customers || [], data.leads || [], data.crew || []);
    let tab = "all", q = "";
    const tabs = h("div", { class: "hh2-seg hh2-tabs", id: "ct-tabs", role: "tablist" });
    const out = h("div", { class: "hh2-table hh2-contacts", id: "ct-list" });
    const count = h("p", { class: "count", id: "ct-count", "aria-live": "polite" });
    const search = h("input", { id: "ct-search", type: "search", placeholder: L("Search name, email, phone, address"), autocomplete: "off", "aria-label": L("Search contacts") });
    search.addEventListener("input", () => { q = search.value.trim().toLowerCase(); render(); });
    const TYPE = { customer: "Customer", lead: "Not booked yet", crew: "Crew" };
    const dash = () => h("span", { class: "muted" }, "-");
    function render() {
      const n = { all: all.length, customer: (data.customers || []).length, lead: (data.leads || []).length, crew: (data.crew || []).length };
      tabs.replaceChildren(...[["all", "All"], ["customer", "Customers"], ["lead", "Not booked yet"], ["crew", "Crew"]].map(([k, lab]) =>
        h("button", { type: "button", role: "tab", "aria-selected": String(tab === k), class: tab === k ? "on" : "", "data-tab": k, onclick: () => { tab = k; render(); } }, L(lab) + " (" + n[k] + ")")));
      const rows = all.filter((c) => (tab === "all" || c.type === tab) && (!q || [c.name, c.email, c.phone, String(c.phone || "").replace(/\D/g, ""), c.address].join(" ").toLowerCase().includes(q)));
      count.textContent = rows.length + (rows.length === 1 ? " contact" : " contacts");
      out.replaceChildren(
        h("div", { class: "hh2-tr hh2-th", "aria-hidden": "true" }, ["Name", "Email", "Phone", "Address", "City/State", "Jobs"].map((x) => h("div", {}, L(x)))),
        ...(rows.length ? rows.map((c) => { const tel = telHref(c.phone);
          return h("div", { class: "hh2-tr", "data-contact": c.id, "data-type": c.type },
            h("div", { class: "hh2-td-name" }, h("strong", { class: "wrap-any" }, c.name || L("No name")), h("span", { class: "hh2-type hh2-t-" + c.type }, L(TYPE[c.type]) + (c.role && c.role !== "crew" ? " \u00b7 " + c.role : ""))),
            h("div", { class: "wrap-any", "data-label": L("Email") }, c.email ? h("a", { href: "mailto:" + c.email }, c.email) : dash()),
            h("div", { "data-label": L("Phone") }, tel ? h("span", { class: "hh2-phone" }, h("span", {}, C().fmtDisplayPhone(c.phone) || c.phone),
              h("a", { class: "btn hh2-mini", href: "tel:" + tel, "aria-label": L("Call") + " " + c.name }, L("Call")), h("a", { class: "btn hh2-mini", href: "sms:" + tel, "aria-label": L("Text") + " " + c.name }, L("Text"))) : dash()),
            h("div", { class: "wrap-any", "data-label": L("Address") }, c.address ? mapLink(c.address, c.address) : dash()),
            h("div", { "data-label": L("City/State") }, cityState(c.address) || dash()),
            h("div", { "data-label": L("Jobs") }, String(c.jobCount || 0), c.jobId ? h("button", { type: "button", class: "link", onclick: () => A().go("#/job/" + encodeURIComponent(c.jobId)) }, L("Open")) : null));
        }) : [h("p", { class: "empty", id: "ct-empty" }, L("No contacts match."))]));
    }
    show(back(), h("h1", { id: "ct-title" }, L("Contacts")), err, tabs, search, count, out, A().bottomBar());
    wide(true); render();
  }

  // =====================================================================
  // 4b) Crew payouts
  // =====================================================================
  async function viewPayouts() {
    const { h, show, back, inlineErr, toast, busy } = A();
    const err = inlineErr("po-err");
    const t0 = todayStr(); const d0 = parseDay(t0);
    const firstOfMonth = dayStr(new Date(d0.getFullYear(), d0.getMonth(), 1, 12));
    const from = h("input", { type: "date", id: "po-from" }), to = h("input", { type: "date", id: "po-to" });
    from.value = firstOfMonth; to.value = t0;
    const out = h("div", { class: "hh2-table hh2-payouts", id: "po-list" });
    const presets = h("div", { class: "chips" },
      A().chip(L("This week"), false, { onclick: () => { const s = new Date(d0); s.setDate(d0.getDate() - d0.getDay()); from.value = dayStr(s); to.value = t0; load(); } }),
      A().chip(L("This month"), false, { onclick: () => { from.value = firstOfMonth; to.value = t0; load(); } }),
      A().chip(L("Last month"), false, { onclick: () => { from.value = dayStr(new Date(d0.getFullYear(), d0.getMonth() - 1, 1, 12)); to.value = dayStr(new Date(d0.getFullYear(), d0.getMonth(), 0, 12)); load(); } }));
    from.addEventListener("change", load); to.addEventListener("change", load);
    async function load() {
      err.textContent = "";
      let rows = [];
      try { rows = await rpc("hh_crew_payouts", { p_ws: A().wsId(), p_from: from.value, p_to: to.value }) || []; } catch (e) { err.textContent = errMsg(e); }
      const sum = (k) => rows.reduce((s, r) => s + (Number(r[k]) || 0), 0);
      out.replaceChildren(
        h("div", { class: "hh2-tr hh2-th", "aria-hidden": "true" }, ["Crew", "Owed Job Pay", "Owed Tips + Bonus", "Owed Total", "Paid Total", "Paid Jobs", "Mark Paid"].map((x) => h("div", {}, L(x)))),
        ...rows.map((r) => {
          const owed = (Number(r.owedJobPay) || 0) + (Number(r.owedTips) || 0); const allPaid = r.unpaidJobs === 0 && r.paidJobs > 0;
          return h("div", { class: "hh2-tr", "data-crew": r.userId },
            h("div", { class: "hh2-td-name" }, h("strong", { class: "wrap-any" }, r.name), h("span", { class: "small muted" }, r.jobs + " " + L("completed jobs"))),
            h("div", { "data-label": L("Owed Job Pay") }, money(r.owedJobPay, true)),
            h("div", { "data-label": L("Owed Tips + Bonus") }, money(r.owedTips, true)),
            h("div", { "data-label": L("Owed Total") }, h("strong", {}, money(owed, true))),
            h("div", { "data-label": L("Paid Total") }, money(r.paidTotal, true)),
            h("div", { "data-label": L("Paid Jobs") }, String(r.paidJobs)),
            h("div", { "data-label": L("Mark Paid") }, r.jobs ? h("button", { type: "button", class: allPaid ? "hh2-paid on" : "hh2-paid", "aria-pressed": String(allPaid), "data-markpaid": r.userId,
              onclick: async (e) => {
                const paid = !allPaid;
                if (!window.confirm(paid ? L("Mark every completed job for this crew member in this date range as paid?") : L("Mark these jobs as unpaid again?"))) return;
                busy(e.currentTarget, true, "\u2026");
                try { const res = await rpc("hh_crew_mark_paid", { p_ws: A().wsId(), p_user: r.userId, p_from: from.value, p_to: to.value, p_paid: paid }); toast((paid ? L("Marked paid") : L("Marked unpaid")) + " (" + (res && res.jobs) + ")"); load(); }
                catch (x) { err.textContent = errMsg(x); busy(e.currentTarget, false); }
              } }, allPaid ? "\u2713 " + L("Paid") : L("Mark paid")) : h("span", { class: "muted small" }, L("No jobs"))));
        }),
        rows.length ? h("div", { class: "hh2-tr hh2-tfoot" }, h("div", {}, h("strong", {}, L("Totals"))), h("div", { "data-label": L("Owed Job Pay") }, money(sum("owedJobPay"), true)),
          h("div", { "data-label": L("Owed Tips + Bonus") }, money(sum("owedTips"), true)), h("div", { "data-label": L("Owed Total") }, h("strong", {}, money(sum("owedJobPay") + sum("owedTips"), true))),
          h("div", { "data-label": L("Paid Total") }, money(sum("paidTotal"), true)), h("div", { "data-label": L("Paid Jobs") }, String(sum("paidJobs"))), h("div", {})) : h("p", { class: "empty" }, L("No crew yet.")));
    }
    show(back(), h("h1", { id: "po-title" }, L("Crew Payouts")),
      h("p", { class: "small muted" }, L("Completed jobs assigned to each crew member. Set Crew Pay and Tip on each job under Job Details.")),
      presets, h("div", { class: "row hh-window" }, h("label", { for: "po-from" }, L("From"), from), h("label", { for: "po-to" }, L("To"), to)), err, out, A().bottomBar());
    wide(true); load();
  }

  // =====================================================================
  // 4c) Email activity
  // =====================================================================
  async function viewMessages() {
    const { h, show, back, inlineErr, go } = A();
    const err = inlineErr("msg-err");
    let rows = [];
    try { rows = await rpc("hh_list_email_activity", { p_ws: A().wsId(), p_job: null }) || []; } catch (e) { err.textContent = errMsg(e); }
    show(back(), h("h1", { id: "msg-title" }, L("Messages and Activity")),
      h("p", { class: "small muted" }, L("Every customer email HandHop sends for you, latest first.")), err,
      rows.length ? h("ul", { class: "hh2-feed hh2-feed-big", id: "msg-list" }, rows.map((r) => h("li", { "data-mail": r.id },
        h("span", { class: "hh2-mail-ico", "aria-hidden": "true" }, "\u2709"),
        h("div", { class: "hh2-feed-main" }, h("strong", {}, emailLabel(r.kind)), h("div", { class: "small wrap-any" }, r.customerName ? r.customerName + " \u00b7 " + (r.subject || "") : (r.subject || "")),
          h("div", { class: "small muted" }, fmtClock(r.at) + " \u00b7 " + statusTxt(r.status))),
        r.jobId ? h("button", { type: "button", class: "link", onclick: () => go("#/job/" + encodeURIComponent(r.jobId)) }, L("Open job")) : null))) : h("p", { class: "empty", id: "msg-empty" }, L("No emails sent yet.")),
      A().bottomBar());
  }

  // =====================================================================
  // 4d) Notifications bell
  // =====================================================================
  const BELL_KEY = () => "hh-bell:" + (A().wsId() || "") + ":" + ((A().me() || {}).id || "");
  function bellRead() { try { const v = JSON.parse(kvGet(BELL_KEY()) || "{}"); return { before: Number(v.before) || 0, ids: Array.isArray(v.ids) ? v.ids : [] }; } catch (e) { return { before: 0, ids: [] }; } }
  function bellSave(r) { kvSet(BELL_KEY(), JSON.stringify({ before: r.before, ids: r.ids.slice(-300) })); }
  const isRead = (it, r) => new Date(it.at).getTime() <= r.before || r.ids.includes(it.id);
  let bellBox = null;
  function closeBell() { if (bellBox) { bellBox.remove(); bellBox = null; document.removeEventListener("click", bellOutside, true); document.removeEventListener("keydown", bellEsc); } }
  function bellOutside(e) { if (bellBox && !bellBox.contains(e.target) && !(e.target.closest && e.target.closest("#hh-bell"))) closeBell(); }
  function bellEsc(e) { if (e.key === "Escape") closeBell(); }
  function bellText(it) {
    if (it.kind === "booking") return { title: it.amount != null ? L("Cha-ching! Booking received for") + " " + money(it.amount, true) : L("Cha-ching! Booking received, custom quote"), sub: [it.name, it.service].filter(Boolean).join(" \u00b7 ") };
    if (it.kind === "completed") return { title: L("Job complete") + (it.amount ? " \u00b7 " + money(it.amount, true) : ""), sub: [it.name, it.service, it.by ? L("by") + " " + it.by : ""].filter(Boolean).join(" \u00b7 ") };
    return { title: L("Email") + ": " + emailLabel(it.emailKind) + (it.status === "sent" ? "" : " (" + statusTxt(it.status) + ")"), sub: it.name || it.subject || "" };
  }
  function bellButton() {
    const { h } = A();
    const badge = h("span", { class: "hh2-bell-badge", id: "bell-badge", hidden: true });
    const btn = h("button", { type: "button", class: "hh2-bell", id: "hh-bell", "aria-label": L("Notifications"), "aria-haspopup": "dialog",
      onclick: (e) => { e.stopPropagation(); if (bellBox) closeBell(); else openBell(btn); } }, A().svgIcon("bell"), badge);
    btn.items = [];
    btn.refresh = async () => {
      let items = [];
      try { items = await rpc("hh_bell_feed", { p_ws: A().wsId() }) || []; } catch (e) { items = []; }
      const r = bellRead(); const n = items.filter((i) => !isRead(i, r)).length;
      badge.textContent = n > 99 ? "99+" : String(n); badge.hidden = !n;
      btn.setAttribute("aria-label", L("Notifications") + (n ? " (" + n + " " + L("unread") + ")" : ""));
      btn.items = items;
    };
    btn.refresh();
    return btn;
  }
  function openBell(btn) {
    const { h, go } = A();
    closeBell();
    let tab = "all";
    const list = h("ul", { class: "hh2-bell-list", id: "bell-list" });
    const tabs = h("div", { class: "hh2-seg", role: "tablist" });
    function render() {
      const r = bellRead(); const items = btn.items || [];
      tabs.replaceChildren(...[["all", "All"], ["unread", "Unread"]].map(([k, lab]) => h("button", { type: "button", role: "tab", class: tab === k ? "on" : "", "aria-selected": String(tab === k), "data-bell-tab": k, onclick: (e) => { e.stopPropagation(); tab = k; render(); } }, L(lab))));
      const rows = items.filter((i) => tab === "all" || !isRead(i, r));
      list.replaceChildren(...(rows.length ? rows.map((it) => { const tx = bellText(it); const unread = !isRead(it, r);
        return h("li", { class: "hh2-bell-item hh2-k-" + it.kind + (unread ? " unread" : ""), "data-bell": it.id },
          h("button", { type: "button", onclick: () => { const rr = bellRead(); if (!rr.ids.includes(it.id)) rr.ids.push(it.id); bellSave(rr); closeBell(); btn.refresh();
            if (it.jobId) go("#/job/" + encodeURIComponent(it.jobId)); else if (it.kind === "booking") go("#/bookings"); else if (it.kind === "email") go("#/messages"); } },
            h("span", { class: "hh2-bell-dot", "aria-hidden": "true" }),
            h("span", { class: "hh2-bell-txt" }, h("strong", { class: "wrap-any" }, tx.title), h("span", { class: "small muted wrap-any" }, tx.sub), h("span", { class: "tiny muted" }, fmtClock(it.at)))));
      }) : [h("li", { class: "hh2-bell-empty" }, tab === "unread" ? L("You are all caught up.") : L("No notifications yet."))]));
    }
    bellBox = h("div", { class: "hh2-bell-box", id: "bell-box", role: "dialog", "aria-label": L("Notifications") },
      h("div", { class: "hh2-bell-head" }, h("strong", {}, L("Notifications")),
        h("button", { type: "button", class: "link", id: "bell-markall", onclick: (e) => { e.stopPropagation(); bellSave({ before: Date.now(), ids: [] }); render(); btn.refresh(); } }, L("Mark all as read"))),
      tabs, list);
    document.body.append(bellBox);
    const rc = btn.getBoundingClientRect();
    bellBox.style.top = Math.round(rc.bottom + (window.scrollY || 0) + 8) + "px";
    render();
    setTimeout(() => { document.addEventListener("click", bellOutside, true); document.addEventListener("keydown", bellEsc); }, 0);
  }

  // ---------- dashboard shortcuts ----------
  function dashButtons(icoWell) {
    const { h, go } = A();
    return [
      h("button", { id: "q-calendar", onclick: () => go("#/calendar") }, icoWell("slot", "q-well-sage"), h("span", { class: "q-label" }, L("Calendar"))),
      h("button", { id: "q-contacts", onclick: () => go("#/contacts") }, icoWell("leads", "q-well-slate"), h("span", { class: "q-label" }, L("Contacts"))),
      ownerish() ? h("button", { id: "q-messages", onclick: () => go("#/messages") }, icoWell("inbox", "q-well-terra"), h("span", { class: "q-label" }, L("Messages"))) : null,
      isOwner() ? h("button", { id: "q-payouts", onclick: () => go("#/payouts") }, icoWell("expense", "q-well-amber"), h("span", { class: "q-label" }, L("Crew Payouts"))) : null];
  }

  window.HHPhase2 = { viewCalendar, viewContacts, viewPayouts, viewMessages, jobPanel, bellButton, dashButtons, openJobDrawer, catOf, wide };
})();
