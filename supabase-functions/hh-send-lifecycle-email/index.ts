// HandHop lifecycle email sender. Requires a signed-in crew member (owner or admin of the job's workspace).
// The recipient is always read from the database, never from the request, so this can never be an open relay.
import { createClient } from "npm:@supabase/supabase-js@2";

const SITE = "https://handhop.klcautomation.net";
const ALLOWED_ORIGIN = SITE;
const FOOTER = "KLC Automation LLC, 1946 Fisher Ln, Jeffersonville, IN 47130";
const STRIPE_RE = /^https:\/\/(buy|checkout)\.stripe\.com\/[A-Za-z0-9\/_#?=&.%-]+$/;
const TOKEN_RE = /^[A-Za-z0-9_-]{20,80}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TYPES = ["booking_confirmed", "arrival_update", "job_completed", "crew_new_booking"];
const TZ = "America/Kentucky/Louisville";

const cors = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin === ALLOWED_ORIGIN ? ALLOWED_ORIGIN : ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const json = (body: unknown, status: number, origin: string | null) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(origin), "Content-Type": "application/json" } });

const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const clean = (s: unknown) => String(s ?? "").replace(/\u2014/g, ", ").replace(/\s+/g, " ").trim();

function fmtWindow(a?: string | null, b?: string | null): string {
  if (!a) return "";
  const s = new Date(a);
  const day = s.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: TZ });
  const t = (d: Date) => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: TZ });
  return day + ", " + t(s) + (b ? " to " + t(new Date(b)) : "");
}
async function sha256Hex(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map((x) => x.toString(16).padStart(2, "0")).join("");
}

type Ctx = { crew: string; first: string; service: string; windowText: string; note: string; portal: string; pay: string; amount: string; ref: string };

function render(type: string, c: Ctx) {
  const hi = c.first ? "Hi " + c.first + "," : "Hi,";
  const L: string[] = [];
  let subject = "";
  if (type === "booking_confirmed") {
    subject = "We got your request, " + c.crew;
    L.push(hi, "", "Thanks for reaching out to " + c.crew + ". We received your request" + (c.service ? " for " + c.service : "") + " and will be in touch to confirm the details.");
    if (c.windowText) L.push("", "Requested time: " + c.windowText);
    if (c.portal) L.push("", "You can check on your job any time with your private link:", c.portal);
  } else if (type === "arrival_update") {
    subject = "Your arrival window from " + c.crew;
    L.push(hi, "", c.windowText ? "Here is your arrival window: " + c.windowText + "." : "We will share your arrival window soon.");
    if (c.note) L.push("", "A note from your crew: " + c.note);
    if (c.portal) L.push("", "Check the latest any time with your private link:", c.portal);
  } else if (type === "job_completed") {
    subject = "Your job is complete, thank you";
    L.push(hi, "", "Your job with " + c.crew + (c.service ? " (" + c.service + ")" : "") + " is complete. Thank you for your business.");
    if (c.amount) L.push("", "Final amount: " + c.amount);
    if (c.portal) L.push("", "View your job summary and photos here:", c.portal);
    if (c.pay) L.push("", "Pay online securely with Stripe:", c.pay);
  } else {
    subject = "Booking request waiting in your HandHop inbox";
    L.push("Hi,", "", "A customer sent a booking request" + (c.service ? " for " + c.service : "") + (c.ref ? " (reference " + c.ref + ")" : "") + ".", "", "Open your Booking requests inbox to review it:", SITE + "/app/");
  }
  L.push("", "Thank you,", c.crew === "your crew" ? "HandHop" : c.crew);
  const text = L.join("\n") + "\n\n" + FOOTER + "\n";
  const html = "<div style=\"font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#1b2a3a;max-width:560px\">" +
    L.map((l) => {
      if (!l) return "<br>";
      if (/^https:\/\//.test(l)) return "<p style=\"margin:8px 0\"><a href=\"" + esc(l) + "\" style=\"display:inline-block;background:#1f6feb;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px\">Open link</a><br><span style=\"font-size:12px;color:#5b6b7c;word-break:break-all\">" + esc(l) + "</span></p>";
      return "<p style=\"margin:6px 0\">" + esc(l) + "</p>";
    }).join("") +
    "<hr style=\"border:none;border-top:1px solid #dde3ea;margin:20px 0\"><p style=\"font-size:12px;color:#5b6b7c\">" + esc(FOOTER) + "</p></div>";
  return { subject, text, html };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405, origin);

  // 1) authenticate
  const m = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") || "");
  if (!m) return json({ ok: false, error: "unauthorized" }, 401, origin);
  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: ud, error: ue } = await admin.auth.getUser(m[1]);
  if (ue || !ud?.user) return json({ ok: false, error: "unauthorized" }, 401, origin);
  const user = ud.user;

  // 2) validate input
  let body: any;
  try { body = await req.json(); } catch { return json({ ok: false, error: "bad_request" }, 400, origin); }
  const type = String(body?.type || "");
  if (!TYPES.includes(type)) return json({ ok: false, error: "bad_type" }, 400, origin);
  const jobId = body?.job_id ? String(body.job_id) : "";
  const brId = body?.booking_request_id ? String(body.booking_request_id) : "";
  if ((jobId && !UUID_RE.test(jobId)) || (brId && !UUID_RE.test(brId)) || (!jobId && !brId)) return json({ ok: false, error: "bad_request" }, 400, origin);

  // 3) resolve workspace and verify membership (owner or admin)
  let wsId = "", job: any = null, br: any = null;
  if (jobId) {
    const r = await admin.from("jobs").select("id,workspace_id,customer_id,customer_name,service,job_date,start_time,price_cents,status").eq("id", jobId).maybeSingle();
    job = r.data; if (!job) return json({ ok: false, error: "forbidden" }, 403, origin);
    wsId = job.workspace_id;
  } else {
    const r = await admin.from("booking_requests").select("id,workspace_id,booking_ref,service_name,slot_start,slot_end,first_name,email,job_id").eq("id", brId).maybeSingle();
    br = r.data; if (!br) return json({ ok: false, error: "forbidden" }, 403, origin);
    wsId = br.workspace_id;
  }
  const mem = await admin.from("memberships").select("role").eq("workspace_id", wsId).eq("user_id", user.id).maybeSingle();
  if (!mem.data || !["owner", "admin"].includes(String(mem.data.role))) return json({ ok: false, error: "forbidden" }, 403, origin);

  // 4) Resend configured?
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return json({ ok: false, configured: false, message: "Automated email is ready once Resend is connected." }, 200, origin);

  // 5) gather context from the database only
  const ws = (await admin.from("workspaces").select("name,legal_business_name,booking_enabled").eq("id", wsId).maybeSingle()).data;
  const crew = clean(ws?.legal_business_name || ws?.name) || "your crew";
  let to = "", first = "", service = "", windowText = "", note = "", pay = "", amount = "", ref = "", portal = "";
  let jid = job?.id || br?.job_id || "";
  if (job) {
    service = clean(job.service); first = clean(job.customer_name).split(" ")[0] || "";
    if (job.customer_id) {
      const c = (await admin.from("customers").select("email").eq("id", job.customer_id).eq("workspace_id", wsId).maybeSingle()).data;
      to = clean(c?.email);
    }
  } else {
    service = clean(br.service_name); first = clean(br.first_name); ref = clean(br.booking_ref); to = clean(br.email);
    if (br.slot_start) windowText = fmtWindow(br.slot_start, br.slot_end);
  }
  if (jid) {
    const d = (await admin.from("job_portal_details").select("arrival_window_start,arrival_window_end,quote_cents,stripe_pay_url,status_note").eq("job_id", jid).maybeSingle()).data;
    if (d) {
      if (type === "arrival_update" || !windowText) windowText = fmtWindow(d.arrival_window_start, d.arrival_window_end) || windowText;
      note = clean(d.status_note);
      if (d.stripe_pay_url && STRIPE_RE.test(d.stripe_pay_url)) pay = d.stripe_pay_url;
      const cents = d.quote_cents ?? job?.price_cents;
      if (cents) amount = "$" + (Number(cents) / 100).toFixed(2);
    }
    const tok = body?.portal_token ? String(body.portal_token) : "";
    if (tok && TOKEN_RE.test(tok) && ws?.booking_enabled) {
      const th = await sha256Hex(tok);
      const t = (await admin.from("job_portal_tokens").select("id").eq("job_id", jid).eq("token_hash", th).is("revoked_at", null).gt("expires_at", new Date().toISOString()).maybeSingle()).data;
      if (t) portal = SITE + "/j/#" + tok;
    }
  }
  if (type === "crew_new_booking") to = clean(user.email);
  if (type !== "job_completed") pay = "";
  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return json({ ok: false, configured: true, error: "no_recipient_email", message: "There is no customer email on file for this job." }, 200, origin);

  const mail = render(type, { crew, first, service, windowText, note, portal, pay, amount, ref });
  const from = Deno.env.get("RESEND_FROM") || "HandHop <noreply@klcautomation.net>";
  const resp = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Authorization": "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject: mail.subject, text: mail.text, html: mail.html }),
  });
  let rj: any = {}; try { rj = await resp.json(); } catch { /* ignore */ }
  if (!resp.ok) return json({ ok: false, configured: true, error: "send_failed", message: "The email could not be sent. Copy the job link and send it yourself." }, 200, origin);
  return json({ ok: true, id: rj.id }, 200, origin);
});
