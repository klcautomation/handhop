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
    "Plan and billing": "Plan y pagos",
    "Loading your billing...": "Cargando sus pagos...",
    "Plan status": "Estado del plan",
    "Trial ends": "La prueba termina",
    "Next charge": "Próximo cobro",
    "Plan price": "Precio del plan",
    "Card on file": "Tarjeta registrada",
    "{brand} ending in {last4}": "{brand} terminada en {last4}",
    "No card on file yet.": "Todavía no hay una tarjeta registrada.",
    "Free trial": "Prueba gratis",
    "Past due": "Pago pendiente",
    "Canceled": "Cancelado",
    "Unpaid": "Sin pagar",
    "Paused": "En pausa",
    "No plan yet": "Todavía sin plan",
    "Update card": "Cambiar tarjeta",
    "Cancel plan": "Cancelar plan",
    "Resume plan": "Reanudar plan",
    "Keep my plan": "Mantener mi plan",
    "Yes, cancel at the end of the period": "Sí, cancelar al final del periodo",
    "Your plan will stay on until {date}. After that it will not renew.": "Su plan seguirá activo hasta el {date}. Después de esa fecha no se renovará.",
    "Your plan will stay on until the end of the current period. After that it will not renew.": "Su plan seguirá activo hasta el final del periodo actual. Después de esa fecha no se renovará.",
    "Your plan is set to end on {date}.": "Su plan está programado para terminar el {date}.",
    "Your plan is set to end at the end of the current period.": "Su plan está programado para terminar al final del periodo actual.",
    "Your plan is canceled and will not renew.": "Su plan está cancelado y no se renovará.",
    "Your plan will keep renewing.": "Su plan seguirá renovándose.",
    "Your card was updated.": "Su tarjeta fue actualizada.",
    "The card was not saved. Try again.": "La tarjeta no se guardó. Inténtelo de nuevo.",
    "Enter your new card below. It replaces the card on file for future charges.": "Escriba su nueva tarjeta abajo. Reemplaza la tarjeta registrada para los próximos cobros.",
    "Go back": "Volver",
    "Choose a plan": "Elegir un plan",
    "Your crew has no subscription on file.": "Su cuadrilla no tiene una suscripción registrada.",
    "Only the crew owner or an admin can manage billing. Ask them to open this screen.": "Solo el dueño de la cuadrilla o un administrador puede manejar los pagos. Pídale a uno de ellos que abra esta pantalla.",
    "Billing is handled inside HandHop. You never leave this page to change your card or cancel.": "Los pagos se manejan dentro de HandHop. No sale de esta página para cambiar su tarjeta o cancelar.",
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


  // Crew app billing screen: #/billing and #/billing/card/<setup session id> (coming back from a card update redirect).
  // Everything stays inside the app: the card form is Stripe Embedded Checkout in setup mode, and cancel/resume go
  // through hh-checkout (cancel_at_period_end), never the Stripe Customer Portal.
  async function viewBilling(sub, arg) {
    const A = root.HHAppAPI; if (!A) return;
    const ws = A.ws(), cfg = root.HH_CONFIG || {};
    const holder = A.h("div", { id: "checkout-holder" });
    A.show(A.back(), holder);
    const opts = {
      apiBase: A.server.url || cfg.supabaseUrl, anonKey: A.server.key || cfg.supabaseAnonKey,
      accessToken: async () => { const x = await A.server._session(A.client.token); return x.a; },
      workspaceId: A.wsId(), workspaceName: ws && ws.name,
    };
    mountBilling(holder, opts, sub === "card" && arg ? arg : null);
  }

  const STATUS_LABEL = { active: "Active", trialing: "Free trial", past_due: "Past due", canceled: "Canceled", unpaid: "Unpaid", paused: "Paused", incomplete: "No plan yet", incomplete_expired: "Canceled" };

  function mountBilling(container, opts, cardSessionId) {
    destroyActive();
    const box = el("div", { class: "hh-checkout hh-billing", id: "hh-billing" });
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
      if (c === "forbidden") return L("Only the crew owner or an admin can manage billing. Ask them to open this screen.");
      if (c === "not_configured" || (e && e.status === 404)) return L("Payments are not switched on yet. Try again soon.");
      if (c === "stripe_load" || c === "network") return L("The card form could not load. Check your signal and try again.");
      return L("Something went wrong. Try again.");
    }
    const title = () => el("h1", { id: "billing-title" }, L("Plan and billing"));
    const showErr = (e) => put(title(), el("p", { class: "err", id: "billing-error", role: "alert" }, errText(e)),
      el("button", { class: "block btn btn-quiet", type: "button", id: "billing-retry", onclick: () => mountBilling(container, opts, null) }, L("Try again")));
    const row = (label, value, id) => value ? el("div", { class: "hh-billing-row", id }, el("span", { class: "muted" }, label), el("strong", {}, value)) : null;
    let note = null, publishableKey = null;

    function render(b) {
      destroyActive();
      const st = b.subscriptionStatus || b.status || "";
      if (b.exempt) {
        return put(title(), el("p", { class: "pill founder", id: "billing-exempt" }, L("Your crew has no subscription fee.")),
          opts.workspaceName ? el("p", { class: "muted" }, opts.workspaceName) : null);
      }
      const statusText = L(STATUS_LABEL[st] || "No plan yet");
      const trialing = st === "trialing";
      const card = b.card ? (b.card.last4 ? L("{brand} ending in {last4}", { brand: b.card.brand.charAt(0).toUpperCase() + b.card.brand.slice(1), last4: b.card.last4 }) : b.card.brand) : L("No card on file yet.");
      const kids = [
        title(),
        opts.workspaceName ? el("p", { class: "muted", id: "billing-ws" }, opts.workspaceName) : null,
        note && !(b.canManage && b.cancelAtPeriodEnd && note === cancelNote(b)) ? el("p", { class: "hh-billing-note", id: "billing-note", role: "status" }, note) : null,
        el("div", { class: "hh-billing-card" },
          row(L("Plan status"), statusText, "billing-status"),
          trialing && b.trialEndsAt ? row(L("Trial ends"), fmtDate(b.trialEndsAt), "billing-trial-end") : null,
          b.canManage && b.nextChargeAt ? row(L("Next charge"), fmtDate(b.nextChargeAt), "billing-next-charge") : null,
          b.canManage && b.amountCents ? row(L("Plan price"), L("{n} a month", { n: money(b.amountCents) }), "billing-price") : null,
          b.canManage ? row(L("Card on file"), card, "billing-card") : null),
      ];
      if (b.canManage) {
        if (b.cancelAtPeriodEnd) {
          kids.push(el("p", { id: "billing-cancel-pending" }, b.endsAt ? L("Your plan is set to end on {date}.", { date: fmtDate(b.endsAt) }) : L("Your plan is set to end at the end of the current period.")));
          kids.push(el("button", { class: "primary block btn btn-primary", type: "button", id: "billing-resume", onclick: (e) => act("resume", e.currentTarget) }, L("Resume plan")));
        } else {
          kids.push(el("button", { class: "block btn", type: "button", id: "billing-update-card", onclick: () => updateCard() }, L("Update card")));
          kids.push(el("button", { class: "block btn btn-quiet", type: "button", id: "billing-cancel", onclick: () => confirmCancel(b) }, L("Cancel plan")));
        }
        kids.push(el("p", { class: "small muted" }, L("Billing is handled inside HandHop. You never leave this page to change your card or cancel.")));
      } else {
        kids.push(el("p", { id: "billing-no-sub" }, st === "canceled" ? L("Your plan is canceled and will not renew.") : L("Your crew has no subscription on file.")));
        kids.push(el("a", { class: "primary block btn btn-primary", id: "billing-choose-plan", href: "#/plan" }, L("Choose a plan")));
      }
      put(kids);
    }
    async function act(action, btn) {
      if (btn) btn.disabled = true;
      try { const j = await call({ action }); note = action === "cancel" ? (j.billing && j.billing.endsAt ? L("Your plan is set to end on {date}.", { date: fmtDate(j.billing.endsAt) }) : L("Your plan is set to end at the end of the current period.")) : L("Your plan will keep renewing."); render(j.billing || {}); }
      catch (e) { showErr(e); }
    }
    const cancelNote = (b) => b.endsAt ? L("Your plan is set to end on {date}.", { date: fmtDate(b.endsAt) }) : L("Your plan is set to end at the end of the current period.");
    function confirmCancel(b) {
      const end = b.nextChargeAt || b.endsAt;
      put(title(), el("p", { id: "billing-cancel-confirm" }, end ? L("Your plan will stay on until {date}. After that it will not renew.", { date: fmtDate(end) }) : L("Your plan will stay on until the end of the current period. After that it will not renew.")),
        el("button", { class: "block btn", type: "button", id: "billing-cancel-yes", onclick: (e) => act("cancel", e.currentTarget) }, L("Yes, cancel at the end of the period")),
        el("button", { class: "block btn btn-quiet", type: "button", id: "billing-cancel-keep", onclick: () => { note = null; render(b); } }, L("Keep my plan")));
    }
    async function updateCard() {
      note = null;
      try {
        if (!publishableKey) { const x = new Error("not_configured"); x.code = "not_configured"; throw x; }
        const Stripe = await loadStripe().catch(() => { const x = new Error("stripe_load"); x.code = "stripe_load"; throw x; });
        const made = await call({ action: "update_card", lang: lang() === "es" ? "es" : "en" });
        const stripe = Stripe(publishableKey);
        destroyActive();
        const form = el("div", { id: "billing-card-form", class: "hh-checkout-form" });
        put(title(), el("p", { class: "muted" }, L("Enter your new card below. It replaces the card on file for future charges.")), form,
          el("button", { class: "block btn btn-quiet", type: "button", id: "billing-card-back", onclick: () => load() }, L("Go back")));
        active = await stripe.initEmbeddedCheckout({ fetchClientSecret: () => Promise.resolve(made.clientSecret), onComplete: () => cardDone(made.sessionId) });
        active.mount(form);
      } catch (e) { showErr(e); }
    }
    async function cardDone(sessionId) {
      destroyActive();
      put(title(), el("div", { class: "spinner", "aria-hidden": "true" }));
      try {
        const j = await call({ action: "card_done", sessionId });
        note = j.cardUpdated ? L("Your card was updated.") : L("The card was not saved. Try again.");
        render(j.billing || {});
      } catch (e) { showErr(e); }
    }
    async function load() {
      note = null;
      put(title(), el("p", { class: "muted", id: "billing-loading", role: "status" }, L("Loading your billing...")));
      try {
        const [m, o] = await Promise.all([call({ action: "manage" }), call({ action: "options" }).catch(() => null)]);
        publishableKey = o && o.publishableKey;
        if (cardSessionId && /^cs_(test|live)_[A-Za-z0-9]{10,200}$/.test(cardSessionId)) { const sid = cardSessionId; cardSessionId = null; return cardDone(sid); }
        render(m.billing || {});
      } catch (e) { showErr(e); }
    }
    load();
    return { destroy: destroyActive };
  }

  root.HHCheckout = { mount, viewApp, viewBilling, L, loadStripe };
})(typeof window !== "undefined" ? window : this);
