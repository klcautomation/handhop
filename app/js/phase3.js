/* HandHop Crew, Phase 3 add-ons:
   1) Sell the Empty Hour: publish a time-boxed neighborhood opening with a private share link (/slot/?t=...)
   2) Turn One Finished Job Into Two: a separate neighbor referral link for every completed job, plus a tracker
   Public pages only ever show the crew name, city / ZIP, day + window, scope and minimum price.
   All user data is placed with textContent (via h()), never innerHTML. */
(function () {
  "use strict";
  const TZ = "America/Kentucky/Louisville";
  const SITE = "https://handhop.klcautomation.net";
  const A = () => window.HHAppAPI;
  const L = (s, v) => { try { return A().t(s, v); } catch (e) { return s; } };
  const rpc = (fn, args) => A().server._rpc(A().client.token, fn, args || {});
  const rid = (p) => window.HHSync.rid(p || "m_");
  const ownerish = () => { const w = A().ws(); return !!w && (w.myRole === "owner" || w.myRole === "admin"); };
  const errMsg = (e) => (e && e.message) || L("Something went wrong. Try again.");
  const pad = (n) => String(n).padStart(2, "0");
  function money(c) { if (c == null || c === "") return ""; const n = Number(c) / 100; return "$" + n.toLocaleString("en-US", { minimumFractionDigits: Number(c) % 100 ? 2 : 0, maximumFractionDigits: 2 }); }
  function todayStr() { try { return window.HHCore.louDay(Date.now()); } catch (e) { const d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); } }
  function dayLabel(s) { const [y, m, d] = String(s).split("-").map(Number); return new Date(y, m - 1, d, 12).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }); }
  function shortDay(s) { const [y, m, d] = String(s).split("-").map(Number); return new Date(y, m - 1, d, 12).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }); }
  function crewName(x) { return (x && x.crew) || L("our crew"); }
  async function copy(text, okMsg) {
    let ok = false;
    try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); ok = true; } } catch (e) { ok = false; }
    if (!ok) {
      const ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.className = "hh3-offscreen";
      document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      ta.remove();
    }
    A().toast(ok ? okMsg : L("Copy did not work. Press and hold the link to copy it."));
    return ok;
  }
  async function share(title, text, url) {
    if (navigator.share) { try { await navigator.share({ title, text, url }); return; } catch (e) { if (e && e.name === "AbortError") return; } }
    await copy(text ? text + " " + url : url, L("Link copied"));
  }
  const slotUrl = (s) => SITE + "/slot/?t=" + encodeURIComponent(s.token);
  function slotText(s) {
    const where = [s.city, s.zip].filter(Boolean).join(" ");
    return L("Hi! {crew} is already working in {where} on {day}, {window}. We have one opening for {scope}{price}. First to book gets it:", {
      crew: crewName(s), where, day: shortDay(s.date), window: s.window, scope: s.scope,
      price: s.minPriceCents ? " (" + L("from") + " " + money(s.minPriceCents) + ")" : "" }) + " " + slotUrl(s);
  }
  const STATUS_TXT = { open: "Open", claimed: "Claimed", expired: "Expired" };

  // =====================================================================
  // 1) Sell the Empty Hour
  // =====================================================================
  async function viewSell(preDay) {
    const { h, show, back, inlineErr, busy, go } = A();
    if (!ownerish()) return go("#/");
    const err = inlineErr("se-err");
    const day = /^\d{4}-\d{2}-\d{2}$/.test(preDay || "") && preDay >= todayStr() ? preDay : todayStr();
    const f = {
      date: h("input", { id: "se-date", type: "date", required: true, value: day, min: todayStr() }),
      start: h("input", { id: "se-start", type: "time", required: true, value: "14:00", step: 900 }),
      minutes: h("select", { id: "se-minutes" }, [[30, "30 min"], [60, "1 hour"], [90, "1.5 hours"], [120, "2 hours"], [180, "3 hours"], [240, "4 hours"]].map(([v, t]) => h("option", { value: v, selected: v === 60 }, L(t)))),
      zip: h("input", { id: "se-zip", inputmode: "numeric", maxlength: 5, placeholder: "47130", autocomplete: "off" }),
      city: h("input", { id: "se-city", maxlength: 40, placeholder: L("Jeffersonville"), autocomplete: "off" }),
      scope: h("input", { id: "se-scope", maxlength: 80, required: true, placeholder: L("Gutter cleaning, small repairs, yard cleanup"), autocomplete: "off" }),
      price: h("input", { id: "se-price", inputmode: "decimal", maxlength: 10, placeholder: "150", autocomplete: "off" })
    };
    const list = h("div", { id: "se-list", class: "hh3-slots" }, h("p", { class: "small muted" }, L("Loading openings\u2026")));
    const submit = h("button", { type: "submit", class: "primary block", id: "se-submit" }, L("Publish Opening"));
    const form = h("form", { id: "se-form", class: "hh2-card hh3-form", novalidate: true },
      h("h2", {}, L("Sell an Empty Hour")),
      h("p", { class: "small muted" }, L("Already working nearby with a gap in your day? Share one opening with neighbors. The first homeowner to claim it is booked straight onto your schedule.")),
      h("div", { class: "hh3-grid" },
        h("label", { for: "se-date" }, L("Day"), f.date), h("label", { for: "se-start" }, L("Start time"), f.start),
        h("label", { for: "se-minutes" }, L("Length"), f.minutes), h("label", { for: "se-zip" }, L("ZIP"), f.zip),
        h("label", { for: "se-city" }, L("City or neighborhood"), f.city), h("label", { for: "se-price" }, L("Minimum price (optional)"), f.price)),
      h("label", { for: "se-scope" }, L("What work fits this opening?"), f.scope),
      h("p", { class: "small muted" }, "\ud83d\udd12 " + L("The share page shows only your business name, the city or ZIP, the time and the work. Never a past customer's name, address, or photos.")),
      err, submit);
    form.addEventListener("submit", async (e) => {
      e.preventDefault(); err.textContent = "";
      const price = String(f.price.value || "").trim().replace(/[$,]/g, "");
      if (price && !/^\d{1,7}(\.\d{1,2})?$/.test(price)) { err.textContent = L("Minimum price must look like 150 or 150.50"); return; }
      busy(submit, true, L("Publishing\u2026"));
      try {
        const s = await rpc("hh_sell_empty_hour", { ws: A().wsId(), mid: rid("se_"), input: {
          date: f.date.value, start: f.start.value, minutes: f.minutes.value, zip: f.zip.value.trim(), city: f.city.value.trim(),
          scope: f.scope.value.trim(), minPrice: price } });
        A().toast(L("Opening published. Copy the link and send it to neighbors."));
        f.scope.value = ""; await loadList(s && s.id);
      } catch (x) { err.textContent = errMsg(x); }
      busy(submit, false);
    });

    async function loadList(focusId) {
      let rows = [];
      try { rows = await rpc("hh_list_sell_slots", { ws: A().wsId() }) || []; } catch (x) { list.replaceChildren(h("p", { class: "err" }, errMsg(x))); return; }
      if (!rows.length) { list.replaceChildren(h("p", { class: "empty", id: "se-empty" }, L("No openings yet. Publish one above."))); return; }
      list.replaceChildren(...rows.map((s) => slotCard(s, focusId)));
    }
    function slotCard(s, focusId) {
      const where = [s.city, s.zip].filter(Boolean).join(" ");
      const open = s.status === "open";
      const card = h("article", { class: "hh2-card hh3-slot hh3-st-" + s.status + (s.id === focusId ? " hh3-focus" : ""), "data-slot": s.id },
        h("div", { class: "hh3-slot-top" },
          h("strong", {}, shortDay(s.date) + " \u00b7 " + s.window),
          h("span", { class: "hh3-badge hh3-b-" + s.status }, L(STATUS_TXT[s.status] || s.status))),
        h("p", { class: "hh3-slot-meta" }, [where, s.scope, s.minPriceCents ? L("from") + " " + money(s.minPriceCents) : ""].filter(Boolean).join(" \u00b7 ")),
        open ? h("div", { class: "hh3-actions" },
          h("button", { type: "button", class: "primary", "data-act": "copy-link", onclick: () => copy(slotUrl(s), L("Share link copied")) }, L("Copy Share Link")),
          h("button", { type: "button", "data-act": "copy-text", onclick: () => copy(slotText(s), L("Text message copied")) }, L("Copy Ready-to-Text Message")),
          h("a", { class: "btn", href: slotUrl(s), target: "_blank", rel: "noopener noreferrer" }, L("Preview page")),
          h("button", { type: "button", class: "hh3-quiet", "data-act": "close", onclick: async (e) => {
            if (!window.confirm(L("Close this opening? The share link will stop taking claims."))) return;
            busy(e.currentTarget, true, "\u2026");
            try { await rpc("hh_close_sell_slot", { ws: A().wsId(), slot: s.id }); A().toast(L("Opening closed")); } catch (x) { A().toast(errMsg(x)); }
            await loadList();
          } }, L("Close opening"))) : null,
        s.status === "claimed" && s.claimedJobId ? h("button", { type: "button", class: "primary", "data-act": "open-job", onclick: () => go("#/job/" + encodeURIComponent(s.claimedJobId)) },
          L("Open booked job")) : null);
      return card;
    }
    show(back(), h("h1", { id: "se-title" }, L("Sell an Empty Hour")), form, h("h2", { class: "hh3-sub" }, L("Your openings")), list, A().bottomBar());
    loadList();
  }

  function sellButton(day, id) {
    const { h, go } = A();
    if (!ownerish()) return null;
    return h("button", { type: "button", class: "hh3-sell", id: id || "cal-sell", onclick: () => go("#/sell" + (day ? "/" + day : "")) }, L("+ Sell Empty Hour"));
  }

  // =====================================================================
  // 4) Neighbor referral link (job card) + tracker
  // =====================================================================
  function referralCard(j) {
    const { h } = A();
    const box = h("section", { class: "hh2-card hh3-ref", id: "hh-referral" }, h("h2", {}, L("Neighbor Referral Link")), h("p", { class: "small muted" }, L("Loading\u2026")));
    (async () => {
      let r;
      try { r = await rpc("hh_job_referral", { p_job: j.id }); } catch (e) { box.replaceChildren(h("h2", {}, L("Neighbor Referral Link")), h("p", { class: "err" }, errMsg(e))); return; }
      if (!r || !r.available) {
        box.replaceChildren(h("h2", {}, L("Neighbor Referral Link")), h("p", { class: "small muted", id: "ref-off" },
          r && r.reason === "booking_off" ? L("Turn on online booking to get a neighbor link for finished jobs.") : L("The neighbor link unlocks when this job is complete.")));
        return;
      }
      const st = r.stats || {};
      const msg = L("Know a neighbor who wants the same work? {crew} can do it for them too. Book here:", { crew: crewName(r) });
      box.replaceChildren(h("h2", {}, L("Neighbor Referral Link")),
        h("p", { class: "small" }, L("Know a neighbor who wants the same work? Share this link. It opens your booking page with this service picked and never shows this customer's name, address, or photos.")),
        h("div", { class: "hh3-actions" },
          h("button", { type: "button", class: "primary", id: "ref-copy", onclick: () => copy(r.url, L("Neighbor link copied")) }, L("Copy Neighbor Link")),
          h("button", { type: "button", id: "ref-text", onclick: () => copy(msg + " " + r.url, L("Text message copied")) }, L("Copy Ready-to-Text Message")),
          h("button", { type: "button", id: "ref-share", onclick: () => share(L("Book {crew}", { crew: crewName(r) }), msg, r.url) }, L("Share"))),
        h("div", { class: "hh3-stats", id: "ref-stats" },
          stat(L("Requests"), st.requests || 0, "ref-req"), stat(L("Booked jobs"), st.booked || 0, "ref-booked"),
          st.collectedCents != null ? stat(L("Collected"), money(st.collectedCents || 0) || "$0", "ref-cash") : null));
    })();
    return box;
  }
  function stat(label, value, id) { const { h } = A(); return h("div", { class: "hh3-stat", id }, h("strong", {}, String(value)), h("span", {}, label)); }

  async function viewReferrals() {
    const { h, show, back, go } = A();
    if (!ownerish()) return go("#/");
    const out = h("div", { id: "rf-list" }, h("p", { class: "small muted" }, L("Loading\u2026")));
    const totals = h("div", { class: "hh3-stats hh3-totals", id: "rf-totals" });
    show(back(), h("h1", { id: "rf-title" }, L("Neighbor Referrals")),
      h("p", { class: "small muted" }, L("Every completed job gets its own neighbor link. Here is what those links brought in.")), totals, out, A().bottomBar());
    let res;
    try { res = await rpc("hh_referral_summary", { p_ws: A().wsId() }); } catch (e) { out.replaceChildren(h("p", { class: "err" }, errMsg(e))); return; }
    const t = (res && res.totals) || {};
    totals.replaceChildren(stat(L("Links shared"), t.links || 0, "rf-links"), stat(L("Requests"), t.requests || 0, "rf-req"),
      stat(L("Booked jobs"), t.booked || 0, "rf-booked"), stat(L("Collected"), money(t.collectedCents || 0) || "$0", "rf-cash"));
    const rows = (res && res.rows) || [];
    if (!rows.length) { out.replaceChildren(h("p", { class: "empty", id: "rf-empty" }, L("No neighbor links yet. Finish a job and share its link from the job card."))); return; }
    out.replaceChildren(h("div", { class: "hh2-table hh3-rtable" },
      h("div", { class: "hh2-tr hh2-th", "aria-hidden": "true" }, ["Job", "Requests", "Booked", "Collected", ""].map((x) => h("div", {}, L(x)))),
      ...rows.map((r) => h("div", { class: "hh2-tr", "data-job": r.jobId },
        h("div", {}, h("strong", {}, r.customer || L("Customer")), h("div", { class: "small muted" }, [r.service, r.date ? shortDay(r.date) : ""].filter(Boolean).join(" \u00b7 "))),
        h("div", { "data-label": L("Requests") }, String(r.requests || 0)),
        h("div", { "data-label": L("Booked") }, String(r.booked || 0)),
        h("div", { "data-label": L("Collected") }, money(r.collectedCents || 0) || "$0"),
        h("div", {}, h("button", { type: "button", onclick: () => go("#/job/" + encodeURIComponent(r.jobId)) }, L("Open job")))))));
  }

  function dashButtons(icoWell) {
    const { h, go } = A();
    if (!ownerish()) return [];
    return [
      h("button", { id: "q-sell", onclick: () => go("#/sell") }, icoWell("slot", "q-well-terra"), h("span", { class: "q-label" }, L("Sell Empty Hour"))),
      h("button", { id: "q-referrals", onclick: () => go("#/referrals") }, icoWell("leads", "q-well-sage"), h("span", { class: "q-label" }, L("Neighbor Referrals")))];
  }

  window.HHPhase3 = { viewSell, viewReferrals, sellButton, referralCard, dashButtons };
})();
