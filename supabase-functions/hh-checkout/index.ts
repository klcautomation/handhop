// HandHop in-app checkout (Stripe Embedded Checkout). Code only: deploy after Jacob's go-live yes.
// The crew pays on handhop.klcautomation.net (crew app #/plan or /checkout/contractor/). Stripe's card form is
// mounted in our page with Stripe.js; nobody is sent to a stripe.com page.
//
// POST JSON, Authorization: Bearer <the signed-in crew member's Supabase access token>
//   { action: "options", workspaceId }                      -> plans, publishable key, current billing state
//   { action: "create",  workspaceId, plan, lang, returnTo } -> { clientSecret, sessionId } for initEmbeddedCheckout
//   { action: "status",  workspaceId, sessionId }            -> session state; syncs a finished session into the workspace
//   { action: "manage",  workspaceId }                       -> plan status, next charge / end date, card brand + last4
//   { action: "update_card", workspaceId, lang }             -> { clientSecret, sessionId } for an embedded setup-mode session
//   { action: "card_done", workspaceId, sessionId }          -> finished setup session: new card becomes the default
//   { action: "cancel",  workspaceId }                       -> cancel_at_period_end = true, returns the end date
//   { action: "resume",  workspaceId }                       -> cancel_at_period_end = false
// Billing stays inside HandHop: no Stripe-hosted Customer Portal.
//
// Security: the caller's token is checked with the Supabase auth server (not just decoded), then the caller must be
// an owner or admin of workspaceId (memberships table, read with the service role). Every session carries
// client_reference_id = workspace id plus metadata.workspace_id on the session AND on the subscription, so the
// webhook can always find the workspace. Price ids come from env only; the browser never sends an amount or price.
//
// Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, STRIPE_SECRET_KEY (or a restricted key with Checkout Sessions write,
// Customers write, Subscriptions read and write, PaymentMethods read, SetupIntents read), STRIPE_PUBLISHABLE_KEY, HH_PRICE_STANDARD, optional HH_PRICE_FOUNDING,
// optional HH_SITE_ORIGIN (default https://handhop.klcautomation.net), optional HH_EXTRA_ORIGINS (comma list, tests only).

export type Env = { get(name: string): string | undefined };
export type Deps = { fetch: typeof fetch; env: Env; now?: () => number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SESSION_ID = /^cs_(test|live)_[A-Za-z0-9]{10,200}$/;
const GS_WORKSPACE = "b5000000-0000-4000-8000-000000000001"; // public.hh_gs_workspace(): G's Home Service, always open
const BILLING_ROLES = new Set(["owner", "admin"]);
const MIN_TRIAL_SECONDS = 2 * 24 * 3600 + 3600; // Stripe needs trial_end at least 48 h out; keep an hour of slack

class HttpError extends Error {
  constructor(public status: number, public code: string, message?: string) { super(message || code); }
}

function corsHeaders(origin: string | null, env: Env): Record<string, string> {
  const site = env.get("HH_SITE_ORIGIN") || "https://handhop.klcautomation.net";
  const allowed = new Set([site, ...String(env.get("HH_EXTRA_ORIGINS") || "").split(",").map((s) => s.trim()).filter(Boolean)]);
  const h: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "600",
    "Vary": "Origin",
    "Cache-Control": "no-store",
  };
  if (origin && allowed.has(origin)) h["Access-Control-Allow-Origin"] = origin;
  return h;
}

function json(status: number, body: unknown, cors: Record<string, string>): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

function form(params: Record<string, string | number | undefined | null>): string {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") u.append(k, String(v));
  return u.toString();
}

export function makeHandler(deps: Deps) {
  const env = deps.env;
  const now = deps.now || (() => Date.now());
  const supaUrl = () => (env.get("SUPABASE_URL") || "").replace(/\/$/, "");
  const serviceKey = () => env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const stripeKey = () => env.get("STRIPE_SECRET_KEY") || "";
  const site = () => env.get("HH_SITE_ORIGIN") || "https://handhop.klcautomation.net";

  function plans() {
    const out: { id: string; price: string; amountCents: number }[] = [];
    const std = env.get("HH_PRICE_STANDARD"), fnd = env.get("HH_PRICE_FOUNDING");
    if (std) out.push({ id: "standard", price: std, amountCents: 9900 });
    if (fnd) out.push({ id: "founding", price: fnd, amountCents: 4900 });
    return out;
  }

  async function supa(path: string, init: RequestInit = {}) {
    const r = await deps.fetch(supaUrl() + path, { ...init, headers: { apikey: serviceKey(), Authorization: "Bearer " + serviceKey(), "Content-Type": "application/json", ...(init.headers || {}) } });
    const text = await r.text();
    let j: unknown = null; try { j = text ? JSON.parse(text) : null; } catch { j = null; }
    if (!r.ok) throw new HttpError(502, "db_error");
    return j;
  }

  async function stripe(method: "GET" | "POST", path: string, body?: string, idem?: string) {
    const headers: Record<string, string> = { Authorization: "Bearer " + stripeKey(), "Stripe-Version": "2024-06-20" };
    if (body !== undefined) headers["Content-Type"] = "application/x-www-form-urlencoded";
    if (idem) headers["Idempotency-Key"] = idem;
    const r = await deps.fetch("https://api.stripe.com/v1" + path, { method, headers, body });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      console.error("stripe error", path.split("?")[0], r.status, (j as { error?: { code?: string; type?: string } })?.error?.code || (j as { error?: { type?: string } })?.error?.type);
      throw new HttpError(502, "stripe_error");
    }
    return j as Record<string, any>;
  }

  // 1) who is calling: the auth server validates signature, expiry and revocation.
  async function caller(req: Request): Promise<{ id: string; email: string }> {
    const auth = req.headers.get("authorization") || "";
    const m = /^Bearer\s+([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.exec(auth.trim());
    if (!m) throw new HttpError(401, "unauthenticated");
    const r = await deps.fetch(supaUrl() + "/auth/v1/user", { headers: { apikey: serviceKey(), Authorization: "Bearer " + m[1] } });
    if (!r.ok) throw new HttpError(401, "unauthenticated");
    const u = await r.json().catch(() => ({})) as { id?: string; email?: string };
    if (!u.id || !UUID.test(u.id)) throw new HttpError(401, "unauthenticated");
    return { id: u.id, email: String(u.email || "").slice(0, 200) };
  }

  // 2) may this person handle billing for this workspace?
  async function billingWorkspace(userId: string, ws: string): Promise<Record<string, any>> {
    if (!UUID.test(ws)) throw new HttpError(400, "invalid");
    const rows = await supa("/rest/v1/memberships?select=role&workspace_id=eq." + ws + "&user_id=eq." + userId) as { role: string }[];
    const role = rows && rows[0] && rows[0].role;
    if (!role || !BILLING_ROLES.has(role)) throw new HttpError(403, "forbidden");
    const w = await supa("/rest/v1/workspaces?select=id,name,plan,founder,subscription_status,trial_ends_at,stripe_customer_id,stripe_subscription_id&id=eq." + ws) as Record<string, any>[];
    if (!w || !w[0]) throw new HttpError(404, "not_found");
    const row = w[0];
    // Mirrors public.hh_access_allowed / hh_gs_workspace (those are EXECUTE-restricted to postgres, so not called over REST).
    const exempt = row.id === GS_WORKSPACE || row.plan === "internal" || row.founder === true;
    const st = String(row.subscription_status || "");
    const te = row.trial_ends_at ? Date.parse(row.trial_ends_at) : NaN;
    const accessAllowed = exempt || st === "active" || (st === "trialing" && (!row.trial_ends_at || te > now()));
    return { ...row, exempt, role, accessAllowed };
  }

  function billingState(w: Record<string, any>) {
    const live = !!w.stripe_subscription_id && ["active", "trialing", "past_due"].includes(String(w.subscription_status || ""));
    return { status: w.subscription_status || null, trialEndsAt: w.trial_ends_at || null, exempt: !!w.exempt, founder: !!w.founder,
      plan: w.plan || null, hasSubscription: live, accessAllowed: !!w.accessAllowed };
  }

  async function ensureCustomer(w: Record<string, any>, who: { id: string; email: string }): Promise<string> {
    if (w.stripe_customer_id) return w.stripe_customer_id;
    const c = await stripe("POST", "/customers", form({
      email: who.email || undefined,
      description: "HandHop crew workspace",
      "metadata[workspace_id]": w.id,
      "metadata[created_by_user]": who.id,
      "metadata[source]": "handhop_inapp_checkout",
    }), "hh-cus-" + w.id);
    // Saved only if still empty (service-role-only function), so two quick taps never overwrite a saved customer.
    const saved = await supa("/rest/v1/rpc/hh_checkout_save_customer", { method: "POST", body: JSON.stringify({ p_ws: w.id, p_customer: c.id }) });
    return typeof saved === "string" && saved ? saved : c.id;
  }

  async function applyEvent(eventId: string, type: string, payload: unknown) {
    return supa("/rest/v1/rpc/hh_apply_stripe_event", { method: "POST", body: JSON.stringify({ p_event_id: eventId, p_type: type, p_payload: payload }) });
  }


  // ---------- billing management (inside the app) ----------
  const idOf = (x: unknown): string | null => typeof x === "string" ? x : (x && typeof x === "object" && typeof (x as { id?: string }).id === "string" ? (x as { id: string }).id : null);
  const LIVE = ["active", "trialing", "past_due", "unpaid"];

  async function loadSub(w: Record<string, any>) {
    if (!w.stripe_subscription_id || !/^sub_[A-Za-z0-9]{6,64}$/.test(w.stripe_subscription_id)) return null;
    return await stripe("GET", "/subscriptions/" + w.stripe_subscription_id + "?expand[]=default_payment_method&expand[]=customer");
  }
  function periodEnd(sub: Record<string, any>): number | null {
    if (typeof sub.current_period_end === "number") return sub.current_period_end;
    const it = sub.items && sub.items.data && sub.items.data[0];
    return it && typeof it.current_period_end === "number" ? it.current_period_end : null;
  }
  const iso = (sec: unknown) => typeof sec === "number" && sec > 0 ? new Date(sec * 1000).toISOString() : null;

  async function cardOf(sub: Record<string, any> | null, w: Record<string, any>) {
    let pm: Record<string, any> | null = sub && sub.default_payment_method && typeof sub.default_payment_method === "object" ? sub.default_payment_method : null;
    let pmId = pm ? pm.id : (sub ? idOf(sub.default_payment_method) : null);
    const cust = sub && sub.customer && typeof sub.customer === "object" ? sub.customer : null;
    if (!pmId && cust) pmId = idOf(cust.invoice_settings && cust.invoice_settings.default_payment_method);
    if (!pmId && w.stripe_customer_id && /^cus_[A-Za-z0-9]{6,64}$/.test(w.stripe_customer_id)) {
      const c = await stripe("GET", "/customers/" + w.stripe_customer_id);
      pmId = idOf(c.invoice_settings && c.invoice_settings.default_payment_method);
    }
    if (!pm && pmId && /^pm_[A-Za-z0-9]{6,64}$/.test(pmId)) pm = await stripe("GET", "/payment_methods/" + pmId);
    if (!pm) return null;
    if (pm.card) return { brand: String(pm.card.brand || "card"), last4: String(pm.card.last4 || ""), expMonth: pm.card.exp_month || null, expYear: pm.card.exp_year || null, type: "card" };
    return { brand: String(pm.type || "card"), last4: "", expMonth: null, expYear: null, type: String(pm.type || "") };
  }

  async function manageInfo(w: Record<string, any>) {
    const base = { ...billingState(w), canManage: false, cancelAtPeriodEnd: false, endsAt: null as string | null, nextChargeAt: null as string | null,
      amountCents: null as number | null, interval: null as string | null, card: null as unknown, subscriptionStatus: null as string | null };
    if (w.exempt) return base;
    const sub = await loadSub(w);
    if (!sub || !LIVE.includes(String(sub.status))) return { ...base, subscriptionStatus: sub ? String(sub.status) : null, canRestart: true };
    const end = periodEnd(sub);
    const canceling = sub.cancel_at_period_end === true || typeof sub.cancel_at === "number";
    const endsAt = sub.cancel_at_period_end === true ? iso(end) : (typeof sub.cancel_at === "number" ? iso(sub.cancel_at) : null);
    const item = sub.items && sub.items.data && sub.items.data[0];
    const price = item && item.price;
    const trialing = sub.status === "trialing";
    const nextChargeAt = canceling ? null : (trialing && sub.trial_end ? iso(sub.trial_end) : iso(end));
    return { ...base, canManage: true, subscriptionStatus: String(sub.status), cancelAtPeriodEnd: canceling, endsAt, nextChargeAt,
      trialEndsAt: trialing && sub.trial_end ? iso(sub.trial_end) : base.trialEndsAt,
      amountCents: price && typeof price.unit_amount === "number" ? price.unit_amount : null,
      interval: price && price.recurring ? String(price.recurring.interval || "") : null,
      card: await cardOf(sub, w) };
  }

  async function liveSub(w: Record<string, any>) {
    if (w.exempt) throw new HttpError(409, "exempt");
    const sub = await loadSub(w);
    if (!sub || !LIVE.includes(String(sub.status))) throw new HttpError(409, "no_subscription");
    const custId = idOf(sub.customer);
    if (w.stripe_customer_id && custId && custId !== w.stripe_customer_id) throw new HttpError(409, "no_subscription"); // saved ids disagree: do not touch
    return sub;
  }

  async function setCancel(w: Record<string, any>, on: boolean) {
    const sub = await liveSub(w);
    const upd = await stripe("POST", "/subscriptions/" + sub.id, form({ cancel_at_period_end: on ? "true" : "false" }));
    return { ...sub, ...upd, default_payment_method: sub.default_payment_method, customer: sub.customer };
  }

  async function finishCardUpdate(w: Record<string, any>, s: Record<string, any>) {
    if (s.status !== "complete") return { sessionStatus: s.status, cardUpdated: false };
    if (s.metadata && s.metadata.purpose !== "card_update") throw new HttpError(400, "invalid");
    const custId = idOf(s.customer);
    if (!w.stripe_customer_id || custId !== w.stripe_customer_id) throw new HttpError(403, "forbidden");
    const siId = idOf(s.setup_intent);
    if (!siId || !/^seti_[A-Za-z0-9]{6,64}$/.test(siId)) throw new HttpError(502, "stripe_error");
    const si = await stripe("GET", "/setup_intents/" + siId + "?expand[]=payment_method");
    const pmId = idOf(si.payment_method);
    if (si.status !== "succeeded" || !pmId) return { sessionStatus: s.status, cardUpdated: false };
    await stripe("POST", "/customers/" + custId, form({ "invoice_settings[default_payment_method]": pmId }));
    if (w.stripe_subscription_id && /^sub_[A-Za-z0-9]{6,64}$/.test(w.stripe_subscription_id)) {
      await stripe("POST", "/subscriptions/" + w.stripe_subscription_id, form({ default_payment_method: pmId }));
    }
    return { sessionStatus: s.status, cardUpdated: true };
  }

  async function handle(req: Request): Promise<Response> {
    const cors = corsHeaders(req.headers.get("origin"), env);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (req.method !== "POST") return json(405, { ok: false, error: "method_not_allowed" }, cors);
    try {
      if (!supaUrl() || !serviceKey() || !stripeKey()) throw new HttpError(503, "not_configured");
      const raw = await req.text();
      if (raw.length > 4000) throw new HttpError(413, "too_large");
      let body: Record<string, unknown> = {};
      try { body = JSON.parse(raw || "{}"); } catch { throw new HttpError(400, "invalid"); }
      const action = String(body.action || "");
      const who = await caller(req);
      const w = await billingWorkspace(who.id, String(body.workspaceId || ""));

      if (action === "options") {
        return json(200, { ok: true, publishableKey: env.get("STRIPE_PUBLISHABLE_KEY") || null,
          plans: plans().map((p) => ({ id: p.id, amountCents: p.amountCents, interval: "month" })), billing: billingState(w) }, cors);
      }

      if (action === "create") {
        if (w.exempt) throw new HttpError(409, "exempt");
        if (billingState(w).hasSubscription) throw new HttpError(409, "already_subscribed");
        const plan = plans().find((p) => p.id === String(body.plan || "standard"));
        if (!plan) throw new HttpError(400, "plan_unavailable");
        const lang = body.lang === "es" ? "es-419" : "en";
        const back = body.returnTo === "site" ? site() + "/checkout/contractor/?session_id={CHECKOUT_SESSION_ID}" : site() + "/app/#/plan/done/{CHECKOUT_SESSION_ID}";
        const customer = await ensureCustomer(w, who);
        // Still inside the app trial: save the card now, first charge when the trial ends (Stripe trial_end).
        let trialEnd: number | undefined;
        const te = w.trial_ends_at ? Date.parse(w.trial_ends_at) : NaN;
        if (w.subscription_status === "trialing" && Number.isFinite(te) && te / 1000 - now() / 1000 > MIN_TRIAL_SECONDS) trialEnd = Math.floor(te / 1000);
        const s = await stripe("POST", "/checkout/sessions", form({
          ui_mode: "embedded",
          mode: "subscription",
          customer,
          client_reference_id: w.id,
          "line_items[0][price]": plan.price,
          "line_items[0][quantity]": 1,
          "metadata[workspace_id]": w.id,
          "metadata[plan]": plan.id,
          "metadata[source]": "handhop_inapp_checkout",
          "subscription_data[metadata][workspace_id]": w.id,
          "subscription_data[metadata][plan]": plan.id,
          "subscription_data[trial_end]": trialEnd,
          "subscription_data[description]": plan.id === "founding" ? "HandHop Founding Crew plan" : "HandHop Contractor Plan",
          locale: lang,
          return_url: back,
          redirect_on_completion: "if_required",
          billing_address_collection: "auto",
        }));
        return json(200, { ok: true, clientSecret: s.client_secret, sessionId: s.id, trialEnd: trialEnd || null }, cors);
      }

      if (action === "status") {
        const sid = String(body.sessionId || "");
        if (!SESSION_ID.test(sid)) throw new HttpError(400, "invalid");
        const s = await stripe("GET", "/checkout/sessions/" + sid + "?expand[]=subscription");
        const owner = (s.metadata && s.metadata.workspace_id) || s.client_reference_id;
        if (owner !== w.id) throw new HttpError(403, "forbidden"); // someone else's session id
        if (s.mode === "setup") return json(200, { ok: true, ...(await finishCardUpdate(w, s)), billing: billingState(await billingWorkspace(who.id, w.id)) }, cors);
        let synced = false;
        if (s.status === "complete") {
          // Same rows the webhook writes; event ids are prefixed so the real webhook events still log on their own.
          const sub = s.subscription && typeof s.subscription === "object" ? s.subscription : null;
          await applyEvent("sync_" + s.id, "checkout.session.completed", { ...s, subscription: sub ? sub.id : s.subscription });
          if (sub) await applyEvent("sync_" + sub.id + "_" + sub.status, "customer.subscription.updated", sub);
          synced = true;
        }
        const fresh = await billingWorkspace(who.id, w.id);
        return json(200, { ok: true, sessionStatus: s.status, paymentStatus: s.payment_status, synced, billing: billingState(fresh) }, cors);
      }

      if (action === "manage") {
        return json(200, { ok: true, billing: await manageInfo(w) }, cors);
      }

      if (action === "update_card") {
        const sub = await liveSub(w);
        const customer = idOf(sub.customer) || w.stripe_customer_id;
        if (!customer) throw new HttpError(409, "no_subscription");
        const lang = body.lang === "es" ? "es-419" : "en";
        const s = await stripe("POST", "/checkout/sessions", form({
          ui_mode: "embedded",
          mode: "setup",
          currency: "usd",
          customer,
          client_reference_id: w.id,
          "metadata[workspace_id]": w.id,
          "metadata[purpose]": "card_update",
          "metadata[source]": "handhop_inapp_checkout",
          locale: lang,
          return_url: site() + "/app/#/billing/card/{CHECKOUT_SESSION_ID}",
          redirect_on_completion: "if_required",
        }));
        return json(200, { ok: true, clientSecret: s.client_secret, sessionId: s.id }, cors);
      }

      if (action === "card_done") {
        const sid = String(body.sessionId || "");
        if (!SESSION_ID.test(sid)) throw new HttpError(400, "invalid");
        const s = await stripe("GET", "/checkout/sessions/" + sid);
        if (s.mode !== "setup") throw new HttpError(400, "invalid");
        const owner = (s.metadata && s.metadata.workspace_id) || s.client_reference_id;
        if (owner !== w.id) throw new HttpError(403, "forbidden");
        const r = await finishCardUpdate(w, s);
        return json(200, { ok: true, ...r, billing: await manageInfo(await billingWorkspace(who.id, w.id)) }, cors);
      }

      if (action === "cancel" || action === "resume") {
        await setCancel(w, action === "cancel");
        return json(200, { ok: true, billing: await manageInfo(await billingWorkspace(who.id, w.id)) }, cors);
      }

      throw new HttpError(400, "invalid");
    } catch (e) {
      const he = e instanceof HttpError ? e : new HttpError(500, "server");
      if (!(e instanceof HttpError)) console.error("hh-checkout", (e as Error)?.message);
      return json(he.status, { ok: false, error: he.code }, cors);
    }
  }
  return handle;
}

if (import.meta.main) {
  const handler = makeHandler({ fetch: (...a) => fetch(...a), env: Deno.env });
  Deno.serve(handler);
}
