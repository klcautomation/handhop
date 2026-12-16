/* HandHop in-app checkout (crew app #/plan and the on-site page /checkout/contractor/).
   The card form is Stripe Embedded Checkout mounted inside our own page with Stripe.js, so the crew never leaves
   handhop.klcautomation.net. The hh-checkout edge function makes the session for the signed-in crew's workspace
   (client_reference_id + metadata.workspace_id), so every payment lands on the right workspace.
   No keys live here: the publishable key comes back from the edge function. All text goes in with textContent. */
(function (root) {
  "use strict";
  const STRIPE_JS = "https://js.stripe.com/v3/";
  const ES = {
    "Your HandHop plan": "Su plan de HandHop",
    "Pay securely right here. You stay on HandHop the whole time.": "Pague de forma segura aquí mismo. Se queda en HandHop todo el tiempo.",
    "Contractor Plan": "Plan para contratistas",
    "Founding crew rate": "Tarifa de cuadrilla fundadora",
    "{n} a month": "{n} al mes",
    "Zero lead fees. You never pay per lead.": "Cero cargos por prospecto. Nunca paga por cada prospecto.",
    "One local crew claims each job. Nobody else gets the homeowner's number.": "Una sola cuadrilla local toma cada trabajo. Nadie más recibe el número del dueño de la casa.",
    "Homeowners post for free.": "Los dueños de casa publican gratis.",
    "Cancel anytime.": "Cancele cuando quiera.",
    "Continue to the secure card form": "Continuar al formulario seguro de tarjeta",
    "Loading the secure card form...": "Cargando el formulario seguro de tarjeta...",
    "Loading your plan...": "Cargando su plan...",
    "Your card is saved today. Your first charge is on {date}, when your free trial ends.": "Su tarjeta queda guardada hoy. El primer cobro es el {date}, cuando termina su prueba gratis.",
    "Your card is handled by Stripe, our payment processor. HandHop never sees or stores your card number.": "Su tarjeta la procesa Stripe, nuestro procesador de pagos. HandHop nunca ve ni guarda el número de su tarjeta.",
    "By paying you agree to our Terms of Service and Privacy Policy, and confirm you are an independent business solely responsible for your own licenses, permits, and insurance.": "Al pagar acepta nuestros Términos de servicio y nuestra Política de privacidad, y confirma que es un negocio independiente y el único responsable de sus propias licencias, permisos y seguros.",
    "Terms of Service": "Términos de servicio", "Privacy Policy": "Política de privacidad",
    "Payment received. Turning on your plan...": "Pago recibido. Activando su plan...",
    "Your plan is active.": "Su plan está activo.",
    "Active": "Activo",
    "Your card is saved and your plan is on.": "Su tarjeta está guardada y su plan está activo.",
    "Thanks for riding with HandHop. Jobs near you are waiting.": "Gracias por trabajar con HandHop. Hay trabajos cerca de usted esperando.",
    "Still confirming with the bank. This can take a minute.": "Todavía estamos confirmando con el banco. Puede tardar un minuto.",
    "Check again": "Revisar de nuevo",
    "Go to today": "Ir a hoy",
    "Open the crew app": "Abrir la app de cuadrilla",
    "Only the crew owner or an admin can set up the plan. Ask them to open this screen.": "Solo el dueño de la cuadrilla o un administrador puede activar el plan. Pídale a uno de ellos que abra esta pantalla.",
    "Your crew has no subscription fee.": "Su cuadrilla no paga suscripción.",
    "Your crew already has a plan on file.": "Su cuadrilla ya tiene un plan registrado.",
    "The card form could not load. Check your signal and try again.": "No se pudo cargar el formulario de tarjeta. Revise su señal e inténtelo de nuevo.",
    "Payments are not switched on yet. Try again soon.": "Los pagos todavía no están activados. Inténtelo de nuevo pronto.",
    "Please sign in again.": "Inicie sesión de nuevo.",
    "Something went wrong. Try again.": "Algo salió mal. Inténtelo de nuevo.",
    "Try again": "Intentar de nuevo",
    "Paying for": "Pago para",
    "Sign in to pay": "Inicie sesión para pagar",
    "Sign in to the crew app, then pick your plan here. No card is needed to sign up.": "Inicie sesión en la app de cuadrilla y luego elija su plan aquí. No se necesita tarjeta para registrarse.",
    "Create your login": "Crear su cuenta",
    "Choose your HandHop plan": "Elija su plan de HandHop",
    "Secure checkout": "Pago seguro",
    "Skip for now and open the crew app": "Omitir por ahora y abrir la app de cuadrilla",
  };
  function lang() { try { return (root.HH_I18N && root.HH_I18N.getLang && root.HH_I18N.getLang()) || localStorage.getItem("hh_lang") || "en"; } catch (e) { return "en"; } }
  function L(s, vars) {
    let out = lang() === "es" && ES[s] ? ES[s] : s;
    if (vars) Object.keys(vars).forEach((k) => { out = out.split("{" + k + "}").join(vars[k]); });
    return out;
  }
  function el(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v == null || v === false) return;
      if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
      else if (k === "class") e.className = v;
      else e.setAttribute(k, v === true ? "" : String(v));
    });
    kids.flat(Infinity).forEach((k) => { if (k != null && k !== false) e.appendChild(typeof k === "string" ? document.createTextNode(k) : k); });
    return e;
  }
  function fmtDate(iso) {
    try { return new Date(iso).toLocaleDateString(lang() === "es" ? "es-MX" : "en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/Kentucky/Louisville" }); }
    catch (e) { return String(iso).slice(0, 10); }
  }
  const money = (cents) => "$" + Math.round(cents / 100);

  let stripeLoad = null, active = null;
  function loadStripe() {
    if (root.Stripe) return Promise.resolve(root.Stripe);
    if (stripeLoad) return stripeLoad;
    stripeLoad = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = STRIPE_JS; s.async = true;
      s.onload = () => root.Stripe ? resolve(root.Stripe) : reject(new Error("stripe_missing"));
      s.onerror = () => { stripeLoad = null; reject(new Error("stripe_load")); };
      document.head.appendChild(s);
    });
    return stripeLoad;
  }
  function destroyActive() { if (active) { try { active.destroy(); } catch (e) {} active = null; } }

  // opts: { apiBase, anonKey, accessToken: async () => string, workspaceId, workspaceName?, returnTo: "app"|"site",
  //         sessionId? (coming back from a redirect), onHome: () => void, homeLabel }
  function mount(container, opts) {
    destroyActive();
    const box = el("div", { class: "hh-checkout", id: "hh-checkout" });
    const put = (...kids) => box.replaceChildren(...kids.flat(Infinity).filter((k) => k != null && k !== false));
    container.replaceChildren(box);
    async function call(body) {
      const token = await opts.accessToken();
      let r;
      try {
        r = await fetch(opts.apiBase.replace(/\/$/, "") + "/functions/v1/hh-checkout", { method: "POST",
          headers: { apikey: opts.anonKey, Authorization: "Bearer " + token, "Content-Type": "application/json" },
          body: JSON.stringify(Object.assign({ workspaceId: opts.workspaceId }, body)) });
      } catch (e) { const x = new Error("network"); x.code = "network"; throw x; }
      let j = null; try { j = await r.json(); } catch (e) {}
      if (!r.ok || !j || !j.ok) { const x = new Error((j && j.error) || "server"); x.code = (j && j.error) || (r.status === 401 ? "unauthenticated" : "server"); x.status = r.status; throw x; }
      return j;
    }
    function errText(e) {
      const c = e && e.code;
      if (c === "unauthenticated") return L("Please sign in again.");
      if (c === "forbidden") return L("Only the crew owner or an admin can set up the plan. Ask them to open this screen.");
      if (c === "exempt") return L("Your crew has no subscription fee.");
      if (c === "already_subscribed") return L("Your crew already has a plan on file.");
      if (c === "not_configured" || (e && e.status === 404)) return L("Payments are not switched on yet. Try again soon.");
      if (c === "stripe_load" || c === "network") return L("The card form could not load. Check your signal and try again.");
      return L("Something went wrong. Try again.");
    }
    const homeBtn = (quiet) => el("button", { class: quiet ? "block btn btn-quiet" : "primary block btn btn-primary", type: "button", id: "checkout-home", onclick: () => opts.onHome && opts.onHome() }, opts.homeLabel || L("Go to today"));
    const title = () => opts.showTitle === false ? null : el("h1", { id: "checkout-title" }, L("Your HandHop plan"));
    const showErr = (e) => put(title(), el("p", { class: "err", id: "checkout-error", role: "alert" }, errText(e)),
      e && (e.code === "network" || e.code === "server" || e.code === "stripe_load" || e.code === "stripe_error") ? el("button", { class: "block btn btn-quiet", type: "button", id: "checkout-retry", onclick: () => mount(container, opts) }, L("Try again")) : null,
      homeBtn());

    function activeView(billing) {
      const trial = billing && billing.status === "trialing";
      put(
        el(opts.showTitle === false ? "h2" : "h1", { id: "checkout-done-title" }, L("Your plan is active.")),
        el("p", { class: "pill founder", id: "checkout-active" }, trial ? L("Your card is saved and your plan is on.") : L("Active")),
        trial && billing.trialEndsAt ? el("p", { class: "muted" }, L("Your card is saved today. Your first charge is on {date}, when your free trial ends.", { date: fmtDate(billing.trialEndsAt) })) : null,
        el("p", {}, L("Thanks for riding with HandHop. Jobs near you are waiting.")),
        homeBtn());
    }
    async function poll(sessionId) {
      destroyActive();
      const msg = el("p", { id: "checkout-waiting", role: "status" }, L("Payment received. Turning on your plan..."));
      put(title(), msg, el("div", { class: "spinner", "aria-hidden": "true" }));
      const started = Date.now();
      for (;;) {
        try {
          const j = await call({ action: "status", sessionId });
          const b = j.billing || {};
          if (j.sessionStatus === "complete" && b.accessAllowed && b.hasSubscription) { activeView(b); if (opts.onActive) opts.onActive(b); return; }
          if (j.sessionStatus === "open" && Date.now() - started > 4000) { return start(); } // came back without finishing: show the form again
        } catch (e) { if (e.code === "unauthenticated" || e.code === "forbidden") return showErr(e); }
        if (Date.now() - started > 30000) {
          put(title(), el("p", { id: "checkout-slow", role: "status" }, L("Still confirming with the bank. This can take a minute.")),
            el("button", { class: "primary block btn btn-primary", type: "button", id: "checkout-check-again", onclick: () => poll(sessionId) }, L("Check again")), homeBtn(true));
          return;
        }
        await new Promise((r) => setTimeout(r, 2000));
      }
    }
    async function pay(planId, startBtn, form) {
      startBtn.disabled = true; startBtn.textContent = L("Loading the secure card form...");
      try {
        const [Stripe, opt] = await Promise.all([loadStripe().catch((e) => { const x = new Error("stripe_load"); x.code = "stripe_load"; throw x; }), Promise.resolve(state.options)]);
        if (!opt.publishableKey) { const x = new Error("not_configured"); x.code = "not_configured"; throw x; }
        const made = await call({ action: "create", plan: planId, lang: lang() === "es" ? "es" : "en", returnTo: opts.returnTo || "app" });
        const stripe = Stripe(opt.publishableKey);
        destroyActive();
        active = await stripe.initEmbeddedCheckout({ fetchClientSecret: () => Promise.resolve(made.clientSecret), onComplete: () => poll(made.sessionId) });
        startBtn.remove(); // the [hidden] attribute loses to .primary.block display rules, so take it out
        form.hidden = false;
        if (made.trialEnd) form.before(el("p", { class: "muted", id: "checkout-trial-note" }, L("Your card is saved today. Your first charge is on {date}, when your free trial ends.", { date: fmtDate(made.trialEnd * 1000) })));
        active.mount(form);
      } catch (e) { showErr(e); }
    }
    const state = { options: null };
    async function start() {
      put(title(), el("p", { class: "muted", id: "checkout-loading", role: "status" }, L("Loading your plan...")));
      try { state.options = await call({ action: "options" }); } catch (e) { return showErr(e); }
      const o = state.options, b = o.billing || {};
      if (b.exempt) return put(title(), el("p", { class: "pill founder", id: "checkout-exempt" }, L("Your crew has no subscription fee.")), homeBtn());
      if (b.hasSubscription && b.accessAllowed) return activeView(b);
      if (!o.plans || !o.plans.length || !o.publishableKey) return showErr({ code: "not_configured" });
      let pick = o.plans[0].id;
      const form = el("div", { id: "checkout-form", class: "hh-checkout-form", hidden: true });
      const startBtn = el("button", { class: "primary block btn btn-primary", type: "button", id: "checkout-start", onclick: () => pay(pick, startBtn, form) }, L("Continue to the secure card form"));
      const cards = o.plans.map((p, i) => {
        const radio = el("input", { type: "radio", name: "hh-plan", value: p.id, id: "plan-" + p.id, checked: i === 0, onchange: () => { pick = p.id; } });
        return el("label", { class: "hh-plan-card", for: "plan-" + p.id, "data-plan": p.id }, radio,
          el("span", { class: "hh-plan-name" }, p.id === "founding" ? L("Founding crew rate") : L("Contractor Plan")),
          el("strong", { class: "hh-plan-price" }, L("{n} a month", { n: money(p.amountCents) })));
      });
      put(
        title(),
        opts.workspaceName ? el("p", { class: "muted", id: "checkout-ws" }, L("Paying for") + ": " + opts.workspaceName) : null,
        el("p", { class: "lead" }, L("Pay securely right here. You stay on HandHop the whole time.")),
        el("div", { class: "hh-plan-list", role: "radiogroup", "aria-label": L("Your HandHop plan") }, cards),
        el("ul", { class: "hh-plan-points" },
          el("li", {}, L("Zero lead fees. You never pay per lead.")),
          el("li", {}, L("One local crew claims each job. Nobody else gets the homeowner's number.")),
          el("li", {}, L("Homeowners post for free.")),
          el("li", {}, L("Cancel anytime."))),
        startBtn,
        form,
        el("p", { class: "small muted", id: "checkout-terms" },
          L("By paying you agree to our Terms of Service and Privacy Policy, and confirm you are an independent business solely responsible for your own licenses, permits, and insurance.") + " ",
          el("a", { href: "/terms/" }, L("Terms of Service")), " · ", el("a", { href: "/privacy/" }, L("Privacy Policy"))),
        el("p", { class: "small muted", id: "checkout-processor" }, L("Your card is handled by Stripe, our payment processor. HandHop never sees or stores your card number.")));
    }
    if (opts.sessionId && /^cs_(test|live)_[A-Za-z0-9]{10,200}$/.test(opts.sessionId)) poll(opts.sessionId); else start();
    return { destroy: destroyActive };
  }

  // Crew app screen: #/plan and #/plan/done/<session id>
  async function viewApp(sub, arg) {
    const A = root.HHAppAPI; if (!A) return;
    const ws = A.ws(), cfg = root.HH_CONFIG || {};
    const holder = A.h("div", { id: "checkout-holder" });
    A.show(A.back(), holder);
    mount(holder, {
      apiBase: A.server.url || cfg.supabaseUrl, anonKey: A.server.key || cfg.supabaseAnonKey,
      accessToken: async () => { const s = await A.server._session(A.client.token); return s.a; },
      workspaceId: A.wsId(), workspaceName: ws && ws.name, returnTo: "app",
      sessionId: sub === "done" ? arg : null,
      // switchWs re-reads the workspace from the server, so the paywall clears as soon as the plan is on.
      onHome: () => A.switchWs(A.wsId()), homeLabel: L("Go to today"),
    });
  }

  root.HHCheckout = { mount, viewApp, L, loadStripe };
})(typeof window !== "undefined" ? window : this);
