/* HandHop Crew — sync client (ships in every build). One per phone.
   Reads: live when online (cached for no-signal use), last-known copy offline.
   Writes: go to THIS user's outbox first, then to the backend. Ops carry the
   user id and are never replayed as anyone else. Rejected ops are kept in a
   needs-attention list for retry/discard; nothing is silently dropped. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.HHSync = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  class SyncError extends Error { constructor(m, code, extra) { super(m); this.code = code; if (extra) Object.assign(this, extra); } }
  const AuthError = SyncError;
  function memoryKV() { const m = new Map(); return { get: (k) => (m.has(k) ? m.get(k) : null), set: (k, v) => m.set(k, v) }; }
  function rid(prefix) { const b = new Uint8Array(16); globalThis.crypto.getRandomValues(b); return (prefix || "") + Array.from(b, (x) => x.toString(16).padStart(2, "0")).join(""); }
  const NET = () => new AuthError("No signal. Saved on this phone and will send when you're back online.", "network");
  class LocalClient {
    constructor(server, kv, opts) {
      this.server = server; this.kv = kv || memoryKV(); this.online = opts && "online" in opts ? opts.online : true;
      this.token = this.kv.get("hh-session") || null; this.userId = this.kv.get("hh-session-user") || null; this.needsSignIn = false;
      // real backend rotates its session (refresh token): keep the newest one on the phone
      if (server && "onTokenChange" in server) server.onTokenChange = (old, t) => { if (old === this.token) { this.token = t; this.kv.set("hh-session", t); } };
    }
    // KLC admin step-up: password again. Real backend returns a fresh session.
    async unlockAdmin(password) {
      const r = await this.server.unlockAdmin(this.token, password);
      if (r && r.token) { this.token = r.token; this.kv.set("hh-session", r.token); }
      return true;
    }
    pendingFor(jobId) { return this.outbox.filter((o) => o.jobId === jobId); }
    _k(name) { return name + ":" + this.userId; }
    _get(name) { return this.userId ? JSON.parse(this.kv.get(this._k(name)) || "[]") : []; }
    _set(name, v) { if (this.userId) this.kv.set(this._k(name), JSON.stringify(v)); }
    get outbox() { return this._get("hh-outbox"); }
    get failed() { return this._get("hh-failed"); }
    async login(u, p) { return this._adopt(await this.server.login(u, p)); }
    // invite / recovery link (tokens already removed from the address bar by the app)
    async adoptLink(params) { return this._adopt(await this.server.sessionFromLink(params)); }
    async setPassword(pw) { if (!this.token) throw new AuthError("Not signed in", "unauthenticated"); return this.server.setPassword(this.token, pw); }
    async resetPasswordForEmail(email, redirectTo) { return this.server.resetPasswordForEmail(email, redirectTo); }
    email() { return this.token && this.server.emailOf ? this.server.emailOf(this.token) : ""; }
    async _adopt(r) {
      this.token = r.token; this.userId = r.user.id; this.needsSignIn = false;
      this.kv.set("hh-session", r.token); this.kv.set("hh-session-user", r.user.id);
      if (this.online) await this.flush().catch(() => {});
      return r.user;
    }
    // Sign-out with unsent changes is refused unless force. Forced: the changes
    // stay saved for THIS person only and send next time they sign in.
    async logout(opts) {
      const n = this.outbox.length;
      if (n && !(opts && opts.force)) return { blocked: n };
      const t = this.token; this.token = null; this.kv.set("hh-session", "");
      if (t && this.online) { try { await this.server.logout(t); } catch (e) {} }
      this.userId = null; this.kv.set("hh-session-user", "");
      return { ok: true, kept: n };
    }
    async me() {
      if (!this.token) return null;
      if (!this.online) { const c = this.kv.get(this._k("hh-me")); return c ? JSON.parse(c) : null; }
      try { const m = await this.server.me(this.token); this.kv.set(this._k("hh-me"), JSON.stringify(m)); return m; }
      catch (e) { if (e.code === "unauthenticated") { this.token = null; this.kv.set("hh-session", ""); this.needsSignIn = true; return null; } throw e; }
    }
    // reads: live when online (and cached), last-known copy when offline
    async call(method, ...args) {
      const key = this._k("hh-cache:" + method + ":" + JSON.stringify(args));
      if (!this.online) { const c = this.kv.get(key); if (c) return JSON.parse(c); throw NET(); }
      const r = await this.server[method](this.token, ...args);
      try { if (["listJobs", "getJob", "workspace", "getStatus", "getEarnings", "notifications", "listOpenSlots", "listJobRequests", "getCrewAlertPrefs", "listPublicLeads"].includes(method)) this.kv.set(key, JSON.stringify(r)); } catch (e) {}
      return r;
    }
    // writes go to this user's outbox first. Returns { queued, result, error }.
    async write(method, args, meta) {
      if (!this.userId) throw new AuthError("Not signed in", "unauthenticated");
      const op = { id: (meta && meta.mid) || rid("m_"), userId: this.userId, method, args, at: Date.now(), label: (meta && meta.label) || method, jobId: (meta && meta.jobId) || null };
      const box = this.outbox; if (box.some((o) => o.id === op.id)) return { queued: true, duplicateTap: true };
      box.push(op); this._set("hh-outbox", box);
      if (!this.online || !this.token) return { queued: true };
      const r = await this.flush();
      const done = r.results.find((x) => x.id === op.id);
      if (done) return done.error ? { error: done.error } : { result: done.result };
      return { queued: true };
    }
    _argsWithId(op) {
      // payments carry their own id inside args; everything else gets the op id as mutation id
      return op.method === "recordPayment" ? op.args : [...op.args, op.id];
    }
    // N2: ONE flush at a time. Callers that arrive while a flush is running share it, and the running
    // flush picks up their op (it re-reads the outbox every turn). Ops leave the outbox by id, never by position.
    flush() {
      if (this._inflight) { this._again = true; return this._inflight; }
      const run = (async () => {
        const all = []; let last;
        try {
          do { this._again = false; last = await this._flushOnce(); all.push(...last.results); } while (this._again && !last.stopped);
        } finally { this._inflight = null; }
        return { ...last, results: all };
      })();
      this._inflight = run;
      return run;
    }
    _drop(name, id) { this._set(name, this._get(name).filter((o) => o.id !== id)); }
    async _flushOnce() {
      const results = [];
      if (!this.online || !this.token || !this.userId) return { results, stopped: "offline" };
      const tried = new Set();
      for (;;) {
        const op = this.outbox.find((o) => !tried.has(o.id)); if (!op) break;
        tried.add(op.id);
        if (op.userId !== this.userId) { // never replay as someone else; park it, never drop it
          this._drop("hh-outbox", op.id);
          const f = this.failed; f.push({ ...op, error: { code: "wrong_user", message: "Saved by a different person on this phone. Not sent.", current: null }, failedAt: Date.now() }); this._set("hh-failed", f);
          continue; }
        let res, err;
        try { res = await this.server[op.method](this.token, ...this._argsWithId(op)); }
        catch (e) { err = e; }
        if (err && err.code === "network") return { results, stopped: "network" };
        if (err && err.code === "unauthenticated") { this.needsSignIn = true; this.token = null; this.kv.set("hh-session", ""); return { results, stopped: "signin" }; }
        this._drop("hh-outbox", op.id);   // acked (or rejected): remove THIS op only
        if (res && res.possibleDuplicate) err = new AuthError("Looks like this job is already on the board", "possible_duplicate", { current: typeof res.possibleDuplicate === "object" ? res.possibleDuplicate : null });
        if (err) {
          const f = this.failed; f.push({ ...op, error: { code: err.code, message: err.message, current: err.current || null }, failedAt: Date.now() }); this._set("hh-failed", f);
          results.push({ id: op.id, error: { code: err.code, message: err.message, current: err.current || null } });
        } else results.push({ id: op.id, result: res });
      }
      return { results };
    }
    // needs-attention actions
    async retryFailed(opId, opts) {
      const f = this.failed; const i = f.findIndex((x) => x.id === opId); if (i < 0) return null;
      const op = f.splice(i, 1)[0]; this._set("hh-failed", f);
      const fresh = { id: op.id + "_r" + Date.now().toString(36), userId: op.userId, method: op.method, args: JSON.parse(JSON.stringify(op.args)), at: Date.now(), label: op.label, jobId: op.jobId };
      if (opts && opts.force) {
        // "use mine": re-send against the version the server just showed (the server requires a version)
        if (op.method === "updateJob" && fresh.args[1]) { const v = op.error && op.error.current && op.error.current.version; if (Number.isInteger(v)) fresh.args[1].expectedVersion = v; }
        if (op.method === "createJob" && fresh.args[1]) fresh.args[1].confirmNew = true;                // "save anyway"
        if (op.method === "recordPayment" && fresh.args[1]) fresh.args[1].allowOver = true;
      }
      if (op.method === "recordPayment") { fresh.id = op.id; } // keep the payment id: a payment can never land twice
      const box = this.outbox; box.push(fresh); this._set("hh-outbox", box);
      return this.flush();
    }
    discardFailed(opId) { this._set("hh-failed", this.failed.filter((x) => x.id !== opId)); }
  }

  return { LocalClient, SyncError, memoryKV, rid };
});
