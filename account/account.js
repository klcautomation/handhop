/* Homeowner account: Supabase Auth email + password. Shows only requests posted with this verified email. */
(() => {
  "use strict";
  const KEY = "hh-home-session";
  const S = {
    en: {
      title: "Your HandHop account", intro: "Log in to see your requests, estimates and invoices in one place. Use the same email you used to post your job.",
      login: "Log in", signup: "Create account", email: "Email", password: "Password", newPassword: "New password",
      show: "Show password", forgot: "Forgot your password?", sendReset: "Email me a reset link", backLogin: "Back to log in",
      pwRule: "At least 8 characters.", savePw: "Save new password", logout: "Log out",
      signedAs: "Logged in as {email}", working: "One moment…", loading: "Loading your requests…",
      checkEmail: "Check your email for a link to confirm your account. Then come back here and log in.",
      resetSent: "If that email has a HandHop account, we sent a link to reset your password.",
      resetTitle: "Set a new password", pwSaved: "Password saved. You're logged in.",
      confirmed: "Email confirmed. You're logged in.",
      badLogin: "That email and password don't match. Try again or reset your password.",
      notConfirmed: "Confirm your email first. Check your inbox for the link we sent.",
      weakPw: "Use at least 8 characters for your password.", badEmail: "Enter a valid email address.",
      exists: "That email already has an account. Log in or reset your password.",
      linkBad: "That link expired or was already used. Request a new one below.",
      rate: "Too many tries. Wait a minute and try again.", net: "We couldn't reach HandHop. Check your connection and try again.",
      off: "Homeowner accounts are not turned on right now. Use the private status link your crew sent you.",
      crew: "This is a crew login. Crews use the crew app. To follow your own home projects, create a separate homeowner account.",
      verify: "Confirm your email to see your requests.",
      none: "No requests yet for this email. Post a job and it will show up here.",
      post: "Post a job", requests: "Your requests", refresh: "Refresh",
      waiting: "Waiting for a crew", claimed: "Claimed by a local crew", completed: "Job completed", closed: "Closed",
      posted: "Posted {date}", estimate: "Estimate", invoice: "Invoice", estimateTotal: "Estimate total", invoiceTotal: "Invoice total",
      sent: "Awaiting your decision", approved: "Approved", declined: "Declined", withdrawn: "Withdrawn by the crew",
      unpaid: "Unpaid", paid: "Paid", approve: "Approve estimate", decline: "Decline estimate", pay: "Pay the crew",
      noEstimate: "The crew has not shared an estimate yet.",
      paymentNote: "You pay the crew directly. The crew updates the invoice after they receive payment.",
      paymentMissing: "The crew has not added a payment link. Contact the crew to arrange payment.",
      decisionError: "We couldn't confirm your choice. Refresh and try again.", qtyPrice: "{qty} × {price}"
    },
    es: {
      title: "Tu cuenta de HandHop", intro: "Inicia sesión para ver tus solicitudes, cotizaciones y facturas en un solo lugar. Usa el mismo correo con el que publicaste tu trabajo.",
      login: "Iniciar sesión", signup: "Crear cuenta", email: "Correo electrónico", password: "Contraseña", newPassword: "Nueva contraseña",
      show: "Mostrar contraseña", forgot: "¿Olvidaste tu contraseña?", sendReset: "Envíame un enlace para restablecerla", backLogin: "Volver a iniciar sesión",
      pwRule: "Mínimo 8 caracteres.", savePw: "Guardar nueva contraseña", logout: "Cerrar sesión",
      signedAs: "Sesión iniciada como {email}", working: "Un momento…", loading: "Cargando tus solicitudes…",
      checkEmail: "Revisa tu correo para confirmar tu cuenta con el enlace que te enviamos. Luego vuelve aquí e inicia sesión.",
      resetSent: "Si ese correo tiene una cuenta de HandHop, te enviamos un enlace para restablecer tu contraseña.",
      resetTitle: "Crea una nueva contraseña", pwSaved: "Contraseña guardada. Ya iniciaste sesión.",
      confirmed: "Correo confirmado. Ya iniciaste sesión.",
      badLogin: "El correo y la contraseña no coinciden. Inténtalo de nuevo o restablece tu contraseña.",
      notConfirmed: "Primero confirma tu correo. Busca en tu bandeja de entrada el enlace que te enviamos.",
      weakPw: "Tu contraseña debe tener al menos 8 caracteres.", badEmail: "Escribe un correo electrónico válido.",
      exists: "Ese correo ya tiene una cuenta. Inicia sesión o restablece tu contraseña.",
      linkBad: "Ese enlace venció o ya se usó. Pide uno nuevo aquí abajo.",
      rate: "Demasiados intentos. Espera un minuto y vuelve a intentarlo.", net: "No pudimos conectar con HandHop. Revisa tu conexión e inténtalo de nuevo.",
      off: "Las cuentas para dueños de casa no están activas por ahora. Usa el enlace privado de seguimiento que te envió tu cuadrilla.",
      crew: "Esta es una cuenta de cuadrilla. Las cuadrillas usan la app de cuadrillas. Para seguir los proyectos de tu casa, crea una cuenta aparte de dueño de casa.",
      verify: "Confirma tu correo para ver tus solicitudes.",
      none: "Todavía no hay solicitudes con este correo. Publica un trabajo y aparecerá aquí.",
      post: "Publicar un trabajo", requests: "Tus solicitudes", refresh: "Actualizar",
      waiting: "Esperando una cuadrilla", claimed: "Tomada por una cuadrilla local", completed: "Trabajo terminado", closed: "Cerrada",
      posted: "Publicada el {date}", estimate: "Cotización", invoice: "Factura", estimateTotal: "Total de la cotización", invoiceTotal: "Total de la factura",
      sent: "Pendiente de tu decisión", approved: "Aprobada", declined: "Rechazada", withdrawn: "Retirada por la cuadrilla",
      unpaid: "Pendiente de pago", paid: "Pagada", approve: "Aprobar cotización", decline: "Rechazar cotización", pay: "Pagar a la cuadrilla",
      noEstimate: "La cuadrilla todavía no ha compartido una cotización.",
      paymentNote: "Le pagas directamente a la cuadrilla. La cuadrilla actualiza la factura cuando recibe el pago.",
      paymentMissing: "La cuadrilla todavía no agregó un enlace de pago. Comunícate con ella para acordar el pago.",
      decisionError: "No pudimos confirmar tu decisión. Actualiza e inténtalo de nuevo.", qtyPrice: "{qty} × {price}"
    }
  };
  const root = document.getElementById("hh-account");
  const lang = () => (window.HH_I18N?.getLang?.() === "es" ? "es" : "en");
  const t = (k, v = {}) => (S[lang()][k] || S.en[k] || k).replace(/\{(\w+)\}/g, (_, x) => v[x] ?? "");
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "class") n.className = v; else if (k.startsWith("on")) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? "" : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) n.append(c);
    return n;
  };
  let cfg = null, view = "login", flash = null, flashKind = "note", busy = false, requests = null, decisionError = "";

  async function readConfig() {
    const txt = await (await fetch("/app/config.js", { cache: "no-cache" })).text();
    const url = (txt.match(/supabaseUrl:\s*"([^"]+)"/) || [])[1], key = (txt.match(/supabaseAnonKey:\s*"([^"]+)"/) || [])[1];
    if (!url || !key || !/^https:\/\/[a-z0-9.-]+$/.test(url)) throw new Error("config");
    return { url, key };
  }
  async function call(path, { method = "POST", body, token } = {}) {
    let r;
    try {
      r = await fetch(cfg.url + path, { method, cache: "no-store", referrerPolicy: "no-referrer",
        headers: { apikey: cfg.key, Authorization: "Bearer " + (token || cfg.key), "Content-Type": "application/json", Accept: "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body) });
    } catch (_) { const e = new Error("net"); e.key = "net"; throw e; }
    const text = await r.text(); let j = null; try { j = text ? JSON.parse(text) : null; } catch (_) {}
    if (!r.ok) { const e = new Error((j && (j.msg || j.message || j.error_description || j.error_code || j.error)) || "http " + r.status); e.status = r.status; e.body = j; throw e; }
    return j;
  }
  const authKey = (e, fallback) => {
    const m = String((e && e.message) || "") + " " + String(e?.body?.error_code || "") + " " + String(e?.body?.code || "");
    if (e?.key === "net") return "net";
    if (e?.status === 429 || /rate|over_email_send_rate/i.test(m)) return "rate";
    if (/email_not_confirmed|not confirmed/i.test(m)) return "notConfirmed";
    if (/invalid_credentials|invalid login/i.test(m)) return "badLogin";
    if (/weak_password|at least|password should/i.test(m)) return "weakPw";
    if (/already (registered|exists)|user_already_exists/i.test(m)) return "exists";
    if (/email_address_invalid|invalid.*email|validate email/i.test(m)) return "badEmail";
    return fallback;
  };
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (_) { return null; } };
  const save = s => { try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); } catch (_) {} };
  const keep = j => { const s = { a: j.access_token, r: j.refresh_token, e: Date.now() + (Number(j.expires_in) || 3600) * 1000, email: j.user?.email || "" }; save(s); return s; };
  async function session() {
    let s = load(); if (!s?.a) return null;
    if (Date.now() > s.e - 60000) {
      try { s = keep(await call("/auth/v1/token?grant_type=refresh_token", { body: { refresh_token: s.r } })); }
      catch (e) { if (e.key !== "net") save(null); return e.key === "net" ? s : null; }
    }
    return s;
  }
  const back = () => location.origin + "/account/";

  function money(c) { return new Intl.NumberFormat(lang() === "es" ? "es-US" : "en-US", { style: "currency", currency: "USD" }).format(Number(c || 0) / 100); }
  function day(iso) { try { return new Intl.DateTimeFormat(lang() === "es" ? "es-US" : "en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" }).format(new Date(iso)); } catch (_) { return ""; } }
  function payHref(raw) { try { const u = new URL(String(raw || "").trim()); return u.protocol === "https:" && !u.username && !u.password && u.hostname.includes(".") ? u.href : ""; } catch (_) { return ""; } }
  const note = (k, cls = "hh-r1-home-note", role) => el("p", { class: cls, role }, t(k));
  const action = (label, onclick, primary, extra = {}) => el("button", { type: "button", class: "hh-r1-home-action" + (primary ? " is-primary" : ""), onclick, disabled: busy, ...extra }, t(label));
  const flashNode = () => flash ? el("p", { class: flashKind === "ok" ? "hh-acct-ok" : flashKind === "error" ? "hh-r1-home-error" : "hh-r1-home-note", role: flashKind === "error" ? "alert" : "status" }, t(flash)) : null;
  const setFlash = (k, kind = "note") => { flash = k; flashKind = kind; };

  function pwField(id, labelKey, autocomplete) {
    const input = el("input", { type: "password", id, name: id, autocomplete, minlength: 8, maxlength: 72, required: true });
    const show = el("input", { type: "checkbox", onchange: () => { input.type = show.checked ? "text" : "password"; } });
    return [el("label", { for: id }, t(labelKey)), input, el("label", { class: "hh-acct-show" }, show, t("show"))];
  }
  function form(kind) {
    const fields = [];
    if (kind !== "newpw") fields.push(el("label", { for: "hh-email" }, t("email")), el("input", { type: "email", id: "hh-email", name: "email", autocomplete: "email", required: true, maxlength: 120, inputmode: "email" }));
    if (kind === "login") fields.push(...pwField("hh-pw", "password", "current-password"));
    if (kind === "signup" || kind === "newpw") fields.push(...pwField("hh-pw", kind === "newpw" ? "newPassword" : "password", "new-password"), note("pwRule", "hh-acct-meta"));
    const submit = el("button", { type: "submit", class: "hh-r1-home-action is-primary", disabled: busy }, t(busy ? "working" : kind === "login" ? "login" : kind === "signup" ? "signup" : kind === "forgot" ? "sendReset" : "savePw"));
    return el("form", { novalidate: true, onsubmit: ev => { ev.preventDefault(); submitForm(kind, ev.target); } }, fields, flashNode(), submit);
  }
  async function submitForm(kind, f) {
    if (busy) return;
    const email = (f.querySelector("#hh-email")?.value || "").trim(), pw = f.querySelector("#hh-pw")?.value || "";
    if (kind !== "newpw" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setFlash("badEmail", "error"); return paint(); }
    if ((kind === "signup" || kind === "newpw") && pw.length < 8) { setFlash("weakPw", "error"); return paint(); }
    if (kind === "login" && !pw) { setFlash("badLogin", "error"); return paint(); }
    busy = true; paint();
    try {
      if (kind === "login") { keep(await call("/auth/v1/token?grant_type=password", { body: { email, password: pw } })); setFlash(null); view = "home"; }
      else if (kind === "signup") {
        const j = await call("/auth/v1/signup?redirect_to=" + encodeURIComponent(back()), { body: { email, password: pw, data: { hh_role: "homeowner" } } });
        if (j?.access_token) { keep(j); view = "home"; setFlash(null); } else { view = "login"; setFlash("checkEmail", "ok"); }
      } else if (kind === "forgot") {
        await call("/auth/v1/recover?redirect_to=" + encodeURIComponent(back()), { body: { email } });
        view = "login"; setFlash("resetSent", "ok");
      } else if (kind === "newpw") {
        const s = await session(); if (!s) { view = "forgot"; setFlash("linkBad", "error"); }
        else { await call("/auth/v1/user", { method: "PUT", token: s.a, body: { password: pw } }); view = "home"; setFlash("pwSaved", "ok"); }
      }
    } catch (e) {
      // Never reveal whether an email has an account on the reset form.
      if (kind === "forgot" && e.key !== "net" && e.status !== 429) { view = "login"; setFlash("resetSent", "ok"); }
      else setFlash(authKey(e, kind === "login" ? "badLogin" : "net"), "error");
    } finally { busy = false; }
    if (view === "home") return showHome(); paint();
  }
  async function logout() {
    const s = load(); save(null); requests = null; view = "login"; setFlash(null); paint();
    if (s?.a) { try { await call("/auth/v1/logout", { token: s.a }); } catch (_) {} }
  }

  function docCard(doc, kind, req) {
    const head = el("header", { class: "hh-r1-home-card-header" }, el("h3", {}, t(kind)), el("span", { class: "hh-r1-home-state" }, t(doc.status)));
    const fmtQty = new Intl.NumberFormat(lang() === "es" ? "es-US" : "en-US", { maximumFractionDigits: 6 });
    const lines = el("ul", { class: "hh-r1-home-lines" }, (doc.lines || []).map(l => el("li", {},
      el("span", {}, String(l.description || ""), el("small", {}, t("qtyPrice", { qty: fmtQty.format(Number(l.qty)), price: money(l.unitCents) }))),
      el("strong", {}, money(l.lineCents)))));
    const total = el("p", { class: "hh-r1-home-total" }, el("span", {}, t(kind + "Total")), el("strong", {}, money(doc.totalCents)));
    const card = el("article", { class: "hh-r1-home-card" }, head, lines, total);
    if (kind === "estimate" && doc.status === "sent" && req.status === "claimed") {
      card.append(el("div", { class: "hh-r1-home-actions" },
        action("approve", () => decide(req.id, doc.id, "approved"), true, { "data-decision": "approved" }),
        action("decline", () => decide(req.id, doc.id, "declined"), false, { "data-decision": "declined" })));
    }
    if (kind === "invoice" && doc.status === "unpaid") {
      const href = payHref(doc.paymentLink);
      if (href) card.append(el("div", { class: "hh-r1-home-actions" }, el("a", { class: "hh-r1-home-action is-primary", href, target: "_blank", rel: "noopener noreferrer", referrerpolicy: "no-referrer" }, t("pay"))), note("paymentNote"));
      else card.append(note("paymentMissing"));
    }
    return card;
  }
  function requestCard(r) {
    const st = r.status === "claimed" ? "claimed" : r.status === "completed" ? "completed" : r.status === "closed" ? "closed" : "waiting";
    const title = r.title || (window.HH_I18N?.t ? window.HH_I18N.t(r.category || "") : r.category) || "";
    const f = r.finance || {};
    const sec = el("section", { class: "hh-r1-home-card hh-acct-req" },
      el("h2", {}, title), el("p", { class: "hh-acct-meta" }, [r.townOrZip, t("posted", { date: day(r.createdAt) })].filter(Boolean).join(" · ")),
      el("p", { class: "hh-acct-badge" }, t(st)));
    if (f.enabled && (st === "claimed" || st === "completed")) {
      if (f.estimate) sec.append(docCard(f.estimate, "estimate", r)); else sec.append(note("noEstimate"));
      if (f.invoice) sec.append(docCard(f.invoice, "invoice", r));
    }
    return sec;
  }
  async function decide(requestId, estimateId, decision) {
    if (busy) return;
    busy = true; decisionError = ""; paint();
    try {
      const s = await session(); if (!s) throw Object.assign(new Error("auth"), { status: 401 });
      await call("/rest/v1/rpc/hh_r1_home_decide", { token: s.a, body: { p_request_id: requestId, p_estimate_id: estimateId, p_decision: decision } });
    } catch (e) { if (e.status === 401) { save(null); view = "login"; busy = false; return paint(); } decisionError = "decisionError"; }
    busy = false; await showHome(true);
    const target = root.querySelector(decisionError ? '[role="alert"]' : "h1"); if (target) { target.tabIndex = -1; target.focus(); }
  }
  async function showHome(quiet) {
    view = "home";
    if (!quiet) { requests = null; paint(); }
    const s = await session();
    if (!s) { view = "login"; return paint(); }
    try { requests = await call("/rest/v1/rpc/hh_r1_home_requests", { token: s.a, body: {} }); if (!Array.isArray(requests)) requests = []; }
    catch (e) {
      const m = String(e.message || "");
      if (e.status === 401) { save(null); view = "login"; return paint(); }
      requests = /r1_crew_login/.test(m) ? "crew" : /r1_verify_email/.test(m) ? "verify" : /r1_not_allowed/.test(m) || e.status === 404 ? "off" : "net";
    }
    paint();
  }

  function paint() {
    const kids = [el("h1", {}, t(view === "newpw" ? "resetTitle" : "title"))];
    if (view === "off") kids.push(note("off"), el("p", { class: "hh-r1-home-account" }, el("a", { href: "/post-a-job/" }, t("post"))));
    else if (view === "home") {
      const s = load();
      kids.push(el("p", { class: "hh-acct-who" }, t("signedAs", { email: s?.email || "" })), flashNode());
      if (requests === null) kids.push(note("loading", "hh-r1-home-note", "status"));
      else if (typeof requests === "string") kids.push(note(requests, requests === "net" ? "hh-r1-home-error" : "hh-r1-home-note", requests === "net" ? "alert" : null));
      else {
        kids.push(el("h2", { class: "hh-r1-home-title" }, t("requests")));
        if (decisionError) kids.push(note(decisionError, "hh-r1-home-error", "alert"));
        kids.push(...(requests.length ? requests.map(requestCard) : [note("none"), el("p", { class: "hh-r1-home-account" }, el("a", { href: "/post-a-job/" }, t("post")))]));
      }
      kids.push(el("div", { class: "hh-r1-home-actions" }, action("refresh", () => showHome()), action("logout", logout)));
    } else if (view === "newpw") kids.push(form("newpw"));
    else {
      kids.push(el("p", { class: "lead" }, t("intro")));
      if (view !== "forgot") kids.push(el("div", { class: "hh-acct-tabs", role: "group" },
        action("login", () => { view = "login"; setFlash(null); paint(); }, false, { "aria-pressed": String(view === "login") }),
        action("signup", () => { view = "signup"; setFlash(null); paint(); }, false, { "aria-pressed": String(view === "signup") })));
      kids.push(form(view));
      kids.push(view === "forgot" ? el("button", { type: "button", class: "hh-acct-link", onclick: () => { view = "login"; setFlash(null); paint(); } }, t("backLogin"))
        : view === "login" ? el("button", { type: "button", class: "hh-acct-link", onclick: () => { view = "forgot"; setFlash(null); paint(); } }, t("forgot")) : null);
    }
    const active = document.activeElement?.id;
    root.replaceChildren(...kids.filter(Boolean));
    if (active && document.getElementById(active)) document.getElementById(active).focus();
  }

  async function start() {
    try { cfg = await readConfig(); } catch (_) { view = "off"; return paint(); }
    let on = false;
    try { on = (await call("/rest/v1/rpc/hh_r1_home_enabled", { body: {} })) === true; } catch (_) { on = false; }
    if (!on) { view = "off"; return paint(); }
    // Links from Supabase Auth emails land here with tokens in the URL fragment.
    const h = new URLSearchParams(location.hash.replace(/^#/, ""));
    if (h.get("error") || h.get("error_code")) { view = "forgot"; setFlash("linkBad", "error"); history.replaceState(null, "", location.pathname); return paint(); }
    if (h.get("access_token")) {
      const type = h.get("type");
      const s = { a: h.get("access_token"), r: h.get("refresh_token"), e: Date.now() + (Number(h.get("expires_in")) || 3600) * 1000, email: "" };
      history.replaceState(null, "", location.pathname);
      try { const u = await call("/auth/v1/user", { method: "GET", token: s.a }); s.email = u?.email || ""; save(s); }
      catch (_) { view = "forgot"; setFlash("linkBad", "error"); return paint(); }
      if (type === "recovery") { view = "newpw"; return paint(); }
      setFlash("confirmed", "ok"); return showHome();
    }
    if (load()?.a) return showHome();
    view = "login"; paint();
  }
  document.addEventListener("hh:langchange", () => paint());
  start();
})();
