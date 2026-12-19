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

  const t = (key, vars) => (window.HH_I18N && typeof window.HH_I18N.t === "function") ? window.HH_I18N.t(key, vars) : String(key ?? "");

  const AD = {
    en: {
      src: "/media/handhop-homeowner-ad-en.mp4",
      poster: "/media/handhop-ad-en-poster.jpg",
    },
    es: {
      src: "/media/handhop-homeowner-ad-es.mp4",
      poster: "/media/handhop-ad-es-poster.jpg",
    },
  };
  const adLangFromSite = () => (window.HH_I18N && HH_I18N.getLang && HH_I18N.getLang() === "es") ? "es" : "en";
  function setAdLang(code) {
    const lang = code === "es" ? "es" : "en";
    const meta = AD[lang];
    const video = document.getElementById("hh-ad-video");
    if (!video || !meta) return;
    const already = video.getAttribute("src") === meta.src && video.dataset.hhAdLang === lang;
    if (!already) {
      try { video.pause(); } catch (e) {}
      video.setAttribute("poster", meta.poster);
      video.setAttribute("data-hh-ad-src", meta.src);
      video.dataset.hhAdSrc = meta.src;
      video.dataset.hhAdLang = lang;
      const source = video.querySelector("source");
      if (source) {
        source.setAttribute("src", meta.src);
        source.setAttribute("type", "video/mp4");
      }
      video.setAttribute("src", meta.src);
      try { video.load(); } catch (e) {}
    }
    document.querySelectorAll("button[data-hh-ad-lang]").forEach((btn) => {
      const on = btn.getAttribute("data-hh-ad-lang") === lang;
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }
  function bindAdCard() {
    const card = document.getElementById("hh-ad");
    if (!card || card.dataset.hhAdBound) return;
    card.dataset.hhAdBound = "1";
    card.addEventListener("click", (e) => {
      const btn = e.target && e.target.closest && e.target.closest("button[data-hh-ad-lang]");
      if (btn) {
        e.preventDefault();
        setAdLang(btn.getAttribute("data-hh-ad-lang"));
        return;
      }
    });
    setAdLang(adLangFromSite());
  }

  const TOWNS = ["Charlestown", "Sellersburg", "Jeffersonville", "Clarksville", "New Albany"];
  const SERVICES = ["Cleaning", "Gutters", "Yard work", "Handyman", "Hauling & Junk Removal", "Local Moving & Delivery", "Mechanics / Mobile Mechanics", "Roofing", "Concrete", "Fence Building", "Property maintenance", "Other"];
  const STORE_KEY = "handhop-store";

  // Destination for Pick Up Jobs and Pick a Pro forms (sent through FormSubmit).
  const CAPTURE_EMAIL = "handhop@klcautomation.net";
  // Copy of every "Rather talk first?" message to jacob@ (lands in Outlook). handhop@ mail goes to
  // GoDaddy Conversations, which notifies Gmail carr79267, so Outlook never saw these messages.
  const CAPTURE_CC = "jacob@klcautomation.net";
  const CAPTURE_ENDPOINT = "https://formsubmit.co/ajax/" + encodeURIComponent(CAPTURE_EMAIL);
  // Post a Job Google Form (same form as the Post a Job button). Pick a Pro
  // writes here so requests land on the Jobs tab. Do not also FormSubmit:
  // that would notify twice.
  const JOBS_FORM_ACTION = "https://docs.google.com/forms/d/e/1FAIpQLSf12oLdz_XabCweFRCHaUOoyW_q1bLOdeAIMZYI77_ugEsr9w/formResponse";
  const JOBS_FORM_ENTRIES = {
    name: "entry.1342897581",
    phone: "entry.248510958",
    email: "entry.1598188147",
    jobType: "entry.1995793447",
    description: "entry.1392224662",
    city: "entry.1521947753",
  };
  // Pick a Pro also saves the request as a lead in the HandHop app (Jobs & Leads). Additive only:
  // it runs alongside the Jobs-sheet send, never blocks it, and fails silently. The anon key is the
  // public browser key (same one the /app/ uses); the database only lets it call hh_public_request.
  const LEAD_RPC_URL = "https://qxyhgtzyvwzjdpreszvk.supabase.co/rest/v1/rpc/hh_public_request";
  const LEAD_RPC_KEY = "sb_publishable_T_SN-bIc6ZPVczlbVlIvGg_C53uDkGU";
  const LEAD_TIMEOUT_MS = 8000;
  const TERMS_VERSION = "2026-12-01";
  const consentCard = (strong, small) =>
    `<label class="wide consent-card"><input type="checkbox" name="Agreed to Terms" value="Yes" required><span class="consent-text"><strong>${strong}</strong><small>${small}</small></span></label>`;
  const TERMS_LINKS = `<a href="/terms/" target="_blank" rel="noopener">Terms of Service</a> and <a href="/privacy/" target="_blank" rel="noopener">Privacy Policy</a>`;
  // Built when the pop-up opens so the consent follows the current EN/ES choice.
  const privacyNote = () =>
    consentCard(t(`I agree to the ${TERMS_LINKS}. I am 18 or older and an independent business, not an employee of KLC Automation LLC.`),
      t(`I am solely responsible for my licenses, permits, insurance (including auto and cargo for hauling or moving), taxes, pricing, and work. I will hold KLC Automation LLC harmless as the Terms describe.`));
  const PICK_A_PRO_NOTE =
    `<p class="form-legal wide">If it goes on the board, it shows the work, town and timing, never your phone, email or street address.</p>` +
    consentCard(`I agree to the ${TERMS_LINKS}.`,
      `HandHop only connects you with independent pros. KLC Automation LLC is not responsible for their work, pricing, or damages. I will check their license and insurance, and it is OK to contact me by email, call, or text about this request.`);
  const TERMS_REQUIRED = "Please check the box to agree to the Terms of Service and Privacy Policy before sending.";
  const SEND_ERROR = "We couldn’t send that just now. Please try again in a minute.";

  // Built-in copy of the example jobs. The board loads /jobs.json; these are
  // shown only if jobs.json can't be loaded or has no usable jobs.
  const EXAMPLE_JOBS = [
    {
      id: "example-cleaning-clarksville",
      title: "Shower glass cleaning",
      city: "Clarksville",
      service: "Cleaning",
      timing: "Tomorrow afternoon",
      budget: 12000,
      preference: "Any qualified crew",
      detail: "Clean the shower glass at a home in Clarksville. This is an example job, shown so you can see how the board works.",
      example: true,
    },
    {
      id: "example-gutters-jeffersonville",
      title: "Gutter cleaning",
      city: "Jeffersonville",
      service: "Gutters",
      timing: "This week",
      budget: "",
      preference: "Any qualified crew",
      detail: "Clear the gutters at a house in Jeffersonville. This is an example job, shown so you can see how the board works.",
      example: true,
    },
    {
      id: "example-yard-newalbany",
      title: "Leaf cleanup",
      city: "New Albany",
      service: "Yard work",
      timing: "This weekend",
      budget: 8000,
      preference: "Any qualified crew",
      detail: "Rake and haul leaves from a yard in New Albany. This is an example job, shown so you can see how the board works.",
      example: true,
    },
  ];

  const JOBS_URL = "./jobs.json";
  const JOBS_TIMEOUT_MS = 4000;
  const SEND_TIMEOUT_MS = 30000;
  const DUPLICATE_WINDOW_MS = 2 * 60 * 1000;
  const REQUEST_SENT = "Thanks, your request was sent. If you don’t hear back within a day, email handhop@klcautomation.net.";
  const CONTACT_SENT = "Thanks, we got your details. We’ll be in touch.";
  const sentMessage = (kind) => (kind === "contractor-contact" ? CONTACT_SENT : REQUEST_SENT);
  const SENDING_LABEL = "Sending…";
  const OFFLINE_ERROR = "You’re offline. Check your connection and try again.";
  // Last line of defence; tools/check_jobs.py is the real gate before publishing.
  const PRIVATE_TEXT = [
    /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i,
    /(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/,
  ];

  const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");

  function postedTime(job) {
    const t = Date.parse(job.posted || "");
    return Number.isNaN(t) ? 0 : t;
  }

  // Map one jobs.json entry (title, category, town, when, budget in whole
  // dollars or null, posted, example, optional id and detail) to a board job.
  function toJob(raw, index) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const title = text(raw.title, 90);
    const city = text(raw.town, 40);
    if (!title || !city) return null;
    const dollars = Number(raw.budget);
    const job = {
      id: text(raw.id, 80) || `job-${index + 1}`,
      title,
      city,
      service: text(raw.category, 40) || "Other",
      timing: text(raw.when, 60),
      budget: raw.budget == null || raw.budget === "" || !Number.isFinite(dollars) || dollars <= 0 ? "" : Math.round(dollars * 100),
      detail: text(raw.detail, 400),
      posted: text(raw.posted, 30),
      example: raw.example === true,
    };
    const all = [job.title, job.city, job.service, job.timing, job.detail].join(" ");
    if (PRIVATE_TEXT.some((re) => re.test(all))) return null;
    return job;
  }

  const CATEGORY_MAP = {
    "Yard cleanup": "Yard work",
    "Yard work": "Yard work",
    "Cleaning": "Cleaning",
    "Gutters": "Gutters",
    "Handyman": "Handyman",
    "Property maintenance": "Property maintenance",
    "Hauling & Junk Removal": "Hauling & Junk Removal",
    "Haul away": "Hauling & Junk Removal",
    "Local Moving & Delivery": "Local Moving & Delivery",
    "Mechanics / Mobile Mechanics": "Mechanics / Mobile Mechanics",
    "Mobile Mechanic": "Mechanics / Mobile Mechanics",
    "Roofing": "Roofing",
    "Roof Repair": "Roofing",
    "Concrete": "Concrete",
    "Concrete & Flatwork": "Concrete",
    "Fence Building": "Fence Building",
    "Fence Building & Repair": "Fence Building"
  };

  function mapCategory(value) {
    const raw = text(value, 40);
    return CATEGORY_MAP[raw] || raw || "Other";
  }

  function budgetLabel(job) {
    const note = job && text(job.budgetNote, 80);
    if (note) return note;
    return cash(job && job.budget);
  }

  function toLiveJob(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const title = text(raw.title, 90);
    const city = text(raw.town_or_zip || raw.townOrZip, 80);
    if (!title || !city) return null;
    const job = {
      id: text(raw.id, 80) || "",
      title,
      city,
      service: mapCategory(raw.category),
      timing: text(raw.timing, 80),
      budget: "",
      budgetNote: text(raw.budget_note || raw.budgetNote, 80),
      detail: "",
      posted: text(raw.created_at || raw.createdAt || raw.posted, 40),
      example: false,
      live: true
    };
    if (!job.id) return null;
    const all = [job.title, job.city, job.service, job.timing, job.budgetNote].join(" ");
    if (PRIVATE_TEXT.some((re) => re.test(all))) return null;
    return job;
  }

  function parseLiveJobs(data) {
    const list = Array.isArray(data) ? data : data && Array.isArray(data.jobs) ? data.jobs : null;
    if (!list) return [];
    const seen = new Set();
    const jobs = [];
    list.forEach((raw, i) => {
      const job = toLiveJob(raw);
      if (!job) return;
      while (seen.has(job.id)) job.id += "-" + (i + 1);
      seen.add(job.id);
      jobs.push(job);
    });
    return jobs;
  }

  function refreshTowns(jobs) {
    const extra = [];
    (jobs || []).forEach((j) => {
      const city = text(j && j.city, 80);
      if (city && !TOWNS.includes(city) && !extra.includes(city)) extra.push(city);
    });
    state.towns = TOWNS.concat(extra.sort());
  }

  // Real jobs first (newest first), then examples in file order.
  function orderJobs(jobs) {
    const real = jobs.filter((j) => !j.example).sort((a, b) => postedTime(b) - postedTime(a));
    return real.concat(jobs.filter((j) => j.example));
  }

  function parseJobs(data) {
    const list = Array.isArray(data) ? data : data && Array.isArray(data.jobs) ? data.jobs : null;
    if (!list) return null;
    const seen = new Set();
    const jobs = [];
    list.forEach((raw, i) => {
      const job = toJob(raw, i);
      if (!job) return;
      while (seen.has(job.id)) job.id += "-" + (i + 1);
      seen.add(job.id);
      jobs.push(job);
    });
    return orderJobs(jobs);
  }

  async function fetchJobs() {
    const controller = "AbortController" in window ? new AbortController() : null;
    const timer = window.setTimeout(() => controller && controller.abort(), JOBS_TIMEOUT_MS);
    try {
      // Network-first: revalidate with the server so new posts show up.
      const response = await fetch(JOBS_URL, {
        cache: "no-cache",
        headers: { Accept: "application/json" },
        signal: controller ? controller.signal : undefined,
      });
      if (!response.ok) return null;
      return parseJobs(await response.json());
    } catch {
      return null;
    } finally {
      window.clearTimeout(timer);
    }
  }

  const state = {
    towns: TOWNS,
    services: SERVICES,
    jobs: EXAMPLE_JOBS.slice(),
    jobsLoaded: false,
  };

  let town = "All towns";
  let service = "All services";
  let query = "";

  const options = (values, value) =>
    values
      .map((x) => `<option value="${esc(x)}"${x === value ? " selected" : ""}>${esc(t(x))}</option>`)
      .join("");

  const button = (text, action, value = "", cls = "") =>
    `<button type="button"${cls ? ` class="${cls}"` : ""} data-action="${action}" data-id="${esc(value)}">${esc(t(text))}</button>`;

  const input = (name, label, value = "", type = "text", required = false, max = 120) =>
    `<label>${esc(t(label))}<input name="${esc(name)}" type="${type}" maxlength="${max}" value="${esc(value)}"${required ? " required" : ""}></label>`;

  const select = (name, label, values, value) =>
    `<label>${esc(t(label))}<select name="${esc(name)}">${options(values, value)}</select></label>`;

  const textarea = (name, label, limit, value = "") =>
    `<label class="wide">${esc(t(label))}<textarea name="${esc(name)}" maxlength="${limit}" required>${esc(value)}</textarea></label>`;

  const honeyField = () =>
    `<label class="honey" aria-hidden="true">${esc(t("Leave this blank"))} <input name="_honey" type="text" tabindex="-1" autocomplete="off"></label>`;

  function loadStore() {
    try {
      const raw = window.localStorage.getItem(STORE_KEY);
      const data = raw ? JSON.parse(raw) : {};
      return {
        submissions: Array.isArray(data.submissions) ? data.submissions : [],
      };
    } catch {
      return { submissions: [] };
    }
  }

  function saveStore(data) {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(data));
  }

  function rememberSubmission(kind, payload) {
    try {
      const store = loadStore();
      store.submissions.push({ kind, payload, at: Date.now() });
      saveStore(store);
    } catch {
      /* Storage is optional. The sent form is what matters. */
    }
  }

  function cash(cents) {
    if (cents == null || cents === "") return t("Quote needed");
    const n = Number(cents);
    if (Number.isNaN(n)) return t("Quote needed");
    return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n / 100) + t(" budget");
  }

  function show(title, body, subtitle) {
    $("#panel").innerHTML =
      `<div class="modal-head"><div class="modal-title"><h2 id="dialog-title">${esc(t(title))}</h2>` +
      (subtitle ? `<p class="form-subtitle">${esc(t(subtitle))}</p>` : "") +
      `</div>${button("Close", "close")}</div>${body}`;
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

  function categoryButtons() {
    const values = ["All services", ...state.services];
    return values
      .map(
        (name) =>
          `<button type="button" class="category" aria-pressed="${name === service}" data-action="filter-service" data-id="${esc(name)}">${esc(t(name === "All services" ? "All work" : name))}</button>`
      )
      .join("");
  }

  // Sample note + heading: only while every loaded job is an example.
  function samplesOnly() {
    return state.jobsLoaded && state.jobs.length > 0 && state.jobs.every((j) => j.example);
  }

  function updateExampleNote() {
    const note = $("#example-note");
    if (note) note.hidden = !samplesOnly();
    const title = $("#jobs-title");
    if (title) title.textContent = samplesOnly() ? t("Sample jobs") : t("Nearby jobs");
  }

  function renderJobs() {
    updateExampleNote();
    if (!state.jobsLoaded) {
      $("#list").innerHTML = `<p class="loading">${t("Loading jobs…")}</p>`;
      return;
    }
    const term = query.trim().toLowerCase();
    const jobs = state.jobs.filter(
      (j) =>
        (town === "All towns" || j.city === town) &&
        (service === "All services" || j.service === service) &&
        (!term || [j.title, j.city, j.service, j.detail, j.timing, j.budgetNote].some((value) => String(value || "").toLowerCase().includes(term)))
    );
    $("#job-count").textContent = "";
    if (jobs.length) {
      $("#list").innerHTML =
        '<div class="job-grid">' +
        jobs
          .map((j) => {
            const badge = j.example
              ? `<span class="example-badge">${esc(t("Example"))}</span> `
              : (j.live ? '<span class="live-badge">Open job</span> ' : "");
            // Sample jobs are HandHop's own copy, so they follow the EN | ES toggle. Real jobs keep the homeowner's words.
            const svc = j.example ? t(j.service) : j.service;
            const ttl = j.example ? t(j.title) : j.title;
            const tmg = j.example && j.timing ? t(j.timing) : j.timing;
            return (
              `<article class="job-card"><div class="job-label">${badge}${esc(svc)}</div>` +
              `<div class="job-body"><h3>${esc(ttl)}</h3><p>${esc(j.city)} · ${esc(tmg || t("Timing flexible"))}</p>` +
              `<div class="job-bottom"><strong>${esc(budgetLabel(j))}</strong>${button("View job", "view", j.id, "btn")}</div></div></article>`
            );
          })
          .join("") +
        "</div>";
      return;
    }
    const nonePosted = state.jobs.length === 0;
    $("#list").innerHTML =
      `<div class="empty"><h3>${nonePosted ? t("No jobs on the board yet") : t("No jobs match this view")}</h3>` +
      `<p>${nonePosted
        ? t("Nothing is listed right now. Always free for homeowners. Crews pay zero lead fees.")
        : t("Try another town or service, or pick a pro.")}</p>` +
      button("Pick a Pro", "post", "", "primary") +
      " " +
      button("Pick Up Jobs", "join") +
      "</div>";
  }

  function render() {
    $("#location").innerHTML =
      `<label>${t("Browse near")} <select id="town">${options(["All towns", ...state.towns], town)}</select></label>`;
    $("#filters").innerHTML =
      `<div class="browse-tools"><label class="search-label" for="search">${t("Search jobs")}</label>` +
      `<input id="search" type="search" placeholder="Try gutters or yard cleanup" value="${esc(query)}" maxlength="90">` +
      `<div class="categories" role="group" aria-label="Service categories">${categoryButtons()}</div></div>`;
    const searchEl = $("#search");
    if (searchEl) searchEl["place" + "holder"] = t("Try gutters or yard cleanup");
    renderJobs();
  }

  function isPhoneOrEmail(value) {
    const v = String(value || "").trim();
    if (/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(v)) return true;
    const digits = v.replace(/\D/g, "");
    return digits.length >= 10 && digits.length <= 15;
  }

  function isEmail(value) {
    return /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(String(value || "").trim());
  }

  function jobTypeValue(service) {
    const s = String(service || "").trim();
    if (s === "Yard work") return "Yard cleanup";
    if (s === "Property maintenance") return "Other";
    if (s === "Cleaning" || s === "Gutters" || s === "Handyman" || s === "Other") return s;
    return "Other";
  }

  function jobsSheetBody(payload) {
    const contact = String(payload["Phone or email"] || "").trim();
    const params = new URLSearchParams();
    params.set(JOBS_FORM_ENTRIES.name, String(payload.Name || "").trim());
    // Phone is required on the Google Form. If the homeowner gave only an
    // email, send it in Phone so the required field is filled, and in Email.
    params.set(JOBS_FORM_ENTRIES.phone, contact);
    if (isEmail(contact)) params.set(JOBS_FORM_ENTRIES.email, contact);
    params.set(JOBS_FORM_ENTRIES.jobType, jobTypeValue(payload.Service));
    // The Jobs sheet dropdown has fixed choices, so hauling and moving go in as "Other" with the service named up front.
    const svcName = String(payload.Service || "").trim();
    const svcTag = /^(Hauling & Junk Removal|Local Moving & Delivery|Mechanics \/ Mobile Mechanics|Roofing|Concrete|Fence Building)$/.test(svcName) ? "[" + svcName + "] " : "";
    params.set(JOBS_FORM_ENTRIES.description, svcTag + String(payload["Job description"] || "").trim());
    params.set(JOBS_FORM_ENTRIES.city, String(payload["Town or ZIP"] || "").trim());
    return params;
  }

  async function sendJobsSheet(payload) {
    const controller = "AbortController" in window ? new AbortController() : null;
    const timer = window.setTimeout(() => controller && controller.abort(), SEND_TIMEOUT_MS);
    try {
      await fetch(JOBS_FORM_ACTION, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: jobsSheetBody(payload).toString(),
        signal: controller ? controller.signal : undefined,
      });
    } catch (err) {
      // no-cors hides the status, so a timeout cannot be treated as delivered.
      throw new Error(SEND_ERROR);
    } finally {
      window.clearTimeout(timer);
    }
  }

  async function sendCapture(payload) {
    const controller = "AbortController" in window ? new AbortController() : null;
    const timer = window.setTimeout(() => controller && controller.abort(), SEND_TIMEOUT_MS);
    try {
      const response = await fetch(CAPTURE_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        signal: controller ? controller.signal : undefined,
        body: JSON.stringify({
          ...payload,
          _template: "table",
          _cc: CAPTURE_CC,
        }),
      });
      let data = null;
      try {
        data = await response.json();
      } catch {
        data = null;
      }
      const failed =
        !response.ok ||
        (data && (data.error || data.success === "false" || data.success === false));
      if (failed) throw new Error(SEND_ERROR);
      return data;
    } catch (err) {
      if (err && err.message === SEND_ERROR) throw err;
      // FormSubmit can take a long time to answer after it has already
      // delivered the mail. A timeout is treated as sent, not as an error.
      if (err && err.name === "AbortError") return { timedOut: true };
      throw new Error(SEND_ERROR);
    } finally {
      window.clearTimeout(timer);
    }
  }

  function saveLead(payload) {
    try {
      if (typeof fetch !== "function") return;
      const controller = "AbortController" in window ? new AbortController() : null;
      const timer = window.setTimeout(() => controller && controller.abort(), LEAD_TIMEOUT_MS);
      fetch(LEAD_RPC_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: LEAD_RPC_KEY,
          Authorization: "Bearer " + LEAD_RPC_KEY,
        },
        signal: controller ? controller.signal : undefined,
        body: JSON.stringify({
          p_name: String(payload.Name || "").trim(),
          p_contact: String(payload["Phone or email"] || "").trim(),
          p_town: String(payload["Town or ZIP"] || "").trim(),
          p_service: String(payload.Service || "").trim(),
          p_details: String(payload["Job description"] || "").trim(),
          p_terms_accepted: payload["Agreed to Terms"] === "Yes",
          p_terms_version: TERMS_VERSION,
        }),
      })
        .catch(() => {})
        .finally(() => window.clearTimeout(timer));
    } catch {}
  }

  function formValues(form) {
    const payload = {};
    for (const [key, value] of new FormData(form).entries()) {
      payload[key] = String(value);
    }
    return payload;
  }

  function sendKey(kind, payload) {
    const fields = Object.keys(payload)
      .filter((k) => k.charAt(0) !== "_")
      .sort()
      .map((k) => [k, String(payload[k] || "").trim().replace(/\s+/g, " ").toLowerCase()]);
    return `${kind}|${JSON.stringify(fields)}`;
  }

  const recentSends = {};
  function recentlySent(key) {
    try {
      const stored = window.sessionStorage.getItem(`handhop-sent:${key}`);
      if (stored) return Date.now() - Number(stored) < DUPLICATE_WINDOW_MS;
    } catch {}
    const at = recentSends[key];
    return Boolean(at) && Date.now() - at < DUPLICATE_WINDOW_MS;
  }
  function markSent(key) {
    const now = Date.now();
    recentSends[key] = now;
    try {
      window.sessionStorage.setItem(`handhop-sent:${key}`, String(now));
    } catch {}
  }

  function paintRequestSent(kind) {
    const dialog = $("#dialog");
    const panel = dialog ? dialog.querySelector("#panel") : $("#panel");
    if (!dialog || !panel) return;
    panel.innerHTML =
      `<div class="modal-head"><div class="modal-title"><h2 id="dialog-title">${t("Request sent")}</h2></div>${button("Close", "close")}</div>` +
      `<div class="panel-body"><p class="form-success">${esc(t(sentMessage(kind)))}</p>${button("Close", "close", "", "primary")}</div>`;
    dialog.dataset.state = "sent";
    if (!dialog.open) dialog.showModal();
    const heading = panel.querySelector("h2");
    if (heading) {
      heading.tabIndex = -1;
      heading.focus();
    }
  }

  function showRequestSent(kind) {
    paintRequestSent(kind);
    // Re-apply only if something immediately puts the form back (hash, reset, or a late paint).
    const again = () => {
      const dialog = $("#dialog");
      if (dialog && dialog.dataset.state === "sent" && !dialog.querySelector(".form-success")) paintRequestSent(kind);
    };
    requestAnimationFrame(again);
    window.setTimeout(again, 0);
  }

  function bindCaptureForm(form, { validate, subject, kind, transport }) {
    form.setAttribute("method", "dialog");
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      event.stopPropagation();
      const errorEl = form.querySelector(".error");
      errorEl.textContent = "";
      const payload = formValues(form);
      payload._subject = subject;
      payload._template = "table";
      const problem = validate(payload);
      if (problem) {
        errorEl.textContent = problem;
        return;
      }
      const submitBtn = form.querySelector("[type='submit']");
      const key = sendKey(kind, payload);
      if (recentlySent(key)) {
        showRequestSent(kind);
        return;
      }
      const idleLabel = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = t(SENDING_LABEL);
      try {
        if (typeof navigator !== "undefined" && navigator.onLine === false) {
          throw new Error(OFFLINE_ERROR);
        }
        const honey = String(payload._honey || "").trim();
        if (!honey) {
          if (kind === "pick-a-pro") saveLead(payload);   // not awaited: never blocks or breaks the send below
          if (transport === "jobs-sheet") await sendJobsSheet(payload);
          else await sendCapture(payload);
        }
        markSent(key);
        rememberSubmission(kind, payload);
        submitBtn.disabled = true;
        showRequestSent(kind);
      } catch (err) {
        if (!form.isConnected) return;
        errorEl.textContent = (err && err.message) || t(SEND_ERROR);
        submitBtn.disabled = false;
        submitBtn.textContent = idleLabel;
      }
    });
  }

  function joinPro() {
    show(
      "Pick Up Jobs (crew pop-up)",
      `<div class="panel-body join-start">` +
        `<p>${esc(t("Always free for homeowners. Crews pay zero lead fees."))}</p>` +
        `<p class="join-links"><a class="button primary" href="/join/?next=contractor">${esc(t("Join as a crew"))}</a></p>` +
        `<p class="checkout-note">By continuing to checkout you agree to our <a href="/terms/">Terms of Service</a> and <a href="/privacy/">Privacy Policy</a>, and confirm you are an independent business solely responsible for your own licenses, permits, and insurance.</p>` +
        `</div>` +
        `<h3>${esc(t("Rather talk first?"))}</h3>` +
        `<form id="join-form" method="dialog" novalidate><div class="grid">` +
        `<p class="notice wide">${esc(t("Send your details and we’ll get back to you."))}</p>` +
        input("Name", "Your name or crew name", "", "text", true, 90) +
        input("Phone or email", "Phone or email", "", "text", true, 120) +
        input("Town or ZIP", "Town or ZIP", "", "text", true, 40) +
        select("Trade", "What kind of work do you do?", state.services, state.services[0]) +
        honeyField() +
        privacyNote() +
        `</div><p class="error" role="alert"></p>` +
        `<button class="primary" type="submit">${esc(t("Ask us to get in touch"))}</button></form>`,
      "For crews"
    );
    bindCaptureForm($("#join-form"), {
      kind: "contractor-contact",
      subject: "HandHop: contractor wants to talk",
      validate(payload) {
        if (!String(payload.Name || "").trim() || !String(payload["Phone or email"] || "").trim() || !String(payload["Town or ZIP"] || "").trim()) {
          return "Name, a phone or email, and a town or ZIP are required.";
        }
        if (!isPhoneOrEmail(payload["Phone or email"])) {
          return "Enter a phone number or an email address.";
        }
        if (payload["Agreed to Terms"] !== "Yes") return TERMS_REQUIRED;
        return "";
      },
    });
    if (window.HH_I18N && typeof window.HH_I18N.applyDom === "function") window.HH_I18N.applyDom();
  }

  function postJob(requestedService) {
    const category = state.services.includes(requestedService)
      ? requestedService
      : service !== "All services" && state.services.includes(service)
        ? service
        : "Handyman";
    const townPreset = town === "All towns" ? "" : town;
    show(
      "Pick a Pro",
      `<form id="post-form" method="dialog" novalidate><div class="grid">` +
        input("Name", "Your name", "", "text", true, 90) +
        input("Phone or email", "Phone or email", "", "text", true, 120) +
        input("Town or ZIP", "Town or ZIP", townPreset, "text", true, 40) +
        select("Service", "What kind of help?", state.services, category) +
        textarea("Job description", "What needs doing?", 600) +
        honeyField() +
        `<p class="notice wide">Always free for homeowners. Post what you need, no cost. We’ll review your request and get back to you.</p>` +
        PICK_A_PRO_NOTE +
        `</div><p class="error" role="alert"></p>` +
        `<button class="primary" type="submit">Send request</button></form>`,
      "For homeowners and businesses"
    );
    bindCaptureForm($("#post-form"), {
      kind: "pick-a-pro",
      transport: "jobs-sheet",
      subject: "HandHop: new Pick a Pro request",
      validate(payload) {
        if (!String(payload.Name || "").trim() || !String(payload["Phone or email"] || "").trim() || !String(payload["Town or ZIP"] || "").trim()) {
          return "Name, a phone or email, and a town or ZIP are required.";
        }
        if (!isPhoneOrEmail(payload["Phone or email"])) {
          return "Enter a phone number or an email address.";
        }
        if (!String(payload["Job description"] || "").trim()) {
          return "Please describe what needs doing.";
        }
        if (payload["Agreed to Terms"] !== "Yes") return TERMS_REQUIRED;
        return "";
      },
    });
  }

  function view(id) {
    const j = state.jobs.find((x) => x.id === id);
    if (!j) return;
    const exampleNote = j.example
      ? `<p class="notice">${t("This is an example job, shown so you can see how the board works. Always free for homeowners. Crews pay zero lead fees.")}</p>`
      : "";
    const action = j.example
      ? button("Pick Up Jobs", "join", "", "primary")
      : button("I’m interested", "join", "", "primary");
    show(
      j.example ? t(j.title) : j.title,
      `<div class="panel-body">` +
        (j.example ? `<p class="job-label"><span class="example-badge">${t("Example")}</span> ${esc(t(j.service))}</p>` : (j.live ? `<p class="job-label"><span class="live-badge">${t("Open job")}</span> ${esc(t(j.service))}</p>` : `<p>${esc(j.city)} · ${esc(t(j.service))} · ${esc(budgetLabel(j))}</p>`)) +
        (j.example || j.live ? `<p>${esc(j.city)} · ${esc(budgetLabel(j))}</p>` : "") +
        (j.detail ? `<p class="detail">${esc(j.example ? t(j.detail) : j.detail)}</p>` : "") +
        `<p>${esc(j.example && j.timing ? t(j.timing) : (j.timing || t("Timing to be arranged")))}</p>` +
        exampleNote +
        action +
        "</div>"
    );
  }

  function isContractorView() {
    return document.documentElement.dataset.view === "contractor";
  }

  function syncOpenSlotsVisibility() {
    const section = document.getElementById("open-slots");
    if (!section) return;
    if (isContractorView()) {
      section.hidden = true;
      return;
    }
    // No real future slots: hide the whole section (and links to it) so visitors never see empty or stale availability.
    const none = section.dataset.noSlots === "1";
    section.hidden = none;
    document.querySelectorAll('a[href="#open-slots"]').forEach((a) => { a.hidden = none; });
  }

  // Customer | Contractor split. The audience lives on <html data-view>, in the URL
  // as ?tab=contractor (ad landing links also accept ?role=contractor or #for-crews),
  // and keeps any other query params (like ?lang=es) intact.
  function viewFromUrl() {
    try {
      const q = new URLSearchParams(location.search);
      const tab = String(q.get("tab") || q.get("role") || "").toLowerCase();
      const hash = (location.hash || "").replace(/^#/, "").toLowerCase();
      if (tab === "contractor" || tab === "crew" || tab === "crews") return "contractor";
      if (hash === "for-crews" || hash === "contractor-view" || hash === "contractors") return "contractor";
    } catch (e) {}
    return "customer";
  }

  function viewUrl(viewName) {
    const q = new URLSearchParams(location.search);
    q.delete("role");
    if (viewName === "contractor") q.set("tab", "contractor");
    else q.delete("tab");
    const qs = q.toString();
    return location.pathname + (qs ? "?" + qs : "");
  }

  function scrollToSwitcher(force) {
    const sw = document.querySelector(".view-switch");
    if (!sw) return;
    const header = document.querySelector(".site-header");
    const headerH = header ? header.getBoundingClientRect().height : 0;
    const top = sw.getBoundingClientRect().top;
    // Already comfortably in view: leave the page where it is unless asked to scroll.
    if (!force && top >= headerH && top <= window.innerHeight * 0.55) return;
    const dest = Math.max(0, window.scrollY + top - headerH - 8);
    try { window.scrollTo({ top: dest, behavior: "smooth" }); } catch (e) { window.scrollTo(0, dest); }
  }

  function switchView(viewName, opts) {
    if (viewName !== "contractor" && viewName !== "customer") return;
    opts = opts || {};
    const changed = document.documentElement.dataset.view !== viewName;
    document.documentElement.dataset.view = viewName;
    document.querySelectorAll("[data-action='view-mode']").forEach((control) => {
      control.setAttribute("aria-pressed", String(control.dataset.id === viewName));
    });
    syncOpenSlotsVisibility();
    if (changed && viewName === "contractor") {
      const ad = document.getElementById("hh-ad-video");
      if (ad && typeof ad.pause === "function") { try { ad.pause(); } catch (e) {} }
    }
    if (changed && viewName === "customer") {
      // The crews map was laid out while hidden when the page landed on Contractor.
      setTimeout(() => { try { window.dispatchEvent(new Event("resize")); } catch (e) {} }, 60);
    }
    if (opts.history !== false) {
      try {
        const url = viewUrl(viewName);
        const cur = location.pathname + location.search;
        if (url !== cur || location.hash) {
          const fn = opts.history === "replace" || !changed ? "replaceState" : "pushState";
          history[fn]({ hhView: viewName }, "", url);
        }
      } catch (e) {}
    }
    if (opts.silent) return;
    scrollToSwitcher(!!opts.force);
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
        `<div class="demo-card"><h3>Example quote · $120</h3><p>We can clean the shower glass tomorrow at 2:15 p.m. for $120. Would that work for you?</p></div>` +
        `<p>Awaiting owner approval. No message is sent in this demo.</p>` +
        button("See the approval", "pilot-demo", "approved") +
        " " +
        button("Back", "pilot-demo", "match"),
      "customer-start":
        `<p style="margin:0.8rem 1.15rem 0">You need your shower glass cleaned in Clarksville. You’re free tomorrow between 2 and 4 p.m.</p>` +
        `<div class="demo-card"><h3>Shower glass cleaning</h3><p>Tomorrow, 2–4 p.m. · $120 budget</p></div>` +
        button("See the request", "pilot-demo", "customer-request"),
      "customer-request":
        `<div class="demo-card"><h3>Request ready for review</h3><p>Clarksville · Shower glass cleaning · Tomorrow, 2–4 p.m.</p></div>` +
        `<p>HandHop reviews the request before it appears on the job board.</p>` +
        button("See the example quote", "pilot-demo", "customer-quote") +
        " " +
        button("Back", "pilot-demo", "customer-start"),
      "customer-quote":
        `<div class="demo-card"><h3>Example crew quote · $120</h3><p>We can clean the shower glass tomorrow at 2:15 p.m. Would that work for you?</p></div>` +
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
      customer ? "Pick a Pro" : "Fill a gap in your schedule",
      `<p class="sample-label">Demo · example job and schedule</p>${demoSwitch}${screens[step] || screens.opening}`
    );
  }

  function openFromHash() {
    const hash = (location.hash || "").replace(/^#/, "").toLowerCase();
    const dialog = $("#dialog");
    const sentOpen = dialog && dialog.open && dialog.dataset.state === "sent";
    const formHash = hash === "pick-up-jobs" || hash === "join" || hash === "crew" || hash === "pick-a-pro" || hash === "post" || hash === "job";
    // A hash (or a replay of the same hash) must not replace the visible "Request sent" panel with a blank form.
    if (sentOpen && formHash) return;
    if (hash === "pick-up-jobs" || hash === "join" || hash === "crew") joinPro();
    else if (hash === "pick-a-pro" || hash === "post" || hash === "job") postJob();
    else {
      if (hash === "for-crews" || hash === "contractor-view" || hash === "contractors") {
        // Ad landing: show the Contractor side from its top, not from the middle of the page.
        switchView("contractor", { history: "replace", silent: true });
        const hero = document.getElementById("contractor-view");
        if (hero) {
          const header = document.querySelector(".site-header");
          const headerH = header ? header.getBoundingClientRect().height : 0;
          const html = document.documentElement;
          const prevB = html.style.scrollBehavior;
          html.style.scrollBehavior = "auto";
          window.scrollTo(0, Math.max(0, window.scrollY + hero.getBoundingClientRect().top - headerH - 70));
          html.style.scrollBehavior = prevB;
        }
        return;
      }
      const hashEl = hash ? document.getElementById(hash) : null;
      if (hash === "open-slots" || (hashEl && hashEl.closest(".aud-customer") && isContractorView())) {
        switchView("customer", { silent: true, history: "replace" });
      } else if (hashEl && hashEl.closest(".aud-contractor") && !isContractorView()) {
        switchView("contractor", { silent: true, history: "replace" });
      }
      const wasOpen = !!(dialog && dialog.open);
      const scrollToHash = () => {
        if (!hash) return;
        const el = document.getElementById(hash);
        if (!el) return;
        const header = document.querySelector(".site-header");
        const headerH = header ? header.getBoundingClientRect().height : 0;
        const top = window.scrollY + el.getBoundingClientRect().top - headerH - 8;
        const html = document.documentElement;
        const prev = html.style.scrollBehavior;
        html.style.scrollBehavior = "auto";
        window.scrollTo(0, Math.max(0, top));
        html.style.scrollBehavior = prev;
      };
      if (wasOpen) {
        dialog.addEventListener("close", () => setTimeout(scrollToHash, 50), { once: true });
        dialog.close();
        setTimeout(scrollToHash, 50);
        setTimeout(scrollToHash, 200);
      } else {
        if (dialog && dialog.open) dialog.close();
        scrollToHash();
      }
    }
  }

  function act(action, id) {
    switch (action) {
      case "view-mode":
        return switchView(id);
      case "for-crews":
        return switchView("contractor", { force: true });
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
        return postJob(id);
      case "join":
      case "crew":
        return joinPro();
      case "view":
        return view(id);
      case "close":
        return $("#dialog").close();
      default:
        return;
    }
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-action]");
    if (!b) return;
    try {
      act(b.dataset.action, b.dataset.id);
    } catch (err) {
      toast(err.message || t("Something went wrong."));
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
  $("#dialog").addEventListener("close", () => {
    delete $("#dialog").dataset.state;
  });

  window.addEventListener("hashchange", openFromHash);
  window.addEventListener("popstate", () => {
    const hash = (location.hash || "").replace(/^#/, "").toLowerCase();
    if (hash && hash !== "for-crews") return;
    switchView(viewFromUrl(), { silent: true, history: false });
  });
  // Keep ?lang= in the address bar in step with the EN | ES toggle (only when it is already there).
  document.addEventListener("hh:langchange", (e) => {
    try {
      const q = new URLSearchParams(location.search);
      if (!q.has("lang")) return;
      q.set("lang", (e.detail && e.detail.lang) === "es" ? "es" : "en");
      history.replaceState(history.state, "", location.pathname + "?" + q.toString() + location.hash);
    } catch (err) {}
  });
  switchView(viewFromUrl(), { silent: true, history: false });

  // Homepage "Crews in your area" box.
  // Prefer live rows from hh_list_public_open_slots (anon RPC). If that is
  // empty, offline, or errors, fall back to open-slots.json, then the static
  // HTML / inline JSON already on the page.
  // Rendered fields only: when, area (plus optional route_label), window,
  // description, cta, href, and - only when the crew opted in - Call/Text
  // buttons using contact_phone. Never name, email, street address, or
  // workspace_id, even if someone adds them.
  const SLOT_HREF = "/post-a-job/";
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  let openSlotCfg = null;

  function slotHref(href) {
    if (typeof href !== "string") return SLOT_HREF;
    if (!href.startsWith("/") || href.startsWith("//")) return SLOT_HREF;
    if (!href.startsWith(SLOT_HREF)) return SLOT_HREF;
    if (/[<>"']/.test(href)) return SLOT_HREF;
    return href;
  }

  function formatSlotWhen(date) {
    const m = String(date || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return "";
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0)
      .toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  }

  function slotAreaLine(slot) {
    const area = (slot && (slot.area || slot.area_label)) || "";
    const route = String((slot && (slot.route_label || slot.routeLabel || slot.route)) || "").trim();
    return route ? (area + " (or on the way back toward " + route + ")") : area;
  }

  function slotPhone(raw) {
    const d = String(raw || "").replace(/\D/g, "");
    if (d.length === 11 && d.charAt(0) === "1") return "+1" + d.slice(1);
    if (d.length === 10) return "+1" + d;
    return null;
  }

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

  function isKlcFrontDesk(raw) {
    const d = String(raw || "").replace(/\D/g, "");
    const n = (d.length === 11 && d.charAt(0) === "1") ? d.slice(1) : d;
    return n === "8129403556";
  }

  function slotCodeOf(row) {
    const code = String((row && (row.slot_code || row.slotCode)) || "").trim();
    return /^HH-\d{4}$/.test(code) ? code : "";
  }

  function slotSmsHref(phone, slot) {
    const tel = slotPhone(phone);
    if (!tel) return null;
    const when = slot.when || formatSlotWhen(slot.date) || "an open time";
    const windowLabel = slot.window || "";
    const area = slot.area || "";
    const win = windowLabel ? " (" + windowLabel + ")" : "";
    const body = "Hi, I saw your open slot on HandHop for " + when + win + " in " + area + ". Here's what I need done: ";
    return "sms:" + tel + "?&body=" + encodeURIComponent(body);
  }

  function normalizeSlot(row) {
    if (!row || typeof row !== "object") return null;
    const date = row.date || row.slot_date || "";
    const area = row.area || row.area_label || "";
    const windowLabel = row.window || row.window_label || "";
    const description = row.description || row.note || "";
    const when = row.when || formatSlotWhen(date);
    const allowCall = row.allow_call === true || row.allowCall === true;
    const allowText = row.allow_text === true || row.allowText === true;
    return {
      id: row.id,
      date: date,
      when: when,
      area: area,
      window: windowLabel,
      description: description,
      route_label: row.route_label || row.routeLabel || row.route || "",
      allow_call: allowCall,
      allow_text: allowText,
      contact_phone: (allowCall || allowText) ? (row.contact_phone || row.contactPhone || "") : "",
      slot_code: slotCodeOf(row),
      trade: row.trade || row.trades || row.category || "",
      live: row.live === true || row.available_now === true || row.availableNow === true || row.available_today === true,
      completed_jobs_count: Math.max(0, parseInt(row.completed_jobs_count != null ? row.completed_jobs_count : (row.completedJobsCount || 0), 10) || 0),
      review_count: (function () {
        const raw = row.review_count != null ? row.review_count : row.reviewCount;
        if (raw == null || raw === "") return 0;
        const n = parseInt(raw, 10);
        return Number.isFinite(n) && n > 0 ? n : 0;
      })(),
      review_avg: (function () {
        const raw = row.review_avg != null ? row.review_avg : row.reviewAvg;
        if (raw == null || raw === "") return null;
        const n = parseFloat(raw);
        return Number.isFinite(n) ? n : null;
      })(),
      cta: row.cta || "Grab this afternoon slot",
      href: UUID_RE.test(String(row.id || ""))
        ? (SLOT_HREF + "?slot=" + String(row.id).toLowerCase())
        : slotHref(row.href || SLOT_HREF)
    };
  }

  function slotStillOpen(slot) {
    if (!slot || typeof slot !== "object") return false;
    if (!slot.when || !slot.area || !slot.window || !slot.description) return false;
    if (!slot.date) return true;
    const m = String(slot.date).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return true;
    const end = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 59, 999);
    return Date.now() <= end.getTime();
  }

  function readSlots(data) {
    if (!data) return [];
    const list = Array.isArray(data.slots) ? data.slots : (Array.isArray(data) ? data : []);
    return list.map(normalizeSlot).filter(slotStillOpen);
  }

  function recordSlotTap(slotId, action) {
    const cfg = openSlotCfg;
    if (!cfg || !cfg.url || !cfg.key) return;
    if (!UUID_RE.test(String(slotId || ""))) return;
    if (action !== "call" && action !== "text") return;
    try {
      fetch(cfg.url + "/rest/v1/rpc/hh_record_open_slot_tap", {
        method: "POST",
        keepalive: true,
        headers: {
          apikey: cfg.key,
          Authorization: "Bearer " + cfg.key,
          "Content-Type": "application/json",
          Accept: "application/json"
        },
        body: JSON.stringify({ p_slot_id: slotId, p_action: action })
      }).catch(function () { /* never block opening the phone or SMS app */ });
    } catch (e) { /* ignore */ }
  }

  function verifiedBadge(count) {
    const n = Math.max(0, parseInt(count, 10) || 0);
    if (n >= 1) return t(n === 1 ? "Verified local crew · {n} completed job" : "Verified local crew · {n} completed jobs", { n: n });
    return t("Local crew · Verified");
  }

  function ratingLine(slot) {
    const count = slot && slot.review_count;
    const avg = slot && slot.review_avg;
    if (!(count >= 1) || avg == null || !Number.isFinite(Number(avg))) return "";
    const key = count === 1 ? "★ {avg} · {n} HandHop Verified review" : "★ {avg} · {n} HandHop Verified reviews";
    return t(key, { avg: Number(avg).toFixed(1), n: count });
  }

  function slotArticle(slot) {
    const areaLine = slotAreaLine(slot);
    const meta = [slot.when, areaLine, slot.window].map(function (x) { return esc(x); }).join(" · ");
    const cta = esc(t(slot.cta || "Grab this afternoon slot"));
    const href = esc(slotHref(slot.href));
    const phone = (slot.allow_call || slot.allow_text) ? slotPhone(slot.contact_phone) : null;
    const idAttr = UUID_RE.test(String(slot.id || "")) ? esc(String(slot.id)) : "";
    let actions = "";
    const shownPhone = phone ? fmtDisplayPhone(slot.contact_phone) : "";
    if (slot.allow_call && phone) {
      const tap = idAttr ? ' data-slot-id="' + idAttr + '" data-slot-tap="call"' : "";
      const callLabel = shownPhone ? t("Call now") + " " + shownPhone : t("Call now");
      actions += '<a class="btn" href="tel:' + esc(phone) + '"' + tap + ">" + esc(callLabel) + "</a>";
    }
    if (slot.allow_text && phone) {
      const sms = slotSmsHref(slot.contact_phone, { when: slot.when, window: slot.window, area: slot.area });
      if (sms) {
        const tap = idAttr ? ' data-slot-id="' + idAttr + '" data-slot-tap="text"' : "";
        actions += '<a class="btn" href="' + esc(sms) + '"' + tap + ">" + t("Text now") + "</a>";
      }
    }
    actions += '<a class="btn btn-primary" href="' + href + '">' + cta + "</a>";
    let codeNote = "";
    if (slot.allow_call && isKlcFrontDesk(slot.contact_phone) && slot.slot_code) {
      codeNote = '<p class="open-slot-code">' + esc(t("Mention code {code} when calling", { code: slot.slot_code })) + "</p>";
    }
    return (
      '<article class="open-slot">' +
        '<p class="open-slot-callout">' + esc(t("Already nearby · no trip charge")) + "</p>" +
        '<p class="open-slot-meta">' + meta + "</p>" +
        '<p class="open-slot-copy">' + esc(slot.description) + "</p>" +
        '<p class="open-slot-badge">' + esc(verifiedBadge(slot.completed_jobs_count)) + "</p>" +
        (ratingLine(slot) ? '<p class="open-slot-rating">' + esc(ratingLine(slot)) + "</p>" : "") +
        (shownPhone ? '<p class="open-slot-phone">' + esc(shownPhone) + "</p>" : "") +
        codeNote +
        '<div class="open-slot-actions">' + actions + "</div>" +
      "</article>"
    );
  }

  let lastOpenSlots = [];
  function paintOpenSlots(slots) {
    if (Array.isArray(slots)) lastOpenSlots = slots;
    const section = $("#open-slots");
    const list = $("#open-slots-list");
    if (!section || !list) return;
    if (!slots.length) {
      section.dataset.noSlots = "1";
      list.innerHTML = "";
    } else {
      delete section.dataset.noSlots;
      const html = slots.map(slotArticle).join("");
      const norm = (s) => s.replace(/\s+/g, " ").trim();
      if (norm(list.innerHTML) !== norm(html)) list.innerHTML = html;
    }
    // Show the section only when there are real future slots, then share them with the public crew map (crew-map.js).
    syncOpenSlotsVisibility();
    try {
      window.HH_OPEN_SLOTS = slots.slice();
      window.dispatchEvent(new CustomEvent("hh:openslots", { detail: { slots: window.HH_OPEN_SLOTS } }));
      if (slots.length) window.dispatchEvent(new Event("resize"));
    } catch (e) { /* the map is optional */ }
  }

  function bindOpenSlotTaps() {
    const list = $("#open-slots-list");
    if (!list || list.dataset.tapsBound) return;
    list.dataset.tapsBound = "1";
    list.addEventListener("click", function (e) {
      const a = e.target && e.target.closest && e.target.closest("a[data-slot-tap]");
      if (!a) return;
      // Do not preventDefault or await - the tel:/sms: link must open immediately.
      recordSlotTap(a.getAttribute("data-slot-id"), a.getAttribute("data-slot-tap"));
    });
  }

  function readPublicSupabase() {
    // Uses the public anon key already shipped in /app/config.js. This file
    // does not copy or print that key.
    return fetch("/app/config.js", { cache: "no-cache" })
      .then(function (res) { return res && res.ok ? res.text() : Promise.reject(); })
      .then(function (txt) {
        const url = (txt.match(/supabaseUrl:\s*"([^"]+)"/) || [])[1];
        const key = (txt.match(/supabaseAnonKey:\s*"([^"]+)"/) || [])[1];
        if (!url || !key) throw new Error("no public config");
        if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)) throw new Error("bad url");
        return { url: url, key: key };
      });
  }

  function loadFallbackSlots() {
    return fetch("./open-slots.json", { cache: "no-cache", headers: { Accept: "application/json" } })
      .then(function (res) { return res && res.ok ? res.json() : Promise.reject(); })
      .then(function (data) { paintOpenSlots(readSlots(data)); })
      .catch(function () { /* Keep the static HTML (or the inline JSON render). */ });
  }

  function loadOpenSlots() {
    bindOpenSlotTaps();
    const inline = $("#open-slots-data");
    if (inline) {
      try {
        paintOpenSlots(readSlots(JSON.parse(inline.textContent)));
      } catch {
        /* Keep the static HTML already on the page. */
      }
    }
    readPublicSupabase()
      .then(function (cfg) {
        openSlotCfg = cfg;
        return fetch(cfg.url + "/rest/v1/rpc/hh_list_public_open_slots", {
          method: "POST",
          cache: "no-cache",
          headers: {
            apikey: cfg.key,
            Authorization: "Bearer " + cfg.key,
            "Content-Type": "application/json",
            Accept: "application/json"
          },
          body: "{}"
        });
      })
      .then(function (res) { return res && res.ok ? res.json() : Promise.reject(); })
      .then(function (data) {
        const slots = readSlots(data);
        if (!slots.length) return loadFallbackSlots();
        paintOpenSlots(slots);
      })
      .catch(function () { return loadFallbackSlots(); });
  }

  render();
  openFromHash();
  loadOpenSlots();

  function fetchLiveJobs(cfg) {
    const controller = "AbortController" in window ? new AbortController() : null;
    const timer = window.setTimeout(() => controller && controller.abort(), JOBS_TIMEOUT_MS);
    return fetch(cfg.url + "/rest/v1/rpc/hh_list_public_job_requests", {
      method: "POST",
      cache: "no-cache",
      headers: {
        apikey: cfg.key,
        Authorization: "Bearer " + cfg.key,
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: "{}",
      signal: controller ? controller.signal : undefined
    }).then((res) => {
      if (!res || !res.ok) throw new Error("live board unavailable");
      return res.json();
    }).then((data) => parseLiveJobs(data)).finally(() => {
      window.clearTimeout(timer);
    });
  }

  function mergeBoard(live, fallback) {
    const liveJobs = live || [];
    const failed = fallback == null;
    const list = failed ? EXAMPLE_JOBS.slice() : fallback;
    const examples = (list || []).filter((j) => j.example);
    const fileReal = failed ? [] : (fallback || []).filter((j) => !j.example);
    if (liveJobs.length || fileReal.length) return orderJobs(liveJobs.concat(fileReal, examples));
    // jobs.json loaded as a valid empty list: show the empty board, not built-in samples.
    if (!failed && !examples.length) return [];
    return examples.length ? orderJobs(examples) : EXAMPLE_JOBS.slice();
  }

  // Load approved local requests from Supabase first, then jobs.json examples.
  // If the RPC is empty, offline, or errors, fall back to jobs.json / built-in examples.
  Promise.all([
    fetchJobs().catch(() => null),
    readPublicSupabase().then(fetchLiveJobs).catch(() => [])
  ]).then(([fileJobs, liveJobs]) => {
    state.jobs = mergeBoard(liveJobs, fileJobs);
    refreshTowns(state.jobs);
  }).catch(() => {
    state.jobs = EXAMPLE_JOBS.slice();
  }).then(() => {
    state.jobsLoaded = true;
    try {
      render();
    } catch {
      state.jobs = EXAMPLE_JOBS.slice();
      renderJobs();
    }
  });

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).then((reg) => {
      // Ask for a fresh worker on open and whenever the page comes back to the front (p17).
      reg.update().catch(() => {});
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reg.update().catch(() => {}); });
    }).catch(() => {
      /* The app still works without a worker. */
    });
  }

  document.addEventListener("hh:langchange", () => {
    try {
      if (window.HH_I18N && typeof window.HH_I18N.applyDom === "function") window.HH_I18N.applyDom();
      render();
      if (lastOpenSlots && lastOpenSlots.length) paintOpenSlots(lastOpenSlots);
      const dialog = $("#dialog");
      if (dialog && dialog.open && dialog.dataset.state === "sent") {
        paintRequestSent(dialog.dataset.kind || "");
      }
      setAdLang(adLangFromSite());
    } catch (e) {}
  });
  bindAdCard();
})();
