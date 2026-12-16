/* HandHop Crew: mode switcher, Owner Stats & Issues (platform owner only), and the Online Booking ON/OFF setting.
   The server decides everything: workspace switching only lists memberships the server returned for this login,
   platform stats come from hh_owner_stats_issues (rejects anyone but the platform owner), and only a workspace
   owner/admin can change online booking (hh_set_booking_enabled). All text goes in with textContent via h(). */
(function () {
  "use strict";
  const SITE = "https://handhop.klcautomation.net";
  const APP_VERSION = "20261216f";   // keep equal to the ?v= cache-bust and the app/sw.js VERSION prefix
  const A = () => window.HHAppAPI;
  const L = (s, v) => { try { return A().t(s, v); } catch (e) { return s; } };
  const rpc = (fn, args) => A().server._rpc(A().client.token, fn, args || {});
  const errMsg = (e) => (e && e.message) || L("Something went wrong. Try again.");
  const KLC_DEMO = "b0000000-0000-4000-8000-0000000000a3";
  const ROLE = { owner: "Owner", admin: "Admin", crew: "Crew" };
  const ownerish = () => { const w = A().ws(); return !!w && (w.myRole === "owner" || w.myRole === "admin"); };

  function modeLabel(m, me) {
    if (me && me.platformAdmin && m.workspaceId === KLC_DEMO) return L("HandHop Owner + Stats");
    const name = String(m.workspaceName || "").replace(/^TEST - /, "").replace(/ \(synthetic\)$/, "").trim() || L("Workspace");
    const role = L(ROLE[m.role] || m.role || "");
    return role ? name + " · " + role : name;
  }

  // Segmented mode switcher for people who belong to more than one workspace. Hidden for everyone else.
  function switcher() {
    const { h } = A(); const me = A().me(); const cur = A().wsId();
    if (!me || !me.memberships || me.memberships.length < 2) return null;
    const list = me.memberships.slice().sort((a, b) => (a.workspaceId === KLC_DEMO ? -1 : b.workspaceId === KLC_DEMO ? 1 : 0));
    return h("div", { class: "hh-mode", id: "mode-switch", role: "group", "aria-label": L("Switch mode") },
      list.map((m) => h("button", { type: "button", class: "hh-mode-btn" + (m.workspaceId === cur ? " on" : ""), "data-ws": m.workspaceId,
        "aria-pressed": String(m.workspaceId === cur),
        onclick: () => { if (m.workspaceId !== cur) A().switchWs(m.workspaceId); } }, modeLabel(m, me))));
  }

  // ---------- Owner Stats & Issues ----------
  function issueRows(i) {
    const rows = [];
    const add = (n, text, level) => { if (n) rows.push({ text: text.replace("{n}", n), level: level || "warn" }); };
    add(i.emailFailed7d, L("{n} customer emails failed to send this week"), "bad");
    add(i.emailSkipped7d, L("{n} customer emails were skipped this week"));
    add(i.pendingBookings, L("{n} booking requests waiting more than 24 hours"), "bad");
    add(i.staleRequests, L("{n} homeowner job requests waiting more than 48 hours"), "bad");
    add(i.expiredSlots, L("{n} empty-hour openings expired without a booking (last 14 days)"));
    if (i.stripeErrors30d) rows.push({ text: L("{n} Stripe webhook events did not match a workspace (30 days)").replace("{n}", i.stripeErrors30d) + (i.stripeLastError ? ". " + L("Last") + ": " + i.stripeLastError : ""), level: "warn" });
    (i.setupIncomplete || []).forEach((n) => rows.push({ text: n + ": " + L("booking is on but services, hours or the booking link are missing"), level: "bad" }));
    (i.bookingOff || []).forEach((n) => rows.push({ text: n + ": " + L("online booking is off"), level: "info" }));
    return rows;
  }
  function statTile(n, label, id) {
    const { h } = A();
    return h("div", { class: "hh-stat", id: "st-" + id }, h("b", {}, String(n == null ? 0 : n)), h("span", {}, label));
  }
  function fmtWhen(iso) {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleString("en-US", {
        timeZone: "America/New_York",
        weekday: "short", month: "short", day: "numeric", year: "numeric",
        hour: "numeric", minute: "2-digit", timeZoneName: "short"
      });
    } catch (e) { return String(iso); }
  }
  function telHref(phone) {
    const d = String(phone || "").replace(/[^\d+]/g, "");
    return d ? "tel:" + d : "";
  }
  function metaLine(label, value) {
    const { h } = A();
    if (value == null || value === "") return null;
    return h("div", { class: "hh-growth-meta" }, label + ": " + value);
  }
  function customerRow(row) {
    const { h } = A();
    const phone = row && row.phone;
    const email = row && row.email;
    const tel = telHref(phone);
    const bits = [];
    if (tel) bits.push(h("a", { href: tel, class: "hh-growth-link" }, phone));
    if (email) bits.push(h("a", { href: "mailto:" + email, class: "hh-growth-link" }, email));
    const wsSrc = [row && row.workspace, row && row.source].filter(Boolean).join(" · ");
    const job = row && row.status;
    return h("article", { class: "hh-growth-item" },
      h("strong", {}, (row && row.name) || L("Customer")),
      bits.length ? h("div", { class: "hh-growth-links" }, bits) : null,
      metaLine(L("Address"), row && row.address),
      wsSrc ? h("div", { class: "hh-growth-meta" }, L("Workspace") + " / " + L("Source") + ": " + wsSrc) : null,
      job ? h("div", { class: "hh-growth-meta" }, L("Job / Status") + ": " + job) : null,
      metaLine(L("Date"), fmtWhen(row && row.seen_at)));
  }
  function contractorRow(row) {
    const { h } = A();
    const email = row && row.email;
    return h("article", { class: "hh-growth-item" },
      h("strong", {}, (row && row.name) || L("Workspace")),
      email ? h("div", { class: "hh-growth-links" }, h("a", { href: "mailto:" + email, class: "hh-growth-link" }, L("Owner email") + ": " + email)) : null,
      metaLine(L("Booking slug"), row && row.booking_slug),
      row && row.member_count != null ? h("div", { class: "hh-growth-meta" }, L("Team count") + ": " + String(row.member_count)) : null,
      metaLine(L("Signed up"), fmtWhen(row && row.created_at)));
  }
  function growthCard(s, details) {
    const { h } = A();
    s = s || {};
    details = details || {};
    const boxes = {
      "today-cust": { n: s.new_customers_today || 0, kind: "customers", title: L("Today (Daily)") + " · " + L("New customers"), rows: details.customers_today || [] },
      "today-crew": { n: s.new_contractors_today || 0, kind: "contractors", title: L("Today (Daily)") + " · " + L("New contractors"), rows: details.contractors_today || [] },
      "week-cust": { n: s.new_customers_week || 0, kind: "customers", title: L("Last 7 days (Weekly)") + " · " + L("New customers"), rows: details.customers_week || [] },
      "week-crew": { n: s.new_contractors_week || 0, kind: "contractors", title: L("Last 7 days (Weekly)") + " · " + L("New contractors"), rows: details.contractors_week || [] }
    };
    const any = Object.keys(boxes).some((k) => boxes[k].n > 0);
    let selected = boxes["week-cust"].n > 0 ? "week-cust"
      : boxes["week-crew"].n > 0 ? "week-crew"
      : boxes["today-cust"].n > 0 ? "today-cust"
      : boxes["today-crew"].n > 0 ? "today-crew"
      : "";
    const tiles = {};
    const drawer = h("div", { class: "hh-growth-drawer", id: "growth-details" });
    const hint = h("p", { class: "small muted hh-growth-tap", id: "growth-tap-hint" });
    function paint() {
      Object.keys(tiles).forEach((id) => {
        const el = tiles[id];
        const on = selected === id;
        el.className = "hh-stat hh-growth-tile" + (boxes[id].n > 0 ? " has-detail" : "") + (on ? " on" : "");
        el.setAttribute("aria-pressed", String(on));
        el.setAttribute("aria-expanded", String(on));
      });
      hint.textContent = any ? L("Tap any box above to see details") : "";
      hint.hidden = !any;
      if (!selected || !boxes[selected]) {
        drawer.replaceChildren();
        drawer.hidden = true;
        return;
      }
      const box = boxes[selected];
      const empty = box.kind === "customers" ? L("No new customers in this period.") : L("No new contractors in this period.");
      const list = (box.rows || []).map((row) => box.kind === "customers" ? customerRow(row) : contractorRow(row));
      drawer.hidden = false;
      drawer.replaceChildren(
        h("h3", { class: "hh-growth-drawer-title", id: "growth-details-title" }, box.title),
        list.length ? h("div", { class: "hh-growth-list" }, list) : h("p", { class: "small muted" }, empty)
      );
    }
    function pick(id) {
      selected = selected === id ? "" : id;
      paint();
    }
    function tile(n, label, id) {
      const count = n == null ? 0 : n;
      const btn = h("button", {
        type: "button",
        class: "hh-stat hh-growth-tile",
        id: "st-" + id,
        "aria-pressed": "false",
        "aria-expanded": "false",
        "aria-controls": "growth-details",
        onclick: () => pick(id)
      },
        h("b", {}, String(count)),
        h("span", {}, label),
        count > 0 ? h("em", { class: "hh-growth-hint" }, L("Tap for details")) : null
      );
      tiles[id] = btn;
      return btn;
    }
    const row = (title, cust, crew, id) => h("div", { class: "hh-growth-row", id: "growth-" + id },
      h("h3", {}, title),
      h("div", { class: "hh-growth-nums" },
        tile(cust, L("New customers"), id + "-cust"),
        tile(crew, L("New contractors"), id + "-crew")));
    const card = h("section", { class: "hh2-card hh-growth-card", id: "owner-growth" },
      h("h2", {}, L("New Growth (Daily & Weekly)")),
      row(L("Today (Daily)"), s.new_customers_today, s.new_contractors_today, "today"),
      row(L("Last 7 days (Weekly)"), s.new_customers_week, s.new_contractors_week, "week"),
      hint, drawer);
    paint();
    return card;
  }
  function statTiles(s) {
    const { h } = A();
    return h("div", { class: "hh-stats" },
      statTile(s.workspaces, L("Contractor workspaces"), "ws"), statTile(s.users, L("Active users"), "users"), statTile(s.signups7d, L("Signups, 7 days"), "signups"),
      statTile(s.jobs, L("Total jobs"), "jobs"), statTile(s.bookingRequests, L("Booking requests"), "bookings"), statTile(s.openSlots, L("Open empty hours"), "slots"),
      statTile(s.neighborLinks, L("Neighbor links"), "ref"), statTile(s.neighborBookings, L("Neighbor bookings"), "refb"), statTile(s.reviews, L("Reviews"), "reviews"));
  }
  // Compact strip on the dashboard: one tap to the full view. Removes itself for anyone the server rejects.
  function ownerStrip() {
    const { h, go } = A(); const me = A().me();
    if (!me || !me.platformAdmin) return null;
    const label = h("span", { class: "hh-owner-strip-txt" }, L("Owner Stats & Issues"));
    const badge = h("span", { class: "hh-owner-badge", id: "owner-issues-badge" }, "…");
    const el = h("button", { type: "button", class: "hh-owner-strip", id: "owner-strip", onclick: () => go("#/owner") }, label, badge);
    rpc("hh_owner_stats_issues").then((r) => {
      const bad = issueRows((r && r.issues) || {}).filter((x) => x.level !== "info").length;
      badge.textContent = bad ? L(bad === 1 ? "{n} issue" : "{n} issues", { n: bad }).replace("{n}", bad) : L("All clear");
      badge.className = "hh-owner-badge " + (bad ? "warn" : "ok");
    }).catch(() => el.remove());
    return el;
  }
  // ---------- People: plain counts of Customers and Contractors, names fold open behind each number (platform owner only) ----------
  // Data comes from hh_owner_people (server rejects anyone but the platform owner). Test rows are counted but never listed.
  const DASH = "-";
  const dash = (v) => (v == null || String(v).trim() === "" ? DASH : String(v));
  function langTag() { try { return window.HH_I18N.getLang() === "es" ? "es-US" : "en-US"; } catch (e) { return "en-US"; } }
  function fmtDay(iso) {
    if (!iso) return DASH;
    try { return new Date(iso).toLocaleDateString(langTag(), { timeZone: "America/Louisville", month: "short", day: "numeric", year: "numeric" }); }
    catch (e) { return DASH; }
  }
  function phoneDigits(phone) {
    let d = String(phone || "").replace(/\D/g, "");
    if (d.length === 11 && d.charAt(0) === "1") d = d.slice(1);
    return d.length === 10 ? "+1" + d : d.length >= 7 ? d : "";
  }
  const PLAN_LABEL = { "founder-pilot": "Founder pilot", "internal": "Internal", "crew-99": "Crew plan" };
  const SUB_LABEL = { trialing: "Trial", active: "Subscription active", past_due: "Past due", canceled: "Canceled", unpaid: "Unpaid", incomplete: "Incomplete" };
  function planText(c) {
    const bits = [];
    if (c.plan) bits.push(L(PLAN_LABEL[c.plan] || c.plan));
    if (c.founder) bits.push(L("Founder"));
    bits.push(c.subscription_status ? L(SUB_LABEL[c.subscription_status] || c.subscription_status) : L("No subscription yet"));
    return bits.join(" · ");
  }
  function peopleLine(label, valueNode) {
    const { h } = A();
    return h("div", { class: "hh-people-line" }, h("span", { class: "hh-people-k" }, label), h("span", { class: "hh-people-v" }, valueNode));
  }
  function contactLinks(row) {
    const { h } = A();
    const tel = phoneDigits(row.phone);
    const phoneNode = tel
      ? h("span", { class: "hh-people-actions" },
          h("a", { href: "tel:" + tel, class: "hh-people-btn" }, L("Call") + " " + row.phone),
          h("a", { href: "sms:" + tel, class: "hh-people-btn" }, L("Text")))
      : DASH;
    const mail = row.email ? h("a", { href: "mailto:" + row.email, class: "hh-people-btn" }, row.email) : DASH;
    return [peopleLine(L("Phone"), phoneNode), peopleLine(L("Email"), mail)];
  }
  function personRow(kind, row) {
    const { h } = A();
    row = row || {};
    const crew = kind === "contractors";
    const title = crew ? (row.business || row.name || L("No name")) : (row.name || L("No name"));
    const lines = [];
    if (crew && row.name && row.business && row.name !== row.business) lines.push(peopleLine(L("Name"), row.name));
    contactLinks(row).forEach((x) => lines.push(x));
    lines.push(peopleLine(L("Town / area"), dash(row.area)));
    lines.push(peopleLine(L("Signed up"), fmtDay(crew ? row.created_at : row.seen_at)));
    if (crew) {
      lines.push(peopleLine(L("Trade"), dash(row.trade)));
      lines.push(peopleLine(L("Plan"), planText(row)));
      if (row.trial_ends_at) lines.push(peopleLine(L("Trial ends"), fmtDay(row.trial_ends_at)));
    } else {
      lines.push(peopleLine(L("Source"), dash(row.source)));
      if (row.status) lines.push(peopleLine(L("Job / Status"), row.status));
    }
    return h("details", { class: "hh-person" },
      h("summary", {}, h("span", { class: "hh-person-name" }, title), h("span", { class: "hh-person-date" }, fmtDay(crew ? row.created_at : row.seen_at))),
      h("div", { class: "hh-person-body" }, lines));
  }
  function buildPeople(card, data) {
    const { h } = A();
    const cust = (data && data.customers) || { count: 0, rows: [] };
    const crew = (data && data.contractors) || { count: 0, rows: [] };
    const ex = (data && data.excluded) || {};
    const sets = {
      customers: { n: cust.count || 0, label: L("Customers"), rows: cust.rows || [] },
      contractors: { n: crew.count || 0, label: L("Contractors"), rows: crew.rows || [] }
    };
    let open = "";
    const tiles = {}, panels = {};
    const paint = () => {
      Object.keys(sets).forEach((k) => {
        const on = open === k;
        tiles[k].className = "hh-stat hh-people-tile" + (on ? " on" : "");
        tiles[k].setAttribute("aria-expanded", String(on));
        panels[k].hidden = !on;
      });
    };
    const mkTile = (k) => {
      const s = sets[k];
      tiles[k] = h("button", { type: "button", class: "hh-stat hh-people-tile", id: "people-tile-" + k, "aria-expanded": "false", "aria-controls": "people-panel-" + k,
        onclick: () => { open = open === k ? "" : k; paint(); } },
        h("b", {}, String(s.n)), h("span", {}, s.label));
      panels[k] = h("div", { class: "hh-people-panel", id: "people-panel-" + k, role: "region", "aria-label": s.label, hidden: true },
        s.rows.length
          ? [h("p", { class: "small muted" }, L("Newest first")), s.rows.map((r) => personRow(k, r))]
          : h("p", { class: "small muted" }, L("Nobody here yet.")));
      return tiles[k];
    };
    const notes = [];
    if (ex.customersTest) notes.push(L("{n} test customers left out", { n: ex.customersTest }));
    if (ex.customersImported) notes.push(L("{n} imported leads left out (not HandHop sign-ups)", { n: ex.customersImported }));
    if (ex.contractorsTest) notes.push(L("{n} test contractors left out", { n: ex.contractorsTest }));
    card.replaceChildren(...[
      h("h2", {}, L("Customers and Contractors")),
      h("p", { class: "small muted" }, L("Only you can see this. Tap a number to see names and contact info.")),
      h("div", { class: "hh-people-nums" }, mkTile("customers"), mkTile("contractors")),
      panels.customers, panels.contractors,
      notes.length ? h("p", { class: "small muted hh-people-note", id: "people-note" }, notes.join(" · ")) : null].filter(Boolean));
    paint();
  }
  // opts.data lets a test render the card from a prepared result. Without it the server is asked, and the card removes itself if refused.
  function peopleCard(opts) {
    const { h } = A(); const me = A().me();
    opts = opts || {};
    if (!me || !me.platformAdmin) return null;
    if (!opts.always && A().wsId() !== KLC_DEMO) return null;
    const card = h("section", { class: "hh2-card hh-people-card", id: "owner-people" },
      h("h2", {}, L("Customers and Contractors")), h("p", { class: "small muted" }, L("Loading…")));
    if (opts.data) { buildPeople(card, opts.data); return card; }
    rpc("hh_owner_people").then((r) => buildPeople(card, r || {}))
      .catch((e) => { if (e && /not allowed|forbidden|permission/i.test(e.message || "")) card.remove(); else card.replaceChildren(h("h2", {}, L("Customers and Contractors")), h("p", { class: "err" }, errMsg(e))); });
    return card;
  }

  // ---------- Visitors: how many people opened the HandHop site (platform owner only) ----------
  // Data comes from hh_owner_visitors (server rejects anyone but the platform owner). Counts are anonymous: no names, no IP addresses.
  const PAGE_LABEL = { "/": "Home (customers)", "/?tab=contractor": "Home (crews)", "/app/": "Crew app", "/fuel/": "Fuel tips", "/join/": "Crew sign-up",
    "/pay/founding/": "Founding offer", "/checkout/founding/": "Founding offer", "/checkout/contractor/": "Checkout", "/jobs/": "Jobs board", "/post-a-job/": "Post a job" };
  function pageLabel(p) {
    p = String(p || "");
    if (PAGE_LABEL[p]) return L(PAGE_LABEL[p]);
    if (p.indexOf("/local/") === 0 && p.length > 7) return L("Town page");
    return p;
  }
  // Your own browser is left out of the counts once you have opened the owner screens (the tracker reads this flag).
  function markOwnerBrowser() { try { window.localStorage.setItem("hh_no_track", "1"); } catch (e) {} }
  function buildVisitors(card, data) {
    const { h } = A();
    const d = data || {};
    const periods = [["today", L("Today")], ["week", L("Last 7 days")], ["total", L("Total")]];
    const views = (n) => (Number(n) === 1 ? L("1 page view") : L("{n} page views", { n: Number(n) || 0 }));
    const tiles = periods.map((p) => {
      const o = d[p[0]] || {};
      return h("div", { class: "hh-stat hh-vis-tile", id: "vis-" + p[0] }, h("b", {}, String(Number(o.visitors) || 0)), h("span", { class: "hh-vis-k" }, p[1]), h("span", { class: "hh-vis-v" }, views(o.views)));
    });
    const list = (rows, labelOf) => (rows && rows.length)
      ? h("ul", { class: "hh-vis-list" }, rows.map((r) => h("li", {}, h("span", { class: "hh-vis-name" }, labelOf(r)), h("span", { class: "hh-vis-num" }, L("{v} visitors · {n} views", { v: Number(r.visitors) || 0, n: Number(r.views) || 0 })))))
      : null;
    const since = d.since ? L("Counting since {date}", { date: fmtDay(d.since) }) : L("No visits counted yet.");
    card.replaceChildren(...[
      h("h2", {}, L("Visitors")),
      h("p", { class: "small muted" }, L("Only you can see this. Big number = different people. Small number = page views. Your own visits are not counted.")),
      h("div", { class: "hh-vis-nums" }, tiles),
      h("p", { class: "small muted hh-vis-since", id: "vis-since" }, since),
      (d.top_pages && d.top_pages.length) ? h("h3", { class: "hh-vis-h" }, L("Top pages (last 7 days)")) : null,
      list(d.top_pages, (r) => pageLabel(r.page)),
      (d.top_sources && d.top_sources.length) ? h("h3", { class: "hh-vis-h" }, L("Where visitors came from (last 7 days)")) : null,
      list(d.top_sources, (r) => (r.source === "direct" ? L("Direct") : String(r.source || "")))].filter(Boolean));
  }
  // opts.data lets a test render the card from a prepared result. Without it the server is asked, and the card removes itself if refused.
  function visitorsCard(opts) {
    const { h } = A(); const me = A().me();
    opts = opts || {};
    if (!me || !me.platformAdmin) return null;
    markOwnerBrowser();
    if (!opts.always && A().wsId() !== KLC_DEMO) return null;
    const card = h("section", { class: "hh2-card hh-vis-card", id: "owner-visitors" },
      h("h2", {}, L("Visitors")), h("p", { class: "small muted" }, L("Loading…")));
    if (opts.data) { buildVisitors(card, opts.data); return card; }
    rpc("hh_owner_visitors").then((r) => buildVisitors(card, r || {}))
      .catch((e) => { if (e && /not allowed|forbidden|permission/i.test(e.message || "")) card.remove(); else card.replaceChildren(h("h2", {}, L("Visitors")), h("p", { class: "err" }, errMsg(e))); });
    return card;
  }

  async function viewOwner() {
    const { h, show, back, go } = A(); const me = A().me();
    if (!me || !me.platformAdmin) return go("#/");
    const body = h("div", { id: "owner-body" }, h("p", { class: "small muted" }, L("Loading…")));
    show(back(), h("h1", { id: "owner-title" }, L("Owner Stats & Issues")),
      h("p", { class: "small muted" }, L("Only you can see this. Live totals across real contractor workspaces (test workspaces left out).")), body);
    let r;
    try { r = await rpc("hh_owner_stats_issues"); } catch (e) { body.replaceChildren(h("p", { class: "err" }, errMsg(e))); return; }
    const rows = issueRows(r.issues || {});
    const bad = rows.filter((x) => x.level !== "info");
    body.replaceChildren(
      peopleCard({ always: true }),
      visitorsCard({ always: true }),
      growthCard(r.stats || {}, (r.growth_details || (r.stats && r.stats.growth_details) || {})),
      h("section", { class: "hh2-card", id: "owner-stats" }, h("h2", {}, L("Stats")), statTiles(r.stats || {})),
      h("section", { class: "hh2-card", id: "owner-issues" }, h("h2", {}, L("Issues & health")),
        bad.length ? null : h("p", { class: "hh-ok-line" }, L("All clear. Nothing needs you right now.")),
        rows.length ? h("ul", { class: "hh-issues" }, rows.map((x) => h("li", { class: "hh-issue " + x.level }, x.text))) : null),
      h("p", { class: "small muted" }, L("Updated") + " " + new Date(r.at || Date.now()).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })),
      h("button", { type: "button", class: "block", id: "owner-refresh", onclick: () => viewOwner() }, L("Refresh")));
  }

  // ---------- Workspace settings: Online Booking ON/OFF ----------
  async function viewSettings() {
    const { h, show, back, toast } = A();
    const ws = A().ws();
    const me = A().me();
    const body = h("div", { id: "settings-body" }, h("p", { class: "small muted" }, L("Loading…")));
    // p13: alert settings moved here from New jobs (#/requests); account actions moved here from the old dark header.
    const alerts = A().can("request:read") && A().alertSettingsCard ? A().alertSettingsCard() : null;
    const account = h("section", { class: "hh2-card", id: "settings-account" }, h("h2", {}, L("Account")),
      h("div", { class: "hh-more-list" },
        me && me.memberships && me.memberships.length > 1 ? h("button", { type: "button", class: "hh-more-row", id: "settings-switch", onclick: () => A().go("#/ws") }, L("Switch workspace")) : null,
        ownerish() && window.HHCheckout ? h("button", { type: "button", class: "hh-more-row", id: "settings-billing", onclick: () => A().go("#/billing") }, window.HHCheckout.L("Plan and billing")) : null,
        h("button", { type: "button", class: "hh-more-row", id: "settings-rates", onclick: () => A().go("#/rates") }, L("Typical local rates")),
        h("button", { type: "button", class: "hh-more-row", id: "settings-crew-faq", onclick: () => { window.open("https://handhop.klcautomation.net/crew-faq/", "_blank", "noopener"); } }, L("Crew licensing FAQ")),
        h("button", { type: "button", class: "hh-more-row hh-more-quiet", id: "settings-signout", onclick: () => A().signOut() }, L("Sign out"))));
    show(back(), h("h1", { id: "settings-title" }, L("Settings")), h("p", { class: "small muted wrap-any" }, ws ? ws.name : ""), ownerish() ? body : null,
      window.HHBookingSetup ? window.HHBookingSetup.settingsCard() : null, alerts, account,
      h("p", { class: "small muted hh-version", id: "app-version" }, L("Version {v}", { v: APP_VERSION })), A().bottomBar());
    if (!ownerish()) return;
    let s;
    try { s = await rpc("hh_get_booking_setting", { ws: A().wsId() }); } catch (e) { body.replaceChildren(h("p", { class: "err" }, errMsg(e))); return; }
    const paint = () => {
      const on = !!s.enabled;
      const sw = h("button", { type: "button", class: "hh-switch" + (on ? " on" : ""), id: "booking-toggle", role: "switch", "aria-checked": String(on),
        disabled: !s.canChange, "aria-label": L("Online booking") },
        h("span", { class: "hh-switch-knob", "aria-hidden": "true" }), h("span", { class: "hh-switch-txt" }, on ? L("ON") : L("OFF")));
      sw.addEventListener("click", async () => {
        if (!s.canChange) return;
        const next = !s.enabled;
        if (next && !window.confirm(L("Turn online booking ON? Your booking page, empty-hour openings, neighbor links and job status links go live for customers."))) return;
        sw.disabled = true;
        try { s = await rpc("hh_set_booking_enabled", { ws: A().wsId(), p_enabled: next }); toast(s.enabled ? L("Online booking is ON") : L("Online booking is OFF")); }
        catch (e) { toast(errMsg(e)); }
        paint();
      });
      const link = s.slug ? SITE + "/book/?c=" + encodeURIComponent(s.slug) : "";
      // Business name customers see (needs the staged hh_set_business_name; hidden until the server sends businessName).
      let nameBox = null;
      if (s.canChange && "businessName" in s) {
        const inp = h("input", { id: "booking-name", type: "text", maxlength: "60", autocomplete: "organization", value: s.businessName || "" });
        const nerr = h("p", { class: "err", id: "booking-name-err", role: "alert", hidden: true });
        const save = h("button", { type: "button", id: "booking-name-save" }, L("Save name"));
        save.addEventListener("click", async () => {
          const v = String(inp.value || "").replace(/\s+/g, " ").trim();
          if (v.length < 2 || v.length > 60 || /@|https?:|www\./i.test(v) || /\d{3}[\s.)-]*\d{3}[\s.-]*\d{4}/.test(v)) {
            nerr.hidden = false; nerr.textContent = L("Use 2 to 60 letters. No phone numbers, emails or links."); return; }
          save.disabled = true;
          try { s = await rpc("hh_set_business_name", { ws: A().wsId(), p_name: v }); toast(L("Business name saved")); paint(); }
          catch (e) { save.disabled = false; nerr.hidden = false; nerr.textContent = errMsg(e); }
        });
        nameBox = h("div", { class: "hh-booking-name", id: "booking-name-box" },
          h("label", { for: "booking-name" }, L("Business name customers see")), inp, save, nerr);
      } else if (s.canChange && !on) {
        nameBox = h("p", { class: "small muted", id: "booking-name-later" }, L("Turning on Online booking uses your crew name as the business name customers see."));
      }
      const warn = on && (!s.services || !s.hours) ? h("p", { class: "err", id: "booking-setup-warn" },
        L("Add at least one service and your weekly hours so customers can pick a time.")) : null;
      body.replaceChildren(h("section", { class: "hh2-card", id: "booking-setting" },
        h("div", { class: "hh-setting-row" },
          h("div", {}, h("h2", {}, L("Online booking")),
            h("p", { class: "small muted" }, L("Controls your public booking page, Sell Empty Hour openings, neighbor referral links and customer job status links."))),
          sw),
        h("p", { class: "small", id: "booking-state" }, on ? L("Customers can book you online right now.") : L("Off. Nothing about your crew is shown to customers online.")),
        on && link ? h("p", { class: "small" }, h("a", { href: link, target: "_blank", rel: "noopener noreferrer", id: "booking-link" }, L("Open my booking page"))) : null,
        nameBox, warn,
        s.canChange ? null : h("p", { class: "small muted", id: "booking-owner-only" }, L("Only the workspace owner can change this."))));
    };
    paint();
  }

  // ---------- Home prompt: turn on Online booking + add a business name (owner/admin only) ----------
  // Sell the Empty Hour, neighbor referral links and the customer job link only work once both are done. The card is
  // dismissible ("Not now" hides it for 14 days on this phone for this workspace) and never shows once both are done.
  const PROMPT_SNOOZE_MS = 14 * 864e5;
  const promptKey = () => "hh-booking-prompt-snooze:" + A().wsId();
  function promptSnoozed() { try { const v = Number(window.localStorage.getItem(promptKey())); return !!v && Date.now() - v < PROMPT_SNOOZE_MS; } catch (e) { return false; } }
  // Without the staged migration the server sends no businessName; turning booking on fills it from the crew name.
  const hasBizName = (s) => ("businessName" in s ? !!String(s.businessName || "").trim() : !!s.enabled);
  // Third step (Dec 16): customers can pick a time only once at least one service is bookable and at least one day is open.
  // hh_get_booking_setting already returns those counts (services, hours), live today.
  const setupDone = (s) => Number(s && s.services) >= 1 && Number(s && s.hours) >= 1;
  const bookingReady = (s) => !!s && !!s.enabled && hasBizName(s) && setupDone(s);
  function bookingPromptCard(opts) {
    const { h, go, toast } = A();
    opts = opts || {};
    if (!ownerish() || promptSnoozed()) return null;
    const card = h("section", { class: "hh2-card hh-booking-prompt", id: "booking-prompt", hidden: true, "aria-live": "polite" });
    const build = (s) => {
      if (!s || s.canChange === false || bookingReady(s)) { card.remove(); return; }
      const step = (id, done, doneLabel, todoLabel) => h("li", { id, class: done ? "is-done" : "is-todo" },
        h("span", { class: "tag " + (done ? "done" : "pending") }, done ? L("Done") : L("To do")), h("span", {}, done ? doneLabel : todoLabel));
      card.replaceChildren(
        h("h2", {}, L("Unlock 3 crew tools")),
        h("p", { class: "small" }, L("Turn on Online booking, add your business name and set your services and hours to use Sell the Empty Hour, neighbor referral links and the customer job link.")),
        h("ul", { class: "hh-booking-steps" },
          step("bp-step-name", hasBizName(s), L("Business name added"), L("Add your business name")),
          step("bp-step-booking", !!s.enabled, L("Online booking is on"), L("Turn on Online booking")),
          step("bp-step-setup", setupDone(s), L("Services and hours set"), L("Set services and hours"))),
        h("div", { class: "hh-booking-prompt-actions" },
          h("button", { type: "button", class: "primary", id: "bp-setup", onclick: () => go("#/settings") }, L("Set it up")),
          h("button", { type: "button", class: "link", id: "bp-dismiss", onclick: () => {
            try { window.localStorage.setItem(promptKey(), String(Date.now())); } catch (e) {}
            card.remove(); toast(L("Hidden for 14 days. You can set it up any time in Settings."));
          } }, L("Not now"))));
      card.hidden = false;
    };
    if (opts.data) { build(opts.data); return card; }
    rpc("hh_get_booking_setting", { ws: A().wsId() }).then(build).catch(() => card.remove());
    return card;
  }

  function dashButtons(icoWell) {
    const { h, go } = A();
    if (!ownerish()) return [];
    return [h("button", { id: "q-settings", onclick: () => go("#/settings") }, icoWell("list", "q-well-slate"), h("span", { class: "q-label" }, L("Settings")))];
  }

  window.HHOwner = { switcher, ownerStrip, viewOwner, viewSettings, dashButtons, peopleCard, visitorsCard, bookingPromptCard };
})();
