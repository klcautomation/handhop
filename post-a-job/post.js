(() => {
  "use strict";

  const t = (key, vars) => (window.HH_I18N && typeof window.HH_I18N.t === "function") ? window.HH_I18N.t(key, vars) : String(key ?? "");

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const SUBMIT_TIMEOUT_MS = 30000;
  const form = document.getElementById("job-form");
  const err = document.getElementById("form-error");
  const success = document.getElementById("form-success");
  const TERMS_VERSION = "2026-12-01";
  const submit = document.getElementById("submit");
  const banner = document.getElementById("slot-banner");
  const refEl = document.getElementById("form-ref");

  let sourceSlotId = null;
  let chipSetTitle = "";
  let activeJobChip = "";
  let statusPoll = 0;
  const TOKEN_RE = /^[0-9a-f]{32}$/i;
  const SITE = "https://handhop.klcautomation.net";

  function showError(msg) {
    err.hidden = false;
    err.textContent = msg;
  }

  function clearError() {
    err.hidden = true;
    err.textContent = "";
  }

  function formatWhen(date) {
    const m = String(date || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return "";
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0)
      .toLocaleDateString((window.HH_I18N && HH_I18N.getLang && HH_I18N.getLang() === "es") ? "es-US" : "en-US", { weekday: "short", month: "short", day: "numeric" });
  }

  function slotFromRow(row) {
    if (!row || typeof row !== "object") return null;
    const id = String(row.id || "");
    if (!UUID_RE.test(id)) return null;
    return {
      id: id,
      when: row.when || formatWhen(row.date || row.slot_date),
      area: row.area || row.area_label || "",
      window: row.window || row.window_label || ""
    };
  }

  function showBanner(slot) {
    if (!banner) return;
    if (!slot) {
      banner.hidden = true;
      banner.textContent = "";
      return;
    }
    const line = [slot.when, slot.area, slot.window].filter(Boolean).join(" · ");
    banner.hidden = false;
    banner.innerHTML = "<p>" + escapeHtml(t("Requesting open slot")) + (line ? ": <strong>" + escapeHtml(line) + "</strong>" : ".") + "</p>";
  }

  function escapeHtml(x) {
    return String(x ?? "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[c]));
  }

  function querySlotId() {
    try {
      const id = new URLSearchParams(location.search).get("slot") || "";
      return UUID_RE.test(id) ? id : null;
    } catch (e) {
      return null;
    }
  }

  function readPublicSupabase() {
    return fetch("/app/config.js", { cache: "no-cache" })
      .then((res) => (res && res.ok ? res.text() : Promise.reject()))
      .then((txt) => {
        const url = (txt.match(/supabaseUrl:\s*"([^"]+)"/) || [])[1];
        const key = (txt.match(/supabaseAnonKey:\s*"([^"]+)"/) || [])[1];
        if (!url || !key) throw new Error("no public config");
        if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)) throw new Error("bad url");
        return { url: url, key: key };
      });
  }

  function rpcHeaders(key) {
    return {
      apikey: key,
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
      Accept: "application/json"
    };
  }

  function findSlot(list, id) {
    const rows = Array.isArray(list) ? list : (list && Array.isArray(list.slots) ? list.slots : []);
    const want = String(id).toLowerCase();
    for (let i = 0; i < rows.length; i++) {
      const slot = slotFromRow(rows[i]);
      if (slot && String(slot.id).toLowerCase() === want) return slot;
    }
    return null;
  }

  function loadSlotBanner() {
    const id = querySlotId();
    if (!id) return;
    sourceSlotId = id;
    const apply = (slot) => {
      if (slot) showBanner(slot);
      else showBanner({ when: "", area: "", window: "" });
    };
    readPublicSupabase()
      .then((cfg) => fetch(cfg.url + "/rest/v1/rpc/hh_list_public_open_slots", {
        method: "POST",
        cache: "no-cache",
        headers: rpcHeaders(cfg.key),
        body: "{}"
      }))
      .then((res) => (res && res.ok ? res.json() : Promise.reject()))
      .then((data) => {
        const slot = findSlot(data, id);
        if (slot) apply(slot);
        else return Promise.reject();
      })
      .catch(() => fetch("/open-slots.json", { cache: "no-cache", headers: { Accept: "application/json" } })
        .then((res) => (res && res.ok ? res.json() : Promise.reject()))
        .then((data) => apply(findSlot(data, id) || { when: "", area: "", window: "" }))
        .catch(() => apply({ when: "", area: "", window: "" })));
  }

  function statusUrl(token) {
    return SITE + "/post-a-job/?status=" + encodeURIComponent(token);
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return copyFallback(text); });
    }
    return Promise.resolve(copyFallback(text));
  }

  function copyFallback(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }

  function confirm(id, token) {
    form.hidden = true;
    const receipt = document.getElementById("status-receipt");
    if (receipt) receipt.hidden = true;
    success.hidden = false;
    if (id && refEl) {
      refEl.hidden = false;
      refEl.textContent = t("Reference: {id}", { id: id });
    }
    const actions = document.getElementById("status-link-actions");
    const view = document.getElementById("view-status");
    const copyBtn = document.getElementById("copy-status-link");
    if (token && TOKEN_RE.test(token) && actions && view) {
      const href = "/post-a-job/?status=" + encodeURIComponent(token.toLowerCase());
      view.setAttribute("href", href);
      actions.hidden = false;
      if (copyBtn && !copyBtn.dataset.bound) {
        copyBtn.dataset.bound = "1";
        copyBtn.addEventListener("click", function () {
          const tok = (view.getAttribute("href") || "").split("status=")[1] || "";
          if (!tok) return;
          const label = copyBtn.textContent;
          copyText(statusUrl(tok)).then(function (ok) {
            copyBtn.textContent = ok ? t("Copied!") : t("Copy status link");
            window.setTimeout(function () { copyBtn.textContent = label; }, 1600);
          });
        });
      }
    } else if (actions) {
      actions.hidden = true;
    }
  }

  function queryStatusToken() {
    try {
      const q = new URLSearchParams(location.search);
      const tok = (q.get("status") || q.get("ref") || "").trim().toLowerCase();
      return TOKEN_RE.test(tok) ? tok : null;
    } catch (e) {
      return null;
    }
  }

  function receiptMessage(status) {
    if (status === "pending_review" || status === "approved") {
      return t("Request received: waiting on 1 local crew to claim");
    }
    if (status === "claimed") return t("Claimed by a local crew. Expect a message shortly");
    if (status === "completed") return t("Job completed");
    if (status === "closed") return t("This request is closed.");
    return t("Request received.");
  }

  function formatStamp(ts) {
    if (!ts) return "";
    const d = new Date(ts);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleString((window.HH_I18N && HH_I18N.getLang && HH_I18N.getLang() === "es") ? "es-US" : "en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  }

  let lastReceiptRow = undefined;
  function paintReceipt(row) {
    lastReceiptRow = row;
    const badge = document.getElementById("status-badge");
    const heading = document.getElementById("status-heading");
    const msg = document.getElementById("status-message");
    const summary = document.getElementById("status-summary");
    const trust = document.getElementById("status-trust");
    const errEl = document.getElementById("status-error");
    if (errEl) { errEl.hidden = true; errEl.textContent = ""; }
    const status = String((row && row.status) || "");
    const kind = (status === "pending_review" || status === "approved") ? "waiting"
      : (status === "claimed" ? "claimed" : (status === "completed" ? "completed" : (status === "closed" ? "closed" : "unknown")));
    if (badge) {
      badge.hidden = false;
      badge.className = "status-badge is-" + kind;
      badge.textContent = t(kind === "waiting" ? "Waiting" : (kind === "claimed" ? "Claimed" : (kind === "completed" ? "Completed" : (kind === "closed" ? "Closed" : "Status"))));
    }
    if (heading) heading.textContent = t(kind === "claimed" ? "Your request was claimed" : (kind === "completed" ? "Job completed" : (kind === "closed" ? "Request closed" : "Request received")));
    if (msg) msg.textContent = receiptMessage(status);
    if (summary) {
      const bits = [
        ["Job", [row && row.title, row && row.category ? t(row.category) : ""].filter(Boolean).join(" · ")],
        ["Town or ZIP", row && row.town_or_zip],
        ["When", row && row.timing],
        ["Claimed", (status === "claimed" || status === "completed") ? formatStamp(row && row.claimed_at) : ""],
        ["Completed", status === "completed" ? formatStamp(row && row.completed_at) : ""]
      ].filter(function (pair) { return pair[1]; });
      summary.hidden = bits.length === 0;
      summary.innerHTML = bits.map(function (pair) {
        return "<div><dt>" + escapeHtml(t(pair[0])) + "</dt><dd>" + escapeHtml(pair[1]) + "</dd></div>";
      }).join("");
    }
    if (trust) trust.hidden = kind === "closed";
    paintReview(row);
  }

  function paintReceiptUnknown() {
    lastReceiptRow = null;
    const badge = document.getElementById("status-badge");
    const heading = document.getElementById("status-heading");
    const msg = document.getElementById("status-message");
    const summary = document.getElementById("status-summary");
    const trust = document.getElementById("status-trust");
    const refresh = document.getElementById("status-refresh");
    if (badge) { badge.className = "status-badge is-unknown"; badge.textContent = t("Not found"); }
    if (heading) heading.textContent = t("We couldn’t find that request");
    if (msg) msg.innerHTML = t("That status link isn’t valid. You can <a href=\"/post-a-job/\">post a job</a> any time.");
    if (summary) { summary.hidden = true; summary.innerHTML = ""; }
    if (trust) trust.hidden = true;
    if (refresh) refresh.hidden = true;
    paintReview(null);
  }

  function showReceiptView() {
    const pageH = document.querySelector(".page-body > h1");
    const lead = document.querySelector(".page-body > .lead");
    if (pageH) pageH.hidden = true;
    if (lead) lead.hidden = true;
    if (banner) banner.hidden = true;
    form.hidden = true;
    success.hidden = true;
    const receipt = document.getElementById("status-receipt");
    if (receipt) receipt.hidden = false;
  }

  function loadReceipt(token, cfg) {
    return fetch(cfg.url + "/rest/v1/rpc/hh_get_job_request_status", {
      method: "POST",
      cache: "no-cache",
      headers: rpcHeaders(cfg.key),
      body: JSON.stringify({ p_token: token })
    }).then(function (res) {
      if (!res || !res.ok) return Promise.reject();
      return res.json();
    }).then(function (data) {
      const row = Array.isArray(data) ? data[0] : data;
      if (!row || !row.status) {
        paintReceiptUnknown();
        stopStatusPoll();
        return null;
      }
      paintReceipt(row);
      if (row.status === "pending_review" || row.status === "approved" || row.status === "claimed") startStatusPoll(token);
      else stopStatusPoll();
      return row;
    });
  }

  function stopStatusPoll() {
    if (statusPoll) { window.clearInterval(statusPoll); statusPoll = 0; }
  }

  function startStatusPoll(token) {
    stopStatusPoll();
    statusPoll = window.setInterval(function () {
      if (document.hidden) return;
      readPublicSupabase().then(function (cfg) { return loadReceipt(token, cfg); }).catch(function () {});
    }, 30000);
  }


  function starLabel(n) {
    const r = Math.max(0, Math.min(5, parseInt(n, 10) || 0));
    return "★".repeat(r) + "☆".repeat(5 - r);
  }

  function canReview(row) {
    return !!(row && row.status === "completed" && (row.can_review === true || row.can_review === "true"));
  }

  function reviewRatingOf(row) {
    const n = parseInt(row && (row.review_rating != null ? row.review_rating : row.reviewRating), 10);
    return (n >= 1 && n <= 5) ? n : 0;
  }

  function showReviewedState(rating, comment, justSubmitted) {
    const box = document.getElementById("review-box");
    const form = document.getElementById("review-form");
    const rec = document.getElementById("review-received");
    const heading = document.getElementById("review-heading");
    const stars = document.getElementById("review-stars");
    const out = document.getElementById("review-comment-out");
    if (!box) return;
    box.hidden = false;
    if (form) form.hidden = true;
    if (rec) rec.hidden = false;
    if (heading) heading.textContent = t("Thanks for reviewing your local crew on HandHop.");
    if (stars) {
      stars.textContent = starLabel(rating);
      stars.setAttribute("aria-label", t(rating === 1 ? "{n} star" : "{n} stars", { n: rating }));
    }
    const cmt = (comment || "").trim();
    if (out) {
      out.hidden = !cmt;
      out.textContent = cmt;
    }
  }

  function setStarSelection(n) {
    const picker = document.getElementById("star-picker");
    if (!picker) return;
    picker.querySelectorAll(".star-btn").forEach(function (btn) {
      const v = parseInt(btn.getAttribute("data-rating"), 10);
      const on = v <= n && n >= 1;
      btn.classList.toggle("is-on", on);
      btn.setAttribute("aria-pressed", v === n ? "true" : "false");
    });
  }

  function bindReviewForm(token, cfg) {
    const form = document.getElementById("review-form");
    const picker = document.getElementById("star-picker");
    if (!form || form.dataset.bound) return;
    form.dataset.bound = "1";
    let chosen = 0;
    if (picker) {
      picker.addEventListener("click", function (e) {
        const btn = e.target && e.target.closest && e.target.closest(".star-btn");
        if (!btn) return;
        chosen = parseInt(btn.getAttribute("data-rating"), 10) || 0;
        setStarSelection(chosen);
      });
    }
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      const errEl = document.getElementById("review-error");
      const submit = document.getElementById("review-submit");
      const commentEl = document.getElementById("review-comment");
      if (errEl) { errEl.hidden = true; errEl.textContent = ""; }
      if (!(chosen >= 1 && chosen <= 5)) {
        if (errEl) { errEl.hidden = false; errEl.textContent = t("Please choose a rating from 1 to 5 stars."); }
        return;
      }
      const comment = commentEl ? commentEl.value.trim() : "";
      if (submit) { submit.disabled = true; submit.textContent = t("Sending…"); }
      fetch(cfg.url + "/rest/v1/rpc/hh_submit_job_review", {
        method: "POST",
        cache: "no-cache",
        headers: rpcHeaders(cfg.key),
        body: JSON.stringify({ p_token: token, p_rating: chosen, p_comment: comment || null })
      }).then(function (res) {
        return res.text().then(function (txt) {
          let data = null;
          try { data = txt ? JSON.parse(txt) : null; } catch (err) { data = null; }
          if (!res.ok) {
            const msg = (data && (data.message || data.error || data.hint)) || t("Review could not be sent.");
            throw new Error(msg);
          }
          return data;
        });
      }).then(function (data) {
        const row = data && !Array.isArray(data) ? data : (data && data[0]) || {};
        showReviewedState(row.rating || chosen, row.comment || comment, true);
      }).catch(function (err) {
        const msg = String((err && err.message) || "");
        if (/already reviewed/i.test(msg)) {
          showReviewedState(chosen, comment, false);
          return;
        }
        if (errEl) {
          errEl.hidden = false;
          errEl.textContent = msg || t("Review could not be sent.");
        }
      }).finally(function () {
        if (submit) { submit.disabled = false; submit.textContent = t("Submit review"); }
      });
    });
  }

  function paintReview(row) {
    const box = document.getElementById("review-box");
    const form = document.getElementById("review-form");
    const rec = document.getElementById("review-received");
    if (!box) return;
    if (canReview(row)) {
      box.hidden = false;
      if (form) form.hidden = false;
      if (rec) rec.hidden = true;
      setStarSelection(0);
      return;
    }
    const rating = reviewRatingOf(row);
    if (row && row.status === "completed" && rating) {
      showReviewedState(rating, row.review_comment || row.reviewComment || "", false);
      return;
    }
    box.hidden = true;
    if (form) form.hidden = true;
    if (rec) rec.hidden = true;
  }

  function openStatusView(token) {
    showReceiptView();
    const refresh = document.getElementById("status-refresh");
    if (refresh && !refresh.dataset.bound) {
      refresh.dataset.bound = "1";
      refresh.addEventListener("click", function () {
        refresh.disabled = true;
        refresh.textContent = t("Refreshing…");
        readPublicSupabase()
          .then(function (cfg) { return loadReceipt(token, cfg); })
          .catch(function () { paintReceiptUnknown(); })
          .finally(function () { refresh.disabled = false; refresh.textContent = t("Refresh status"); });
      });
    }
    readPublicSupabase()
      .then(function (cfg) {
        bindReviewForm(token, cfg);
        return loadReceipt(token, cfg);
      })
      .catch(function () { paintReceiptUnknown(); });
  }

  function jobChipKey(btn) {
    // Stable key that does not change when the EN | ES toggle swaps the chip label (the "Other" chip has no title).
    return (btn && (btn.getAttribute("data-title") || btn.getAttribute("data-category") || btn.textContent.trim())) || "";
  }

  function syncJobChips() {
    const select = document.getElementById("jobType");
    const title = document.getElementById("title");
    const cat = select ? select.value : "";
    if (title && chipSetTitle && title.value !== chipSetTitle) chipSetTitle = "";
    const chips = Array.prototype.slice.call(document.querySelectorAll('[data-chip="job"]'));
    if (activeJobChip) {
      const activeBtn = chips.find(function (btn) { return jobChipKey(btn) === activeJobChip; });
      if (!activeBtn || (cat && activeBtn.getAttribute("data-category") !== cat)) activeJobChip = "";
    }
    if (!activeJobChip && cat) {
      const matches = chips.filter(function (btn) { return btn.getAttribute("data-category") === cat; });
      const titleVal = title ? title.value.trim() : "";
      const byTitle = titleVal && matches.find(function (btn) { return jobChipKey(btn) === titleVal; });
      if (byTitle) activeJobChip = jobChipKey(byTitle);
      else if (matches.length === 1) activeJobChip = jobChipKey(matches[0]);
    }
    chips.forEach(function (btn) {
      const on = !!activeJobChip && jobChipKey(btn) === activeJobChip;
      btn.classList.toggle("is-on", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  function syncTimingChips() {
    const input = document.getElementById("timing");
    const val = input ? input.value.trim() : "";
    document.querySelectorAll('[data-chip="timing"]').forEach(function (btn) {
      const on = btn.getAttribute("data-timing") === val;
      btn.classList.toggle("is-on", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  function applyJobChip(btn) {
    const jobType = document.getElementById("jobType");
    const title = document.getElementById("title");
    const cat = btn.getAttribute("data-category") || "";
    const chipTitle = btn.getAttribute("data-title") || "";
    if (jobType) jobType.value = cat;
    if (title && chipTitle && (!title.value.trim() || title.value === chipSetTitle)) {
      title.value = chipTitle;
      chipSetTitle = chipTitle;
    }
    activeJobChip = jobChipKey(btn);
    syncJobChips();
    if (cat) setJobTypeError(false);
  }

  function applyWeatherChips(wx) {
    const row = document.querySelector("#job-chips .chips");
    if (!row) return;
    row.querySelectorAll("[data-weather-chip]").forEach(function (el) { el.remove(); });
    const promoted = wx && wx.ok && wx.chips ? wx.chips : null;
    if (!promoted || !promoted.length) return;
    const existing = Array.prototype.slice.call(row.querySelectorAll('[data-chip="job"]'));
    promoted.slice().reverse().forEach(function (chip) {
      let btn = existing.find(function (el) {
        return el.getAttribute("data-title") === chip.title || el.getAttribute("data-category") === chip.category && el.getAttribute("data-title") === chip.title;
      });
      if (!btn) {
        btn = document.createElement("button");
        btn.type = "button";
        btn.className = "chip";
        btn.setAttribute("data-chip", "job");
        btn.setAttribute("data-category", chip.category);
        btn.setAttribute("data-title", chip.title);
        btn.setAttribute("data-weather-chip", "1");
        btn.setAttribute("data-i18n", chip.label);
        btn.textContent = t(chip.label);
      } else {
        btn.textContent = t(btn.getAttribute("data-i18n") || btn.getAttribute("data-title") || chip.label);
      }
      row.insertBefore(btn, row.firstChild);
    });
    syncJobChips();
  }

  function setJobTypeError(on) {
    const box = document.getElementById("job-type-error");
    const group = document.querySelector("#job-chips .chips");
    if (box) {
      box.textContent = on ? t("Please choose a job type.") : "";
      box.hidden = !on;
    }
    if (group) {
      if (on) group.setAttribute("aria-invalid", "true");
      else group.removeAttribute("aria-invalid");
    }
  }

  function bindChips() {
    const jobType = document.getElementById("jobType");
    const title = document.getElementById("title");
    const timing = document.getElementById("timing");
    const jobWrap = document.getElementById("job-chips");
    const timingWrap = document.getElementById("timing-chips");
    if (jobWrap && !jobWrap.dataset.bound) {
      jobWrap.dataset.bound = "1";
      jobWrap.addEventListener("click", function (e) {
        const btn = e.target && e.target.closest ? e.target.closest('[data-chip="job"]') : null;
        if (!btn || !jobWrap.contains(btn)) return;
        applyJobChip(btn);
      });
    }
    if (timingWrap && !timingWrap.dataset.bound) {
      timingWrap.dataset.bound = "1";
      timingWrap.addEventListener("click", function (e) {
        const btn = e.target && e.target.closest ? e.target.closest('[data-chip="timing"]') : null;
        if (!btn || !timingWrap.contains(btn)) return;
        if (timing) {
          const pick = btn.getAttribute("data-timing") || "";
          timing.value = timing.value.trim() === pick ? "" : pick;
        }
        syncTimingChips();
      });
    }
    if (jobType && !jobType.dataset.chipBound) {
      jobType.dataset.chipBound = "1";
      jobType.addEventListener("change", syncJobChips);
    }
    if (title && !title.dataset.chipBound) {
      title.dataset.chipBound = "1";
      title.addEventListener("input", syncJobChips);
    }
    if (timing && !timing.dataset.chipBound) {
      timing.dataset.chipBound = "1";
      timing.addEventListener("input", syncTimingChips);
    }
    syncJobChips();
    syncTimingChips();
  }

  const PHOTO_MAX_EDGE = 1600;
  const PHOTO_MAX_BYTES = 3000000;
  const PHOTO_MAX_INPUT_BYTES = 30000000;
  const PHOTO_MAX_COUNT = 5;
  const photoInput = document.getElementById("photo");
  const previewList = document.getElementById("photo-preview-list");
  const photoCount = document.getElementById("photo-count");
  // Each entry: { id, file, url }. Only the re-encoded canvas output is ever uploaded, never the original file.
  let photos = [];
  let photoSeq = 0;

  function fmtCount() {
    if (!photoCount) return;
    if (!photos.length) { photoCount.hidden = true; photoCount.textContent = ""; return; }
    photoCount.hidden = false;
    photoCount.textContent = t("{n} of 5 photos added", { n: photos.length });
  }

  function renderPhotos() {
    if (!previewList) return;
    previewList.textContent = "";
    photos.forEach(function (ph, i) {
      const li = document.createElement("li");
      li.className = "photo-thumb";
      li.setAttribute("data-photo-id", String(ph.id));
      const img = document.createElement("img");
      img.src = ph.url;
      img.alt = t("Photo {n} preview", { n: i + 1 });
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn photo-remove";
      btn.textContent = t("Remove");
      btn.setAttribute("aria-label", t("Remove photo {n}", { n: i + 1 }));
      btn.addEventListener("click", function () {
        const idx = photos.findIndex(function (x) { return x.id === ph.id; });
        if (idx >= 0) {
          URL.revokeObjectURL(photos[idx].url);
          photos.splice(idx, 1);
        }
        clearError();
        renderPhotos();
        if (photoInput) photoInput.focus();
      });
      li.appendChild(img);
      li.appendChild(btn);
      previewList.appendChild(li);
    });
    previewList.hidden = photos.length === 0;
    fmtCount();
  }

  function clearPhotos() {
    photos.forEach(function (ph) { URL.revokeObjectURL(ph.url); });
    photos = [];
    if (photoInput) photoInput.value = "";
    renderPhotos();
  }

  function isAllowedImage(file) {
    const type = String((file && file.type) || "").toLowerCase();
    if (/^image\/(jpeg|jpg|png|webp)$/.test(type)) return true;
    // Some phones leave the type blank; fall back to the file name.
    if (!type) return /\.(jpe?g|png|webp)$/i.test(String(file && file.name || ""));
    return false;
  }

  if (photoInput) {
    photoInput.addEventListener("change", function () {
      const picked = Array.prototype.slice.call(photoInput.files || []);
      photoInput.value = "";
      if (!picked.length) return;
      let problem = "";
      picked.forEach(function (file) {
        if (photos.length >= PHOTO_MAX_COUNT) { problem = t("You can add up to 5 photos."); return; }
        if (!isAllowedImage(file)) { problem = t("Please choose a JPEG, PNG, or WebP photo."); return; }
        if (file.size > PHOTO_MAX_INPUT_BYTES) { problem = t("That photo is too large. Try a smaller one."); return; }
        photoSeq += 1;
        photos.push({ id: photoSeq, file: file, url: URL.createObjectURL(file) });
      });
      renderPhotos();
      if (problem) showError(problem); else clearError();
    });
  }

  function newPhotoId() {
    if (window.crypto && typeof crypto.randomUUID === "function") return crypto.randomUUID();
    const bytes = new Uint8Array(16);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    return hex.slice(0, 8) + "-" + hex.slice(8, 12) + "-" + hex.slice(12, 16) + "-" + hex.slice(16, 20) + "-" + hex.slice(20);
  }

  // Decode with the EXIF orientation applied, so phone photos are not saved sideways once EXIF is dropped.
  function decodeImage(file) {
    if (window.createImageBitmap) {
      try {
        return createImageBitmap(file, { imageOrientation: "from-image" }).catch(function () { return decodeViaImg(file); });
      } catch (e) {
        return decodeViaImg(file);
      }
    }
    return decodeViaImg(file);
  }

  function decodeViaImg(file) {
    return new Promise(function (resolve, reject) {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error(t("That photo could not be read."))); };
      img.src = url;
    });
  }

  // Shrink to max 1600px and re-encode through <canvas> as JPEG, so EXIF/GPS never leaves the browser.
  // Never upload the raw original File object.
  function compressPhoto(file) {
    if (!file) return Promise.resolve(null);
    if (!isAllowedImage(file)) return Promise.reject(new Error(t("Please choose a JPEG, PNG, or WebP photo.")));
    return decodeImage(file).then(function (img) {
      let w = img.naturalWidth || img.width;
      let h = img.naturalHeight || img.height;
      if (!w || !h) throw new Error(t("That photo could not be read."));
      const edge = Math.max(w, h) || 1;
      if (edge > PHOTO_MAX_EDGE) {
        const scale = PHOTO_MAX_EDGE / edge;
        w = Math.max(1, Math.round(w * scale));
        h = Math.max(1, Math.round(h * scale));
      }
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error(t("That photo could not be read."));
      // White background so transparent PNG areas do not turn black in JPEG.
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      if (typeof img.close === "function") img.close();
      const qualities = [0.82, 0.7, 0.55];
      const tryQ = function (i) {
        return new Promise(function (resolve, reject) {
          canvas.toBlob(function (blob) {
            if (!blob) return reject(new Error(t("That photo could not be read.")));
            resolve(blob);
          }, "image/jpeg", qualities[i]);
        }).then(function (blob) {
          if (blob.size > PHOTO_MAX_BYTES && i < qualities.length - 1) return tryQ(i + 1);
          if (blob.size > PHOTO_MAX_BYTES) throw new Error(t("That photo is too large. Try a smaller one."));
          return { blob: blob, ext: "jpg", type: "image/jpeg" };
        });
      };
      return tryQ(0);
    });
  }

  function uploadPhoto(cfg, packed) {
    if (!packed) return Promise.resolve(null);
    const path = "incoming/" + newPhotoId() + "." + packed.ext;
    return fetch(cfg.url + "/storage/v1/object/hh-job-photos/" + path, {
      method: "POST",
      headers: {
        apikey: cfg.key,
        Authorization: "Bearer " + cfg.key,
        "Content-Type": packed.type,
        "x-upsert": "false"
      },
      body: packed.blob
    }).then(function (res) {
      if (!res || !res.ok) throw new Error(t("We couldn’t attach that photo. Try again, or send the request without a photo."));
      return path;
    });
  }

  // Upload in order. Resolves to the list of stored paths.
  function uploadAll(cfg, files) {
    const paths = [];
    return files.reduce(function (chain, file) {
      return chain.then(function () { return compressPhoto(file); })
        .then(function (packed) { return uploadPhoto(cfg, packed); })
        .then(function (path) { if (path) paths.push(path); });
    }, Promise.resolve()).then(function () { return paths; });
  }

  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    clearError();
    const honey = (form._honey.value || "").trim();
    const name = (form.name.value || "").trim();
    const email = (form.email.value || "").trim();
    const phone = (form.phone.value || "").trim();
    const street = (form.street.value || "").trim();
    const city = (form.city.value || "").trim();
    const jobType = (form.jobType.value || "").trim();
    const title = (form.title.value || "").trim();
    const timing = (form.timing.value || "").trim();
    const budget = (form.budget.value || "").trim();
    const description = (form.description.value || "").trim();
    if (!jobType) {
      setJobTypeError(true);
      showError(t("Please choose a job type."));
      const firstChip = document.querySelector('#job-chips [data-chip="job"]');
      if (firstChip) {
        firstChip.focus();
        if (firstChip.scrollIntoView) firstChip.scrollIntoView({ block: "center" });
      }
      return;
    }
    setJobTypeError(false);
    if (!name || !email || !city || !description) {
      showError(t("Please fill in every required field, including email."));
      if (!email) form.email.focus();
      return;
    }
    if (!EMAIL_RE.test(email)) {
      showError(t("Enter a valid email address."));
      form.email.focus();
      return;
    }
    if (phone) {
      const digits = phone.replace(/\D/g, "");
      if (!(/^\d{10}$/.test(digits) || /^1\d{10}$/.test(digits))) {
        showError(t("Enter a valid U.S. phone number."));
        form.phone.focus();
        return;
      }
    }
    if (!form.agree || !form.agree.checked) {
      showError(t("Please check the box to agree to the Terms of Service and Privacy Policy before sending."));
      form.agree.focus();
      return;
    }
    const loadedAt = Number(form.dataset.loadedAt || 0);
    const dwell = loadedAt ? (Date.now() - loadedAt) : 0;
    if (dwell < 2000) {
      showError(t("That went a little too fast. Please wait a second and send it again."));
      return;
    }
    if (honey) {
      confirm("");
      return;
    }
    if (navigator.onLine === false) {
      showError("You’re offline. Check your connection and try again.");
      return;
    }
    submit.disabled = true;
    submit.textContent = t("Sending…");
    const photoFiles = photos.slice(0, PHOTO_MAX_COUNT).map(function (ph) { return ph.file; });
    const controller = "AbortController" in window ? new AbortController() : null;
    const timer = window.setTimeout(function () { if (controller) controller.abort(); }, SUBMIT_TIMEOUT_MS);
    readPublicSupabase()
      .then((cfg) => uploadAll(cfg, photoFiles).then((photoPaths) => ({ cfg: cfg, photoPaths: photoPaths })))
      .then((ctx) => {
        const body = {
          p_category: jobType,
          p_title: title,
          p_town_or_zip: city,
          p_timing: timing,
          p_budget_note: budget,
          p_description: description,
          p_customer_name: name,
          p_customer_email: email,
          p_customer_phone: phone,
          p_street_address: street,
          p_source_slot_id: sourceSlotId,
          p_honeypot: "",
          p_photo_path: ctx.photoPaths[0] || null,
          p_dwell_ms: dwell,
          p_terms_accepted: true,
          p_terms_version: TERMS_VERSION
        };
        if (ctx.photoPaths.length > 1) body.p_extra_photo_paths = ctx.photoPaths.slice(1);
        const post = function (b) {
          return fetch(ctx.cfg.url + "/rest/v1/rpc/hh_submit_job_request", {
            method: "POST",
            headers: rpcHeaders(ctx.cfg.key),
            body: JSON.stringify(b),
            signal: controller ? controller.signal : undefined
          });
        };
        return post(body).then(function (res) {
          // If the photos migration is not applied yet, the extra argument is unknown (PGRST202).
          // Fall back to the old call so the request still goes through with the first photo.
          if (res && res.status === 404 && body.p_extra_photo_paths) {
            const fallback = Object.assign({}, body);
            delete fallback.p_extra_photo_paths;
            return post(fallback);
          }
          return res;
        });
      })
      .then((data) => {
        const row = Array.isArray(data) ? data[0] : data;
        const id = row && row.id ? String(row.id) : "";
        const token = row && row.status_token ? String(row.status_token) : "";
        confirm(id, token);
      })
      .catch((e) => {
        const msg = (e && e.name === "AbortError")
          ? t("We couldn’t send that just now. Please try again in a minute.")
          : ((e && e.message) || t("We couldn’t send that just now. Please try again in a minute."));
        showError(msg);
        submit.disabled = false;
        submit.textContent = t("Send request");
      })
      .finally(function () {
        window.clearTimeout(timer);
      });
  });


  function normalizePrefillType(raw) {
    const s = String(raw || "").trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
    if (!s) return "";
    const map = {
      gutters: "Gutters",
      gutter: "Gutters",
      "gutter cleaning": "Gutters",
      "yard work": "Yard work",
      yard: "Yard work",
      "yard cleanup": "Yard work",
      handyman: "Handyman",
      "handyman fix": "Handyman",
      cleaning: "Cleaning",
      "property maintenance": "Property maintenance",
      "haul away": "Hauling & Junk Removal",
      "haul aways": "Hauling & Junk Removal",
      hauling: "Hauling & Junk Removal",
      haul: "Hauling & Junk Removal",
      junk: "Hauling & Junk Removal",
      "junk removal": "Hauling & Junk Removal",
      cleanout: "Hauling & Junk Removal",
      "hauling junk removal": "Hauling & Junk Removal",
      "hauling & junk removal": "Hauling & Junk Removal",
      moving: "Local Moving & Delivery",
      movers: "Local Moving & Delivery",
      delivery: "Local Moving & Delivery",
      "local moving": "Local Moving & Delivery",
      "moving delivery": "Local Moving & Delivery",
      "local moving & delivery": "Local Moving & Delivery",
      property: "Property maintenance",
      maintenance: "Property maintenance",
      mechanics: "Mechanics / Mobile Mechanics",
      mechanic: "Mechanics / Mobile Mechanics",
      "mobile mechanic": "Mechanics / Mobile Mechanics",
      "mobile mechanics": "Mechanics / Mobile Mechanics",
      "mechanics mobile mechanics": "Mechanics / Mobile Mechanics",
      "mechanics / mobile mechanics": "Mechanics / Mobile Mechanics",
      "auto repair": "Mechanics / Mobile Mechanics",
      "car repair": "Mechanics / Mobile Mechanics",
      roofing: "Roofing",
      roof: "Roofing",
      roofer: "Roofing",
      roofs: "Roofing",
      "roof repair": "Roofing",
      concrete: "Concrete",
      "concrete flatwork": "Concrete",
      "concrete & flatwork": "Concrete",
      flatwork: "Concrete",
      "fence building": "Fence Building",
      "fence building & repair": "Fence Building",
      fence: "Fence Building",
      fences: "Fence Building",
      fencing: "Fence Building",
      other: "Other",
      otro: "Other",
      canaletas: "Gutters",
      jardin: "Yard work",
      "jardín": "Yard work",
      arreglos: "Handyman",
      limpieza: "Cleaning",
      mantenimiento: "Property maintenance",
      "mecánica / mecánico móvil": "Mechanics / Mobile Mechanics",
      "mecanica / mecanico movil": "Mechanics / Mobile Mechanics",
      "mecánica": "Mechanics / Mobile Mechanics",
      mecanica: "Mechanics / Mobile Mechanics",
      "mecánico móvil": "Mechanics / Mobile Mechanics",
      "mecanico movil": "Mechanics / Mobile Mechanics",
      "mecánico": "Mechanics / Mobile Mechanics",
      mecanico: "Mechanics / Mobile Mechanics",
      techos: "Roofing",
      techo: "Roofing",
      concreto: "Concrete",
      cercas: "Fence Building",
      cerca: "Fence Building",
      "construcción y reparación de cercas": "Fence Building",
      "construccion y reparacion de cercas": "Fence Building"
    };
    if (map[s]) return map[s];
    const select = document.getElementById("jobType");
    if (select) {
      for (let i = 0; i < select.options.length; i++) {
        const v = select.options[i].value;
        if (v && v.toLowerCase() === s) return v;
      }
    }
    return "";
  }

  function normalizePrefillTown(raw) {
    const s = String(raw || "").trim();
    if (!s) return "";
    const low = s.toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
    if (low === "other nearby" || low === "other" || low === "otro" || low === "otra cercana") return "";
    const known = ["Louisville", "Jeffersonville", "New Albany", "Clarksville", "Charlestown", "Sellersburg"];
    const hit = known.find(function (town) { return town.toLowerCase() === low; });
    if (hit) return hit;
    if (/^[A-Za-z0-9 .'-]{2,80}$/.test(s)) return s;
    return "";
  }

  function applyQueryPrefill() {
    let q;
    try { q = new URLSearchParams(location.search); } catch (e) { return; }
    const type = normalizePrefillType(q.get("type") || q.get("jobType") || q.get("category") || "");
    const town = normalizePrefillTown(q.get("town") || q.get("city") || q.get("zip") || "");
    const jobType = document.getElementById("jobType");
    const city = document.getElementById("city");
    if (type && jobType && !jobType.value) {
      jobType.value = type;
      const chips = Array.prototype.slice.call(document.querySelectorAll('[data-chip="job"]'));
      const match = chips.find(function (btn) { return btn.getAttribute("data-category") === type; });
      if (match) applyJobChip(match);
      else syncJobChips();
    }
    if (town && city && !String(city.value || "").trim()) {
      city.value = town;
    }
  }

  const statusToken = queryStatusToken();
  if (statusToken) {
    openStatusView(statusToken);
    return;
  }
  form.dataset.loadedAt = String(Date.now());
  bindChips();
  applyQueryPrefill();
  loadSlotBanner();
  if (window.HandHopWeather && typeof window.HandHopWeather.load === "function") {
    window.HandHopWeather.load().then(function (wx) {
      applyWeatherChips(wx);
    }).catch(function () {});
  }

  document.addEventListener("hh:langchange", function () {
    if (window.HH_I18N && typeof window.HH_I18N.applyDom === "function") window.HH_I18N.applyDom();
    const jtErr = document.getElementById("job-type-error");
    if (jtErr && !jtErr.hidden) jtErr.textContent = t("Please choose a job type.");
    document.querySelectorAll('[data-chip="job"]').forEach(function (btn) {
      const key = btn.getAttribute("data-i18n") || btn.getAttribute("data-title") || btn.textContent;
      btn.textContent = t(key);
    });
    if (photos.length) renderPhotos();
    if (lastReceiptRow) paintReceipt(lastReceiptRow);
    else if (lastReceiptRow === null) paintReceiptUnknown();
    const copyBtn = document.getElementById("copy-status-link");
    if (copyBtn && copyBtn.textContent) copyBtn.textContent = t("Copy status link");
    const submitBtn = document.getElementById("submit");
    if (submitBtn && form && !form.hidden && !submitBtn.disabled) submitBtn.textContent = t("Send request");
    const reviewSubmit = document.getElementById("review-submit");
    if (reviewSubmit && !reviewSubmit.disabled) reviewSubmit.textContent = t("Submit review");
    const refresh = document.getElementById("status-refresh");
    if (refresh && !refresh.disabled) refresh.textContent = t("Refresh status");
    if (window.HandHopWeather && typeof window.HandHopWeather.load === "function") {
      window.HandHopWeather.load().then(function (wx) { applyWeatherChips(wx); }).catch(function () {});
    }
  });
})();
