/* HandHop Crew, real backend adapter (Supabase: Auth + Postgres RPC + Storage).
   Same method names and arguments as the local mock, so the app and the sync
   client don't care which one is plugged in. Every data call goes to a
   hh_* database function; the database enforces who may do what.
   Settings come from config.js (key added at build time). Uses ONLY the public anon key
   plus the signed-in person's own session. No keys live in this file. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.HHSupabase = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  class BackendError extends Error { constructor(m, code, extra) { super(m); this.code = code; if (extra) Object.assign(this, extra); } }
  const CODES = ["forbidden", "invalid", "conflict", "overpay", "step_up", "unauthenticated", "payment_required", "card_required", "exists"];
  const NET = () => new BackendError("No signal. Saved on this phone and will send when you're back online.", "network");

  class SupabaseServer {
    constructor(cfg, opts) {
      if (!cfg || !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(cfg.url || "")) throw new Error("Backend URL missing or not a Supabase URL");
      if (!cfg.anonKey) throw new Error("Backend anon key missing (config)");
      this.url = cfg.url; this.key = cfg.anonKey;
      this.fetch = (opts && opts.fetch) || ((...a) => globalThis.fetch(...a));
      this.now = (opts && opts.now) || (() => Date.now());
      this.timeoutMs = (opts && opts.timeoutMs) || 15000;
      this.onTokenChange = null;       // set by the sync client: keeps the newest session on the phone
      this.refreshing = new Map();     // one refresh at a time per session
      this.paths = new Map();          // photo id -> storage path (from job views)
      this.jobWs = new Map();          // job id -> workspace id (for photo paths)
    }
    // ---- http ----
    async _http(path, init) {
      const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const t = ctl ? setTimeout(() => ctl.abort(), this.timeoutMs) : null;
      try { return await this.fetch(this.url + path, Object.assign({}, init, ctl ? { signal: ctl.signal } : {})); }
      catch (e) { throw NET(); }
      finally { if (t) clearTimeout(t); }
    }
    static _pack(s, email) { return JSON.stringify({ a: s.access_token, r: s.refresh_token, e: s.expires_at || 0, id: s.user && s.user.id, em: email || (s.user && s.user.email) || "" }); }
    static _unpack(token) { try { const t = JSON.parse(token); return t && t.a && t.r ? t : null; } catch (e) { return null; } }
    async _auth(grant, body) {
      const r = await this._http("/auth/v1/token?grant_type=" + grant, { method: "POST", headers: { apikey: this.key, "Content-Type": "application/json" }, body: JSON.stringify(body) });
      let j = {}; try { j = await r.json(); } catch (e) {}
      if (r.status === 429) throw new BackendError("Too many tries. Wait a few minutes and try again.", "locked");
      if (!r.ok) throw new BackendError(grant === "password" ? "Wrong email or password." : "Please sign in again.", grant === "password" ? "bad_login" : "unauthenticated");
      return j;
    }
    async _session(token) {
      const t = SupabaseServer._unpack(token);
      if (!t) throw new BackendError("Not signed in", "unauthenticated");
      if (t.e && t.e * 1000 > this.now() + 60000) return t;
      if (!this.refreshing.has(t.r)) {
        this.refreshing.set(t.r, (async () => {
          const s = await this._auth("refresh_token", { refresh_token: t.r });
          const nt = SupabaseServer._pack(s, t.em);
          if (this.onTokenChange) this.onTokenChange(token, nt);
          return SupabaseServer._unpack(nt);
        })().finally(() => setTimeout(() => this.refreshing.delete(t.r), 10000)));
      }
      return this.refreshing.get(t.r);
    }
    async _rpc(token, fn, args, retried) {
      const s = await this._session(token);
      const r = await this._http("/rest/v1/rpc/" + fn, { method: "POST",
        headers: { apikey: this.key, Authorization: "Bearer " + s.a, "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(args || {}) });
      let j = null; const txt = await r.text(); try { j = txt ? JSON.parse(txt) : null; } catch (e) { j = null; }
      if (r.ok) return this._remember(j);
      const hint = j && j.hint, msg = (j && j.message) || "Something went wrong";
      if (r.status === 401 && !retried) { // expired access token: force one refresh, then retry once
        const t = SupabaseServer._unpack(token); if (t) { t.e = 0; return this._rpc(JSON.stringify(t), fn, args, true); } }
      if (r.status === 401) throw new BackendError("Please sign in again.", "unauthenticated");
      if (CODES.includes(hint)) {
        const extra = {};
        if (hint === "conflict" && j.details) { try { extra.current = JSON.parse(j.details); } catch (e) {} }
        throw new BackendError(msg, hint, extra);
      }
      if (j && j.code === "42501") throw new BackendError("Not allowed", "forbidden");
      if (r.status === 404 && j && /could not find the function|PGRST202/i.test(String(j.message || "") + String(j.code || ""))) throw new BackendError("That isn't available yet. Try again in a little while.", "unavailable");
      if (r.status === 429) throw new BackendError("Busy. Try again in a minute.", "rate_limited");
      if (r.status >= 500) throw new BackendError("The server had a problem. Kept on this phone; try again.", "server");
      throw new BackendError(msg, "invalid");
    }
    // Calls a Supabase Edge Function with the signed-in crew member's own session token.
    async _fn(token, name, body) {
      const s = await this._session(token);
      const r = await this._http("/functions/v1/" + name, { method: "POST",
        headers: { apikey: this.key, Authorization: "Bearer " + s.a, "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(body || {}) });
      let j = null; const txt = await r.text(); try { j = txt ? JSON.parse(txt) : null; } catch (e) { j = null; }
      if (r.status === 401) throw new BackendError("Please sign in again.", "unauthenticated");
      if (r.status === 403) throw new BackendError("Not allowed", "forbidden");
      if (!r.ok || !j) throw new BackendError("The email service had a problem. Copy the job link and send it yourself.", "server");
      return j;
    }
    _remember(v) {
      const visit = (x) => { if (!x || typeof x !== "object") return;
        if (Array.isArray(x)) return x.forEach(visit);
        if (x.workspaceId && x.photos && x.id) { this.jobWs.set(x.id, x.workspaceId); x.photos.forEach((p) => p.path && this.paths.set(p.id, p.path)); }
        if (x.job) visit(x.job); if (x.possibleDuplicate) visit(x.possibleDuplicate); };
      visit(v); return v;
    }

    // ---- auth ----
    async login(email, password) {
      const em = String(email || "").trim().toLowerCase().slice(0, 120);
      const s = await this._auth("password", { email: em, password: String(password || "").slice(0, 200) });
      const token = SupabaseServer._pack(s, em);
      return { token, user: await this.me(token) };
    }
    async logout(token) {
      const t = SupabaseServer._unpack(token); if (!t) return true;
      try { await this._http("/auth/v1/logout", { method: "POST", headers: { apikey: this.key, Authorization: "Bearer " + t.a } }); } catch (e) {}
      return true;
    }
    async me(token) { return this._rpc(token, "hh_me", {}); }
    emailOf(token) { const t = SupabaseServer._unpack(token); return (t && t.em) || ""; }
    // Invite / recovery link: Supabase sends the person to the Site URL with
    // #access_token=…&refresh_token=…&type=invite|recovery (or ?token_hash=&type=recovery).
    // The app takes the tokens off the address bar first (app.js), then turns them into a session here.
    async sessionFromLink(p) {
      const typ = String((p && p.type) || "recovery").toLowerCase();
      const tokenHash = String((p && p.token_hash) || "");
      if (tokenHash) {
        const r = await this._http("/auth/v1/verify", { method: "POST",
          headers: { apikey: this.key, "Content-Type": "application/json" },
          body: JSON.stringify({ type: typ || "recovery", token_hash: tokenHash }) });
        let j = {}; try { j = await r.json(); } catch (e) {}
        if (!r.ok || !j.access_token || !j.refresh_token)
          throw new BackendError("This sign-in link has expired or was already used. Ask for a new one.", "bad_link");
        const token = SupabaseServer._pack(j, String((j.user && j.user.email) || "").toLowerCase());
        return { token, user: await this.me(token) };
      }
      const a = String((p && p.access_token) || ""), rt = String((p && p.refresh_token) || "");
      if (!/^[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}$/.test(a) || a.length > 4000 || !/^[A-Za-z0-9_-]{6,200}$/.test(rt))
        throw new BackendError("This sign-in link isn't complete. Open the newest email and tap the link again.", "bad_link");
      const r = await this._http("/auth/v1/user", { headers: { apikey: this.key, Authorization: "Bearer " + a } });
      if (!r.ok) throw new BackendError("This sign-in link has expired or was already used. Ask for a new one.", "bad_link");
      let u = {}; try { u = await r.json(); } catch (e) {}
      const nowS = Math.floor(this.now() / 1000);
      let exp = Number(p.expires_at) || nowS + (Number(p.expires_in) || 900);
      if (!(exp > nowS && exp < nowS + 86400 * 7)) exp = nowS + 60; // odd value: refresh soon instead of trusting it
      const token = SupabaseServer._pack({ access_token: a, refresh_token: rt, expires_at: exp, user: u }, String(u.email || "").toLowerCase());
      return { token, user: await this.me(token) };
    }
    // Forgot password: send a recovery email (same as supabase.auth.resetPasswordForEmail).
    async resetPasswordForEmail(email, redirectTo) {
      const em = String(email || "").trim().toLowerCase().slice(0, 120);
      if (!em) throw new BackendError("Enter your email first.", "invalid");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) throw new BackendError("Enter a valid email address.", "invalid");
      const dest = String(redirectTo || "https://handhop.klcautomation.net/app/");
      const path = "/auth/v1/recover?redirect_to=" + encodeURIComponent(dest);
      const r = await this._http(path, { method: "POST",
        headers: { apikey: this.key, "Content-Type": "application/json" },
        body: JSON.stringify({ email: em }) });
      if (r.status === 429) throw new BackendError("Too many tries. Wait a few minutes and try again.", "locked");
      if (!r.ok) {
        let j = {}; try { j = await r.json(); } catch (e) {}
        throw new BackendError((j && (j.msg || j.message)) || "Couldn't send the reset email. Try again.", r.status >= 500 ? "server" : "invalid");
      }
      return true;
    }
    // Save the signed-in person's own new password (Supabase Auth updateUser), then clear the "must set" flag.
    async setPassword(token, password) {
      const pw = String(password || "");
      if (pw.length < 10 || pw.length > 72) throw new BackendError("Use 10 to 72 characters.", "invalid");
      const s = await this._session(token);
      const r = await this._http("/auth/v1/user", { method: "PUT",
        headers: { apikey: this.key, Authorization: "Bearer " + s.a, "Content-Type": "application/json" }, body: JSON.stringify({ password: pw }) });
      if (!r.ok) {
        let j = {}; try { j = await r.json(); } catch (e) {}
        const m = String(j.error_code || j.code || "") + " " + String(j.msg || j.message || j.error_description || "");
        if (r.status === 401) throw new BackendError("This link or sign-in has expired. Ask for a new link.", "unauthenticated");
        if (r.status === 429) throw new BackendError("Too many tries. Wait a few minutes and try again.", "locked");
        if (/same_password|same/i.test(m)) throw new BackendError("Pick a password you haven't used here before.", "invalid");
        if (/reauth/i.test(m)) throw new BackendError("For safety, sign in again first, then set your password.", "unauthenticated");
        if (/weak|short|length|character/i.test(m)) throw new BackendError("That password is too weak. Use 10+ characters with letters and numbers.", "invalid");
        throw new BackendError("Couldn't save the password. Try again.", r.status >= 500 ? "server" : "invalid");
      }
      await this._rpc(token, "hh_password_set", {});
      return true;
    }
    // KLC admin step-up: sign in again with the password => fresh "password" proof in the session
    async unlockAdmin(token, password) {
      const t = SupabaseServer._unpack(token); if (!t) throw new BackendError("Not signed in", "unauthenticated");
      const s = await this._auth("password", { email: t.em, password: String(password || "") }).catch((e) => { throw new BackendError("Wrong password.", e.code); });
      return { token: SupabaseServer._pack(s, t.em) };
    }
    // ---- reads ----
    registerContractor(token, name, services, towns, termsAccepted, termsVersion) {
      return this._rpc(token, "hh_register_contractor", {
        p_name: name, p_services: services || [], p_towns: towns || [], p_terms_accepted: !!termsAccepted, p_terms_version: termsVersion || "2026-12-01"
      });
    }
    currentTermsVersion(token) { return this._rpc(token, "hh_current_terms_version", {}); }
    async signupOptions(token) {
      const services = await this._rpc(token, "hh_allowed_services", {});
      const towns = await this._rpc(token, "hh_allowed_towns", {});
      return { services: services || [], towns: towns || [] };
    }
    async authUser(token) {
      const s = await this._session(token);
      const r = await this._http("/auth/v1/user", { headers: { apikey: this.key, Authorization: "Bearer " + s.a } });
      if (!r.ok) return {};
      try { return await r.json(); } catch (e) { return {}; }
    }
    workspace(token, ws) { return this._rpc(token, "hh_workspace", { ws }); }
    listJobs(token, ws) { return this._rpc(token, "hh_list_jobs", { ws }); }
    getJob(token, id) { return this._rpc(token, "hh_get_job", { job: id }); }
    listCustomers(token, ws) { return this._rpc(token, "hh_list_customers", { ws }); }
    async getPhoto(token, jobId, photoId) {
      let path = this.paths.get(photoId);
      if (!path) { await this.getJob(token, jobId); path = this.paths.get(photoId); }
      if (!path) return null;
      const s = await this._session(token);
      const r = await this._http("/storage/v1/object/authenticated/job-photos/" + path.split("/").map(encodeURIComponent).join("/"), { headers: { apikey: this.key, Authorization: "Bearer " + s.a } });
      if (!r.ok) return null;
      const blob = await r.blob();
      if (typeof FileReader === "undefined") return null;
      return new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.onerror = () => res(null); fr.readAsDataURL(blob); });
    }
    // ---- writes ----
    createJob(token, ws, input, mid) { return this._rpc(token, "hh_create_job", { ws, input: input || {}, mid }); }
    assignJob(token, jobId, who, mid) { return this._rpc(token, "hh_assign_job", { job: jobId, who: who || null, mid }); }
    updateJob(token, jobId, patch, mid) { return this._rpc(token, "hh_update_job", { job: jobId, patch: patch || {}, mid }); }
    recordPayment(token, jobId, p) { return this._rpc(token, "hh_record_payment", { job: jobId, p: p || {} }); }
    addWage(token, jobId, w, mid) { return this._rpc(token, "hh_add_wage", { job: jobId, w: w || {}, mid }); }
    async addPhoto(token, jobId, ph, mid) {
      ph = ph || {};
      const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(ph.dataUrl || ""));
      if (!m || ph.dataUrl.length > 540000) throw new BackendError("Photo must be a JPEG/PNG under 400 KB", "invalid");
      if (!/^[A-Za-z0-9_\-]{8,80}$/.test(String(mid || ""))) throw new BackendError("Missing change id", "invalid");
      let ws = this.jobWs.get(jobId); if (!ws) { await this.getJob(token, jobId); ws = this.jobWs.get(jobId); }
      if (!ws) throw new BackendError("Not found", "forbidden");
      const ext = m[1] === "jpeg" ? "jpg" : m[1];
      const path = ws + "/" + jobId + "/" + mid + "." + ext; // same change id => same file, so a retry can't add a 2nd photo
      const bin = typeof atob === "function" ? atob(m[2]) : Buffer.from(m[2], "base64").toString("binary");
      const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const s = await this._session(token);
      const r = await this._http("/storage/v1/object/job-photos/" + path, { method: "POST",
        headers: { apikey: this.key, Authorization: "Bearer " + s.a, "Content-Type": "image/" + m[1], "x-upsert": "false" }, body: bytes });
      if (!r.ok) {
        let j = {}; try { j = await r.json(); } catch (e) {}
        const dup = r.status === 409 || /exist|duplicate/i.test(String(j.error || j.message || ""));
        if (!dup) {
          if (r.status === 413 || /size/i.test(String(j.message || ""))) throw new BackendError("Photo is too big. Try again.", "invalid");
          if (r.status === 401) throw new BackendError("Please sign in again.", "unauthenticated");
          if (r.status === 400 || r.status === 403) throw new BackendError("Not allowed", "forbidden");
          if (r.status >= 500) throw new BackendError("Photo storage had a problem. Kept on this phone; try again.", "server");
          throw new BackendError("Photo upload failed", "invalid");
        }
      }
      return this._rpc(token, "hh_add_photo", { job: jobId, kind: ph.kind === "after" ? "after" : "before", path, mid });
    }
    deleteCustomer(token, ws, customerId) { return this._rpc(token, "hh_delete_customer", { ws, customer: customerId }); }
    addExpense(token, ws, input, mid) { return this._rpc(token, "hh_add_expense", { ws, input: input || {}, mid }); }
    async getEarnings(token, ws, userId, from, to) {
      const t = SupabaseServer._unpack(token);
      if (t && t.id && userId && userId !== t.id) throw new BackendError("Earnings are private", "forbidden");
      return this._rpc(token, "hh_my_summary", { ws, day_from: from, day_to: to || from });
    }
    setAvailable(token, available) { return this._rpc(token, "hh_set_available", { avail: !!available }); }
    getStatus(token, ws) { return this._rpc(token, "hh_get_status", { ws }); }
    notifications(token) { return this._rpc(token, "hh_notifications", {}); }
    markSeen(token, ids) { return this._rpc(token, "hh_mark_seen", { ids }); }
    klcAdminOverview(token) { return this._rpc(token, "hh_klc_admin_overview", {}); }
    listOpenSlots(token, ws) { return this._rpc(token, "hh_list_open_slots", { ws }); }
    postOpenSlot(token, ws, input, mid) { return this._rpc(token, "hh_post_open_slot", { ws, input: input || {}, mid }); }
    hideOpenSlot(token, ws, slot, mid) { return this._rpc(token, "hh_hide_open_slot", { ws, slot, mid }); }
    fillOpenSlot(token, ws, slot, mid) { return this._rpc(token, "hh_fill_open_slot", { ws, slot, mid }); }
    listJobRequests(token, ws) { return this._rpc(token, "hh_list_job_requests", { p_workspace_id: ws }); }
    approveJobRequest(token, ws, id, mid) { return this._rpc(token, "hh_approve_job_request", { p_workspace_id: ws, p_request_id: id }); }
    claimJobRequest(token, ws, id, mid) { return this._rpc(token, "hh_claim_job_request", { p_workspace_id: ws, p_request_id: id }); }
    dismissJobRequest(token, ws, id, mid) { return this._rpc(token, "hh_dismiss_job_request", { p_workspace_id: ws, p_request_id: id }); }
    releaseJobRequest(token, ws, id, mid) { return this._rpc(token, "hh_release_job_request", { p_workspace_id: ws, p_request_id: id }); }
    // p14: save date, time, quote and note on a claimed request (also used to reschedule). Needs 20261206_hh_schedule_job_request.sql.
    scheduleJobRequest(token, ws, id, input, mid) {
      const i = input || {};
      return this._rpc(token, "hh_schedule_job_request", { p_workspace_id: ws, p_request_id: id, p_date: i.date, p_time: i.time, p_quote: i.quote || "", p_note: i.note || "" });
    }
    completeJobRequest(token, ws, id, mid) { return this._rpc(token, "hh_complete_job_request", { ws, p_id: id }); }
    getCrewAlertPrefs(token, ws) { return this._rpc(token, "hh_get_crew_alert_prefs", { ws }); }
    saveCrewAlertPrefs(token, ws, emailEnabled, alertEmail, categories) {
      return this._rpc(token, "hh_save_crew_alert_prefs", {
        ws,
        p_email_enabled: !!emailEnabled,
        p_alert_email: alertEmail || "",
        p_categories: Array.isArray(categories) ? categories : []
      });
    }
    getCrewReviewSettings(token, ws) { return this._rpc(token, "hh_get_crew_review_settings", { ws }); }
    saveCrewReviewSettings(token, ws, googleReviewUrl) {
      return this._rpc(token, "hh_save_crew_review_settings", { ws, p_google_review_url: googleReviewUrl || "" });
    }
    async listPublicLeads(token) {
      const s = await this._session(token);
      const path = "/rest/v1/hh_public_leads?is_active=eq.true&select=id,source,source_label,source_url,title,summary,trade,location,pay_text,posted_at,fetched_at&order=posted_at.desc.nullslast&limit=80";
      const send = (access) => this._http(path, {
        headers: { apikey: this.key, Authorization: "Bearer " + access, Accept: "application/json" }
      });
      let r = await send(s.a);
      if (r.status === 401) {
        const tkn = SupabaseServer._unpack(token);
        if (tkn) { tkn.e = 0; const s2 = await this._session(JSON.stringify(tkn)); r = await send(s2.a); }
      }
      const txt = await r.text();
      let j = null; try { j = txt ? JSON.parse(txt) : []; } catch (e) { j = []; }
      if (r.status === 401) throw new BackendError("Please sign in again.", "unauthenticated");
      if (!r.ok) throw new BackendError("Could not load live local leads.", "invalid");
      return Array.isArray(j) ? j : [];
    }
    async signJobRequestPhoto(token, path) {
      const p = String(path || "");
      if (!/^incoming\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$/i.test(p)) return null;
      const s = await this._session(token);
      const r = await this._http("/storage/v1/object/sign/hh-job-photos/" + p, {
        method: "POST",
        headers: { apikey: this.key, Authorization: "Bearer " + s.a, "Content-Type": "application/json" },
        body: JSON.stringify({ expiresIn: 600 })
      });
      if (!r.ok) return null;
      let j = {}; try { j = await r.json(); } catch (e) { return null; }
      const signed = j.signedURL || j.signedUrl || j.url;
      if (!signed) return null;
      if (/^https?:\/\//i.test(signed)) return signed;
      let rel = String(signed);
      if (!rel.startsWith("/")) rel = "/" + rel;
      if (rel.startsWith("/storage/v1/")) return this.url + rel;
      return this.url + "/storage/v1" + rel;
    }
    async spotPhoto(token, payload) {
      const s = await this._session(token);
      const r = await this._http("/functions/v1/hh-photo-spot", {
        method: "POST",
        headers: { apikey: this.key, Authorization: "Bearer " + s.a, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload || {})
      });
      let j = null;
      const txt = await r.text();
      try { j = txt ? JSON.parse(txt) : null; } catch (e) { j = null; }
      if (r.status === 401) throw new BackendError("Please sign in again.", "unauthenticated");
      if (r.status === 403) throw new BackendError("Not allowed", "forbidden");
      if (r.status === 404 || r.status === 503) return { ok: false, configured: false, error: "unavailable" };
      if (r.status === 429) return Object.assign({ ok: false, error: "cap_reached" }, j || {});
      if (!r.ok || !j) return { ok: false, error: "server" };
      return j;
    }
  }
  return { SupabaseServer, BackendError };
});
