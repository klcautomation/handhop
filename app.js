(() => {
  "use strict";

  const $ = (s, root = document) => root.querySelector(s);
  const esc = (x) =>
    String(x ?? "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[c]));

  const TOWNS = ["Charlestown", "Sellersburg", "Jeffersonville", "Clarksville", "New Albany"];
  const SERVICES = ["Cleaning", "Gutters", "Yard work", "Handyman", "Property maintenance", "Other"];
  const PREFS = ["Any qualified crew", "Closest available", "Highest rated"];
  const SESSION_KEY = "handhop-preview-session";
  const STORE_KEY = "handhop-preview-store";

  const state = {
    towns: TOWNS,
    services: SERVICES,
    prefs: PREFS,
    jobs: [],
    user: null,
  };

  let town = "All towns";
  let service = "All services";
  let query = "";

  const options = (values, value) =>
    values
      .map((x) => `<option${x === value ? " selected" : ""}>${esc(x)}</option>`)
      .join("");

  const button = (text, action, value = "", cls = "") =>
    `<button type="button"${cls ? ` class="${cls}"` : ""} data-action="${action}" data-id="${esc(value)}">${esc(text)}</button>`;

  function loadSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      state.user = raw ? JSON.parse(raw) : null;
    } catch {
      state.user = null;
    }
  }

  function loadStore() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      const data = raw ? JSON.parse(raw) : {};
      return {
        requests: Array.isArray(data.requests) ? data.requests : [],
        crew: data.crew || null,
        interests: Array.isArray(data.interests) ? data.interests : [],
      };
    } catch {
      return { requests: [], crew: null, interests: [] };
    }
  }

  function saveStore(data) {
    localStorage.setItem(STORE_KEY, JSON.stringify(data));
  }

  function cash(cents) {
    if (cents == null || cents === "") return "Quote needed";
    const n = Number(cents);
    if (Number.isNaN(n)) return "Quote needed";
    return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n / 100) + " budget";
  }

  function show(title, body) {
    $("#panel").innerHTML =
      `<div class="modal-head"><h2 id="dialog-title">${esc(title)}</h2>${button("Close", "close")}</div>${body}`;
    const dialog = $("#dialog");
    if (!dialog.open) dialog.showModal();
    const heading = $("#panel h2");
    if (heading) {
      heading.tabIndex = -1;
      heading.focus();
    }
  }

  function toast(text) {
    const target = $("#toast");
    target.textContent = text;
    target.hidden = false;
    window.clearTimeout(toast._t);
    toast._t = window.setTimeout(() => {
      target.hidden = true;
    }, 4200);
  }

  function renderAccount() {
    $("#account").innerHTML = state.user
      ? button("My activity", "mine") + button("Sign out", "signout")
      : button("Sign in", "signin");
  }

  function categoryButtons() {
    const values = ["All services", ...state.services];
    return values
      .map(
        (name) =>
          `<button type="button" class="category" aria-pressed="${name === service}" data-action="filter-service" data-id="${esc(name)}">${esc(name === "All services" ? "All work" : name)}</button>`
      )
      .join("");
  }

  function renderJobs() {
    const term = query.trim().toLowerCase();
    const jobs = state.jobs.filter(
      (j) =>
        (town === "All towns" || j.city === town) &&
        (service === "All services" || j.service === service) &&
        (!term || [j.title, j.city, j.service, j.detail].some((value) => String(value || "").toLowerCase().includes(term)))
    );
    $("#job-count").textContent = jobs.length ? jobs.length + (jobs.length === 1 ? " job" : " jobs") : "";
    if (jobs.length) {
      $("#list").innerHTML =
        '<div class="job-grid">' +
        jobs
          .map(
            (j) =>
              `<article class="job-card"><div class="job-label">${esc(j.service)}</div>` +
              `<div class="job-body"><h3>${esc(j.title)}</h3><p>${esc(j.city)} · ${esc(j.timing || "Timing flexible")}</p>` +
              `<div class="job-bottom"><strong>${esc(cash(j.budget))}</strong>${button("View job", "view", j.id)}</div></div></article>`
          )
          .join("") +
        "</div>";
      return;
    }
    const nonePosted = state.jobs.length === 0;
    $("#list").innerHTML =
      `<div class="empty"><h3>${nonePosted ? "No jobs on the board" : "No jobs match this view"}</h3>` +
      `<p>${nonePosted
        ? "Nothing is listed right now. Set up your crew so you’re ready to respond when work opens up."
        : "Try another town or service, or set up your crew so you’re ready to respond when work opens up."}</p>` +
      button("Set up your crew", "crew") +
      "</div>";
  }

  function render() {
    renderAccount();
    $("#location").innerHTML =
      `<label>Browse near <select id="town">${options(["All towns", ...state.towns], town)}</select></label>`;
    $("#filters").innerHTML =
      `<div class="browse-tools"><label class="search-label" for="search">Search local jobs</label>` +
      `<input id="search" type="search" placeholder="Try gutters or yard cleanup" value="${esc(query)}" maxlength="90">` +
      `<div class="categories" role="group" aria-label="Service categories">${categoryButtons()}</div></div>`;
    renderJobs();
  }

  function signedIn() {
    return Boolean(state.user && state.user.name);
  }

  function gate(action, id) {
    if (signedIn()) return true;
    show(
      "Sign in to continue",
      `<div class="panel-body">` +
        `<p>Sign in to post, join as a crew, or respond to a job. Browsing is open to everyone.</p>` +
        `<p class="notice">This is a local preview. Sign-in stays on this device and nothing is sent.</p>` +
        `<form id="signin-form">` +
        `<div class="grid">` +
        `<label>Your name <input name="name" type="text" maxlength="90" required></label>` +
        `<label>Phone or email (stays on this device) <input name="contact" type="text" maxlength="120" required></label>` +
        `</div>` +
        `<p class="error" role="alert"></p>` +
        `<button class="primary" type="submit">Save a preview sign-in</button>` +
        `</form></div>`
    );
    $("#signin-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const data = new FormData(e.target);
      const name = String(data.get("name") || "").trim();
      const contact = String(data.get("contact") || "").trim();
      if (!name || !contact) {
        e.target.querySelector(".error").textContent = "Name and a phone or email are required.";
        return;
      }
      state.user = { name, contact, at: Date.now(), preview: true };
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(state.user));
      renderAccount();
      $("#dialog").close();
      toast("Preview sign-in saved on this device.");
      if (action) act(action, id);
    });
    return false;
  }

  const input = (name, label, value = "", type = "text", required = false, max = 120) =>
    `<label>${esc(label)}<input name="${name}" type="${type}" maxlength="${max}" value="${esc(value)}"${required ? " required" : ""}${type === "number" ? ' min="0" max="1000000" step=".01"' : ""}></label>`;

  const select = (name, label, values, value) =>
    `<label>${esc(label)}<select name="${name}">${options(values, value)}</select></label>`;

  const textarea = (name, label, limit, value = "") =>
    `<label class="wide">${esc(label)}<textarea name="${name}" maxlength="${limit}">${esc(value)}</textarea></label>`;

  function reviewList(pairs) {
    return (
      '<dl class="review-block">' +
      pairs
        .map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v || "—")}</dd>`)
        .join("") +
      "</dl>"
    );
  }

  function post(requestedService) {
    const category = state.services.includes(requestedService) ? requestedService : service === "All services" ? state.services[0] : service;
    const preset = state.services.includes(requestedService) ? requestedService : "";
    if (!gate("post", preset)) return;
    const townPreset = town === "All towns" ? state.towns[0] : town;
    show(
      "Request local help",
      `<form id="post-form"><div class="grid">` +
        input("title", "What needs doing?", "", "text", true, 90) +
        select("city", "Town", state.towns, townPreset) +
        select("service", "Service", state.services, category) +
        input("timing", "When works?", "", "text", false, 90) +
        input("budget", "Budget ($)", "", "number") +
        select("preference", "Crew preference", state.prefs) +
        input("contact", "Your phone or email (private)", state.user.contact || "", "text", true) +
        textarea("detail", "Public job details (no address or contact info)", 600) +
        `<p class="notice wide">KLC reviews your request before other people can see it. This preview stops at the review screen and does not send or publish anything.</p>` +
        `</div><p class="error" role="alert"></p>` +
        `<button class="primary" type="submit">Review request</button></form>`
    );
    $("#post-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(e.target).entries());
      if (!String(data.title || "").trim() || !String(data.contact || "").trim()) {
        e.target.querySelector(".error").textContent = "A short description and a private contact are required.";
        return;
      }
      showRequestReview(data);
    });
  }

  function showRequestReview(data) {
    const budget =
      data.budget === "" || data.budget == null
        ? "Quote needed"
        : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(data.budget));
    show(
      "Review your request",
      `<div class="panel-body">` +
        `<p>Check this over before it is held for review. Nothing has been sent.</p>` +
        reviewList([
          ["What needs doing", data.title],
          ["Town", data.city],
          ["Service", data.service],
          ["When", data.timing || "Timing to be arranged"],
          ["Budget", budget],
          ["Crew preference", data.preference],
          ["Private contact", data.contact],
          ["Public details", data.detail],
        ]) +
        `<p class="notice">KLC reviews your request before other people can see it. In this preview, the request stays on this device only.</p>` +
        `<div class="actions" style="margin-top:1rem">` +
        button("Hold for review", "hold-request", "", "primary") +
        button("Edit", "edit-request") +
        `</div></div>`
    );
    showRequestReview._pending = data;
  }

  function holdRequest() {
    const data = showRequestReview._pending;
    if (!data) return;
    const store = loadStore();
    store.requests.push({
      id: "local-" + Date.now(),
      title: String(data.title).trim(),
      city: data.city,
      service: data.service,
      timing: data.timing,
      budget: data.budget,
      preference: data.preference,
      contact: data.contact,
      detail: data.detail,
      status: "Held for review",
      at: Date.now(),
    });
    saveStore(store);
    showRequestReview._pending = null;
    $("#dialog").close();
    toast("Held for review on this device. Nothing was sent.");
  }

  function checks(name, label, values, selected) {
    return (
      `<fieldset><legend>${esc(label)}</legend>` +
      values
        .map(
          (x) =>
            `<label><input type="checkbox" name="${name}" value="${esc(x)}"${selected.includes(x) ? " checked" : ""}>${esc(x)}</label>`
        )
        .join("") +
      "</fieldset>"
    );
  }

  function crew() {
    if (!gate("crew")) return;
    const c = loadStore().crew || {};
    const towns = Array.isArray(c.towns) ? c.towns : [];
    const services = Array.isArray(c.services) ? c.services : [];
    show(
      "Set up your crew",
      `<form id="crew-form"><div class="grid">` +
        input("name", "Business or crew name", c.name || "", "text", true, 90) +
        input("contact", "Contact for job owners", c.contact || state.user.contact || "", "text", true) +
        input("availability", "Typical availability", c.availability || "", "text", false, 140) +
        `<p class="notice">Your contact is shared with a job owner when you respond to their job. This preview saves the profile on this device only.</p>` +
        checks("towns", "Towns you cover", state.towns, towns) +
        checks("services", "Services you offer", state.services, services) +
        `</div><p class="error" role="alert"></p>` +
        `<button class="primary" type="submit">Review crew profile</button></form>`
    );
    $("#crew-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const form = e.target;
      const data = new FormData(form);
      const profile = {
        name: String(data.get("name") || "").trim(),
        contact: String(data.get("contact") || "").trim(),
        availability: String(data.get("availability") || "").trim(),
        towns: data.getAll("towns"),
        services: data.getAll("services"),
      };
      if (!profile.name || !profile.contact) {
        form.querySelector(".error").textContent = "A crew name and contact are required.";
        return;
      }
      if (!profile.towns.length || !profile.services.length) {
        form.querySelector(".error").textContent = "Choose at least one town and one service.";
        return;
      }
      showCrewReview(profile);
    });
  }

  function showCrewReview(profile) {
    show(
      "Review your crew profile",
      `<div class="panel-body">` +
        `<p>Check this over. Nothing has been sent.</p>` +
        reviewList([
          ["Crew name", profile.name],
          ["Contact", profile.contact],
          ["Availability", profile.availability || "—"],
          ["Towns", profile.towns.join(", ")],
          ["Services", profile.services.join(", ")],
        ]) +
        `<p class="notice">In this preview, the profile stays on this device only.</p>` +
        `<div class="actions" style="margin-top:1rem">` +
        button("Save on this device", "hold-crew", "", "primary") +
        button("Edit", "edit-crew") +
        `</div></div>`
    );
    showCrewReview._pending = profile;
  }

  function holdCrew() {
    const profile = showCrewReview._pending;
    if (!profile) return;
    const store = loadStore();
    store.crew = profile;
    saveStore(store);
    showCrewReview._pending = null;
    $("#dialog").close();
    toast("Crew profile saved on this device. Nothing was sent.");
  }

  function view(id) {
    const j = state.jobs.find((x) => x.id === id);
    if (!j) return;
    show(
      j.title,
      `<div class="panel-body"><p>${esc(j.city)} · ${esc(j.service)} · ${esc(cash(j.budget))}</p>` +
        `<p class="detail">${esc(j.detail)}</p>` +
        `<p>${esc(j.timing || "Timing to be arranged")} · ${esc(j.preference)}</p>` +
        button("I’m interested", "respond", id) +
        "</div>"
    );
  }

  function respond(id) {
    if (!gate("respond", id)) return;
    const store = loadStore();
    if (!store.crew) {
      show(
        "Set up your crew first",
        `<div class="panel-body"><p>Choose the town and service you cover, then come back to this job.</p>${button("Set up your crew", "crew")}</div>`
      );
      return;
    }
    const job = state.jobs.find((x) => x.id === id);
    show(
      "Interested in this job?",
      `<form id="respond-form"><div class="grid">` +
        (job ? `<p class="notice wide">${esc(job.title)} · ${esc(job.city)}</p>` : "") +
        textarea("note", "Availability or estimate (optional)", 400) +
        `<p class="notice wide">Responses are reviewed before a job owner sees them. This preview stops at the review screen and does not send anything.</p>` +
        `</div><p class="error" role="alert"></p>` +
        `<button class="primary" type="submit">Review response</button></form>`
    );
    $("#respond-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const note = String(new FormData(e.target).get("note") || "").trim();
      show(
        "Review your response",
        `<div class="panel-body">` +
          `<p>Check this over. Nothing has been sent.</p>` +
          reviewList([
            ["Job", job ? job.title : id],
            ["Town", job ? job.city : ""],
            ["Your note", note || "No note"],
          ]) +
          `<p class="notice">In this preview, the response stays on this device only.</p>` +
          `<div class="actions" style="margin-top:1rem">` +
          button("Hold for review", "hold-response", id, "primary") +
          `</div></div>`
      );
      showResponseReview._pending = { id, note, title: job ? job.title : id, city: job ? job.city : "" };
    });
  }

  function showResponseReview() {}

  function holdResponse() {
    const data = showResponseReview._pending;
    if (!data) return;
    const store = loadStore();
    store.interests.push({
      id: data.id,
      title: data.title,
      city: data.city,
      note: data.note,
      status: "Held for review",
      at: Date.now(),
    });
    saveStore(store);
    showResponseReview._pending = null;
    $("#dialog").close();
    toast("Held for review on this device. Nothing was sent.");
  }

  function activity() {
    if (!gate("mine")) return;
    const store = loadStore();
    const jobs = store.requests
      .map(
        (j) =>
          `<article class="row"><div><strong>${esc(j.title)}</strong><p>${esc(j.city)} · ${esc(j.status)}</p></div></article>`
      )
      .join("");
    const interests = store.interests
      .map((j) => `<p>${esc(j.title)} · ${esc(j.city)} · ${esc(j.status)}</p>`)
      .join("");
    const crewLine = store.crew
      ? `<p>${esc(store.crew.name)} · ${esc((store.crew.towns || []).join(", "))}</p>`
      : "<p>No crew profile yet.</p>";
    show(
      "My activity",
      `<h3>My requests</h3>${jobs || "<p style='margin:0 1.15rem'>No requests yet. Held requests stay on this device.</p>"}` +
        `<hr><h3>Jobs I responded to</h3>${interests || "<p style='margin:0 1.15rem'>No responses yet.</p>"}` +
        `<hr><h3>Crew profile</h3><div class="panel-body">${crewLine}${button("Edit crew profile", "crew")}</div>`
    );
  }

  function signOut() {
    state.user = null;
    sessionStorage.removeItem(SESSION_KEY);
    renderAccount();
    $("#dialog").close();
    toast("Signed out of this preview.");
  }

  function switchView(view) {
    if (view !== "contractor" && view !== "customer") return;
    document.documentElement.dataset.view = view;
    $("#contractor-view").hidden = view !== "contractor";
    $("#customer-view").hidden = view !== "customer";
    $("#jobs").hidden = view !== "contractor";
    document.querySelectorAll("[data-action='view-mode']").forEach((control) => {
      control.setAttribute("aria-pressed", String(control.dataset.id === view));
    });
  }

  function pilotDemo(step = "opening") {
    const screens = {
      opening:
        `<p style="margin:0.8rem 1.15rem 0">One cleaning crew. One cancellation in Clarksville. Can you fill the opening?</p>` +
        `<div class="demo-card"><h3>Your crew is free</h3><p>Tomorrow, 2–4 p.m. · Clarksville</p></div>` +
        button("Find a job that fits", "pilot-demo", "match"),
      match:
        `<div class="demo-card"><h3>Shower glass cleaning</h3>` +
        `<p>Clarksville · $120 budget</p><p><strong>Fits your opening</strong> · 10 minutes away · 60 minutes on site</p></div>` +
        button("Review a quote", "pilot-demo", "quote") +
        " " +
        button("Back", "pilot-demo", "opening"),
      quote:
        `<div class="demo-card"><h3>Sample quote · $120</h3><p>We can clean the shower glass tomorrow at 2:15 p.m. for $120. Would that work for you?</p></div>` +
        `<p>Awaiting owner approval. No message is sent in this demo.</p>` +
        button("Preview approval", "pilot-demo", "approved") +
        " " +
        button("Back", "pilot-demo", "match"),
      "customer-start":
        `<p style="margin:0.8rem 1.15rem 0">You need your shower glass cleaned in Clarksville. You’re free tomorrow between 2 and 4 p.m.</p>` +
        `<div class="demo-card"><h3>Shower glass cleaning</h3><p>Tomorrow, 2–4 p.m. · $120 budget</p></div>` +
        button("Preview the request", "pilot-demo", "customer-request"),
      "customer-request":
        `<div class="demo-card"><h3>Request ready for review</h3><p>Clarksville · Shower glass cleaning · Tomorrow, 2–4 p.m.</p></div>` +
        `<p>HandHop reviews the request before it appears on the job board.</p>` +
        button("See the sample quote", "pilot-demo", "customer-quote") +
        " " +
        button("Back", "pilot-demo", "customer-start"),
      "customer-quote":
        `<div class="demo-card"><h3>Sample crew quote · $120</h3><p>We can clean the shower glass tomorrow at 2:15 p.m. Would that work for you?</p></div>` +
        `<p>In this demo, the crew’s owner approved the quote before the customer saw it.</p>` +
        button("Start over", "pilot-demo", "customer-start"),
      approved:
        `<div class="demo-card"><h3>Quote approved in demo</h3><p>Shower glass cleaning · $120 · Tomorrow at 2:15 p.m.</p></div>` +
        `<p>The crew can see what fits, and the owner decides what goes out.</p>` +
        button("Start over", "pilot-demo", "opening"),
    };
    const customer = String(step).startsWith("customer-");
    const demoSwitch =
      `<div class="view-switch" role="group" aria-label="Demo view">` +
      `<button type="button" data-action="pilot-demo" data-id="opening" aria-pressed="${!customer}">Contractor</button>` +
      `<button type="button" data-action="pilot-demo" data-id="customer-start" aria-pressed="${customer}">Customer</button></div>`;
    show(
      customer ? "Request local help" : "Fill a gap in your schedule",
      `<p class="sample-label">Demo · sample job and schedule</p>${demoSwitch}${screens[step] || screens.opening}`
    );
  }

  function act(action, id) {
    switch (action) {
      case "view-mode":
        return switchView(id);
      case "pilot-demo":
        return pilotDemo(id || "opening");
      case "filter-service":
        if (id === "All services" || state.services.includes(id)) {
          service = id;
          document.querySelectorAll("[data-action='filter-service']").forEach((b) =>
            b.setAttribute("aria-pressed", String(b.dataset.id === id))
          );
          renderJobs();
        }
        return;
      case "post":
        return post(id);
      case "crew":
        return crew();
      case "mine":
        return activity();
      case "view":
        return view(id);
      case "respond":
        return respond(id);
      case "signin":
        return gate();
      case "signout":
        return signOut();
      case "close":
        return $("#dialog").close();
      case "hold-request":
        return holdRequest();
      case "edit-request":
        return postFormFromPending();
      case "hold-crew":
        return holdCrew();
      case "edit-crew":
        return crew();
      case "hold-response":
        return holdResponse();
      default:
        return;
    }
  }

  function postFormFromPending() {
    const data = showRequestReview._pending;
    if (!data) return post();
    if (!signedIn() && !gate("post")) return;
    show(
      "Request local help",
      `<form id="post-form"><div class="grid">` +
        input("title", "What needs doing?", data.title, "text", true, 90) +
        select("city", "Town", state.towns, data.city) +
        select("service", "Service", state.services, data.service) +
        input("timing", "When works?", data.timing, "text", false, 90) +
        input("budget", "Budget ($)", data.budget, "number") +
        select("preference", "Crew preference", state.prefs, data.preference) +
        input("contact", "Your phone or email (private)", data.contact, "text", true) +
        textarea("detail", "Public job details (no address or contact info)", 600, data.detail) +
        `<p class="notice wide">KLC reviews your request before other people can see it. This preview stops at the review screen and does not send or publish anything.</p>` +
        `</div><p class="error" role="alert"></p>` +
        `<button class="primary" type="submit">Review request</button></form>`
    );
    $("#post-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const next = Object.fromEntries(new FormData(e.target).entries());
      if (!String(next.title || "").trim() || !String(next.contact || "").trim()) {
        e.target.querySelector(".error").textContent = "A short description and a private contact are required.";
        return;
      }
      showRequestReview(next);
    });
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-action]");
    if (!b) return;
    try {
      act(b.dataset.action, b.dataset.id);
    } catch (err) {
      toast(err.message || "Something went wrong.");
    }
  });

  document.addEventListener("change", (e) => {
    if (e.target.id === "town") {
      town = e.target.value;
      renderJobs();
    }
  });

  document.addEventListener("input", (e) => {
    if (e.target.id === "search") {
      query = e.target.value;
      renderJobs();
    }
  });

  $("#dialog").addEventListener("click", (e) => {
    if (e.target === $("#dialog")) $("#dialog").close();
  });

  loadSession();
  render();

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      /* Preview still works without a worker. */
    });
  }
})();
