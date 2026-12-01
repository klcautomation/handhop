(() => {
  "use strict";

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const SUBMIT_TIMEOUT_MS = 30000;
  const form = document.getElementById("job-form");
  const err = document.getElementById("form-error");
  const success = document.getElementById("form-success");
  const submit = document.getElementById("submit");
  const banner = document.getElementById("slot-banner");
  const refEl = document.getElementById("form-ref");

  let sourceSlotId = null;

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
      .toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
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
    banner.innerHTML = "<p>Requesting open slot" + (line ? ": <strong>" + escapeHtml(line) + "</strong>" : ".") + "</p>";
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

  function confirm(id) {
    form.hidden = true;
    success.hidden = false;
    if (id && refEl) {
      refEl.hidden = false;
      refEl.textContent = "Reference: " + id;
    }
  }

  const PHOTO_MAX_EDGE = 1600;
  const PHOTO_MAX_BYTES = 3000000;
  const photoInput = document.getElementById("photo");
  const previewWrap = document.getElementById("photo-preview-wrap");
  const preview = document.getElementById("photo-preview");
  const photoRemove = document.getElementById("photo-remove");
  let previewUrl = "";

  function clearPhoto() {
    if (photoInput) photoInput.value = "";
    if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = ""; }
    if (preview) preview.removeAttribute("src");
    if (previewWrap) previewWrap.hidden = true;
  }

  function showPreview(file) {
    if (!file || !preview || !previewWrap) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(file);
    preview.src = previewUrl;
    previewWrap.hidden = false;
  }

  if (photoInput) {
    photoInput.addEventListener("change", function () {
      const file = photoInput.files && photoInput.files[0];
      if (!file) { clearPhoto(); return; }
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
        clearPhoto();
        showError("Please choose a JPEG, PNG, or WebP photo.");
        return;
      }
      clearError();
      showPreview(file);
    });
  }
  if (photoRemove) photoRemove.addEventListener("click", function () { clearPhoto(); clearError(); });

  function newPhotoId() {
    if (window.crypto && typeof crypto.randomUUID === "function") return crypto.randomUUID();
    const bytes = new Uint8Array(16);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    return hex.slice(0, 8) + "-" + hex.slice(8, 12) + "-" + hex.slice(12, 16) + "-" + hex.slice(16, 20) + "-" + hex.slice(20);
  }

  // Re-encode through <canvas> so EXIF/GPS never leaves the browser.
  // Never upload the raw original File object.
  function compressPhoto(file) {
    return new Promise(function (resolve, reject) {
      if (!file) return resolve(null);
      const type = file.type || "";
      if (!/^image\/(jpeg|png|webp)$/.test(type)) {
        return reject(new Error("Please choose a JPEG, PNG, or WebP photo."));
      }
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = function () {
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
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
        if (!ctx) { URL.revokeObjectURL(url); return reject(new Error("That photo could not be read.")); }
        ctx.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        const outType = type === "image/png" ? "image/png" : (type === "image/webp" ? "image/webp" : "image/jpeg");
        const ext = outType === "image/png" ? "png" : (outType === "image/webp" ? "webp" : "jpg");
        const qualities = [0.82, 0.7, 0.55];
        const tryQ = function (i) {
          const q = outType === "image/png" ? undefined : qualities[Math.min(i, qualities.length - 1)];
          canvas.toBlob(function (blob) {
            if (!blob) return reject(new Error("That photo could not be read."));
            if (blob.size > PHOTO_MAX_BYTES && outType !== "image/png" && i < qualities.length - 1) {
              return tryQ(i + 1);
            }
            if (blob.size > PHOTO_MAX_BYTES) {
              return reject(new Error("That photo is too large. Try a smaller one."));
            }
            resolve({ blob: blob, ext: ext, type: outType });
          }, outType, q);
        };
        tryQ(0);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("That photo could not be read.")); };
      img.src = url;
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
      if (!res || !res.ok) throw new Error("We couldn’t attach that photo. Try again, or send the request without a photo.");
      return path;
    });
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
    if (!name || !email || !city || !jobType || !description) {
      showError("Please fill in every required field, including email.");
      if (!email) form.email.focus();
      return;
    }
    if (!EMAIL_RE.test(email)) {
      showError("Enter a valid email address.");
      form.email.focus();
      return;
    }
    if (phone) {
      const digits = phone.replace(/\D/g, "");
      if (!(/^\d{10}$/.test(digits) || /^1\d{10}$/.test(digits))) {
        showError("Enter a valid U.S. phone number.");
        form.phone.focus();
        return;
      }
    }
    const loadedAt = Number(form.dataset.loadedAt || 0);
    const dwell = loadedAt ? (Date.now() - loadedAt) : 0;
    if (dwell < 2000) {
      showError("That went a little too fast. Please wait a second and send it again.");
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
    submit.textContent = "Sending…";
    const photoFile = photoInput && photoInput.files && photoInput.files[0] ? photoInput.files[0] : null;
    const controller = "AbortController" in window ? new AbortController() : null;
    const timer = window.setTimeout(function () { if (controller) controller.abort(); }, SUBMIT_TIMEOUT_MS);
    const packedPromise = photoFile ? compressPhoto(photoFile) : Promise.resolve(null);
    packedPromise
      .then((packed) => readPublicSupabase().then((cfg) => ({ cfg: cfg, packed: packed })))
      .then((ctx) => uploadPhoto(ctx.cfg, ctx.packed).then((photoPath) => {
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
          p_photo_path: photoPath,
          p_dwell_ms: dwell
        };
        return fetch(ctx.cfg.url + "/rest/v1/rpc/hh_submit_job_request", {
          method: "POST",
          headers: rpcHeaders(ctx.cfg.key),
          body: JSON.stringify(body),
          signal: controller ? controller.signal : undefined
        });
      }))
      .then((res) => {
        if (!res || !res.ok) return res && res.json().catch(function () { return {}; }).then(function (j) {
          const msg = (j && (j.message || j.error)) || "We couldn’t send that just now. Please try again in a minute.";
          throw new Error(msg);
        });
        return res.json();
      })
      .then((data) => {
        const row = Array.isArray(data) ? data[0] : data;
        const id = row && row.id ? String(row.id) : "";
        confirm(id);
      })
      .catch((e) => {
        const msg = (e && e.name === "AbortError")
          ? "We couldn’t send that just now. Please try again in a minute."
          : ((e && e.message) || "We couldn’t send that just now. Please try again in a minute.");
        showError(msg);
        submit.disabled = false;
        submit.textContent = "Send request";
      })
      .finally(function () {
        window.clearTimeout(timer);
      });
  });

  form.dataset.loadedAt = String(Date.now());
  loadSlotBanner();
})();
